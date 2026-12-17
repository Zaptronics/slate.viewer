//! Folder mode: listing a folder's Markdown files, searching them, and creating notes.
//!
//! The listing hides files that aren't notes: anything but Markdown (images, settings), a
//! folder's AGENTS.md (instructions for agents) and names starting with a dot. View > Show
//! Hidden Files lists them too. Images stay usable in documents either way.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Manager};

const MARKDOWN_EXTENSIONS: [&str; 4] = ["md", "markdown", "mdown", "mkd"];
/// Folders that never hold notes but can be huge. Not skipped in a space folder (one Metatrash
/// Sync keeps, with `.mtsync`): a space holds no build output, and `build/` there is a folder
/// like any other.
const SKIPPED_FOLDERS: [&str; 6] = ["node_modules", "target", "dist", "build", "bin", "obj"];
const MAX_FILES: usize = 5000;
const MAX_DEPTH: usize = 12;
const MAX_SEARCH_RESULTS: usize = 500;
const MAX_SEARCH_FILE_BYTES: u64 = 4 * 1024 * 1024;
/// Best matches lists at most this many notes.
const MAX_RANKED_FILES: usize = 50;
/// A walk stops after this many folders or this long, so opening a drive or a home folder
/// (or a cloud folder that is slow to list) can't keep the app busy for minutes.
const MAX_FOLDERS: usize = 20_000;
const MAX_WALK_TIME: Duration = Duration::from_secs(8);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderListing {
    /// Markdown files (every file with hidden ones shown), relative to the root, using `/`.
    files: Vec<String>,
    /// Folders with nothing in them but hidden files, so a new folder shows before it has notes.
    empty_folders: Vec<String>,
    /// True when the listing stopped at MAX_FILES.
    truncated: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchMatch {
    path: String,
    line: usize,
    text: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResults {
    matches: Vec<SearchMatch>,
    truncated: bool,
}

pub fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| MARKDOWN_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
}

/// Whether a typed name says its own type (0.44.1): it ends in an extension of up to 16 letters,
/// digits, `_` or `-`, not digits only (so "Plan v1.2" has none), or starts with a dot.
fn has_own_extension(name: &str) -> bool {
    if name.starts_with('.') {
        return true;
    }
    match name.rsplit_once('.') {
        Some((_, ext)) => {
            !ext.is_empty()
                && ext.len() <= 16
                && ext.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
                && ext.chars().any(|c| c.is_ascii_alphabetic())
        }
        None => false,
    }
}

fn extension_of(path: &Path) -> String {
    path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_ascii_lowercase()
}

/// Text and data files listed like notes (0.58.0): CSV (a dashboard's source, 0.44.1), TSV,
/// JSON, YAML, TOML, XML, INI, logs and plain text. Keep in step with
/// LISTED_DATA_EXTENSIONS in src/lib/types.ts.
const LISTED_DATA: &[&str] = &["csv", "tsv", "txt", "canvas", "base", "excalidraw", "json", "jsonc", "jsonl", "ndjson", "yaml", "yml", "toml", "xml", "ini", "log"];

/// A file the listing hides unless hidden files are shown: not Markdown or one of the
/// text and data files above, a folder's AGENTS.md, or a name starting with a dot
/// (.mt.json, .metatrash.json, .gitignore).
pub fn is_hidden_file(path: &Path) -> bool {
    let name = path.file_name().map(|n| n.to_string_lossy()).unwrap_or_default();
    !(is_markdown(path) || LISTED_DATA.contains(&extension_of(path).as_str())) || name.eq_ignore_ascii_case("AGENTS.md") || name.starts_with('.')
}

/// True when `root` is a folder Metatrash Sync keeps in step with a space.
/// The folder settings file names, the one read first where a folder has both coming first:
/// Metatrash is renaming .metatrash.json to .mt.json (Core 0.123.0 reads both).
pub(crate) const SETTINGS_NAMES: [&str; 2] = [".mt.json", ".metatrash.json"];

/// The hidden folder beside a document for its pictures and attachments (was assets/).
pub(crate) const ASSETS_FOLDER_NEW: &str = ".mt.assets";

/// The settings file of `dir`: the one it has (.mt.json first), or None.
pub(crate) fn settings_file_in(dir: &Path) -> Option<PathBuf> {
    SETTINGS_NAMES.iter().map(|n| dir.join(n)).find(|p| p.is_file())
}

fn is_space_folder(root: &Path) -> bool {
    root.join(".mtsync").is_dir()
}

/// True when a listing of a folder skips its subfolder `name`: hidden folders always, and the
/// usual build and package folders outside a space.
fn skip_folder(name: &str, in_space: bool) -> bool {
    name.starts_with('.') || (!in_space && SKIPPED_FOLDERS.iter().any(|s| s.eq_ignore_ascii_case(name)))
}

/// True when `path` is inside a folder the listing skips (.git, node_modules, target…) below `root`.
pub(crate) fn in_skipped_folder(root: &Path, path: &Path) -> bool {
    let Ok(inside) = path.strip_prefix(root) else { return false };
    let mut parts: Vec<_> = inside.components().collect();
    parts.pop(); // the file or folder itself
    let in_space = is_space_folder(root);
    parts.iter().any(|part| skip_folder(&part.as_os_str().to_string_lossy(), in_space))
}

fn relative(root: &Path, path: &Path) -> String {
    path.strip_prefix(root).unwrap_or(path).to_string_lossy().replace('\\', "/")
}

/// What a walk of a folder found.
struct Walk {
    /// Markdown files (every file with `hidden`), sorted folder by folder.
    files: Vec<PathBuf>,
    /// Folders below the root with nothing in them but hidden files.
    empty_folders: Vec<PathBuf>,
    /// The walk stopped early (too many files or folders, or too slow).
    stopped: bool,
}

/// Walks `root` for Markdown files (with `hidden`, every file), sorted folder by folder,
/// without following links.
fn markdown_files(root: &Path, hidden: bool) -> Walk {
    let started = Instant::now();
    let mut found = Vec::new();
    let mut empty_folders = Vec::new();
    let mut folders = 0usize;
    let in_space = is_space_folder(root);
    let mut stack = vec![(root.to_path_buf(), 0usize)];
    while let Some((dir, depth)) = stack.pop() {
        folders += 1;
        if folders > MAX_FOLDERS || started.elapsed() > MAX_WALK_TIME {
            crate::applog::write(
                "slow",
                &format!("Stopped listing {} after {folders} folders and {:.1} s.", root.display(), started.elapsed().as_secs_f32()),
            );
            return Walk { files: found, empty_folders, stopped: true };
        }
        let Ok(entries) = fs::read_dir(&dir) else { continue };
        let mut entries: Vec<_> = entries.flatten().collect();
        let shown = |e: &fs::DirEntry| {
            let is_dir = e.file_type().is_ok_and(|t| t.is_dir());
            if is_dir { !e.file_name().to_string_lossy().starts_with('.') } else { hidden || !is_hidden_file(&e.path()) }
        };
        if dir != root && !entries.iter().any(shown) {
            empty_folders.push(dir.clone());
        }
        entries.sort_by_key(|e| e.file_name().to_string_lossy().to_lowercase());
        let mut subfolders = Vec::new();
        for entry in entries {
            let Ok(kind) = entry.file_type() else { continue };
            let path = entry.path();
            if kind.is_dir() {
                let name = entry.file_name().to_string_lossy().into_owned();
                // A space's hidden .mt.assets folders (pictures added to a document, email
                // attachments, converted originals) list with Show Hidden Files (0.76.0).
                let shown_assets = hidden && in_space && name == ASSETS_FOLDER_NEW;
                if depth < MAX_DEPTH && (!skip_folder(&name, in_space) || shown_assets) {
                    subfolders.push((path, depth + 1));
                }
            } else if kind.is_file() && (hidden || !is_hidden_file(&path)) {
                if found.len() >= MAX_FILES {
                    return Walk { files: found, empty_folders, stopped: true };
                }
                found.push(path);
            }
        }
        // Reverse so the stack pops subfolders in alphabetical order.
        stack.extend(subfolders.into_iter().rev());
    }
    Walk { files: found, empty_folders, stopped: false }
}

/// Runs on a worker thread: a folder can take a while to list (a big tree, a OneDrive folder
/// whose contents are fetched on demand), and a command without `async` would run on the main
/// thread and freeze every window until it finished.
#[tauri::command]
pub async fn list_folder(app: AppHandle, root: String, hidden: Option<bool>) -> Result<FolderListing, String> {
    let hidden = hidden.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        let root = PathBuf::from(root);
        crate::guard::check_read(&root)?;
        if !root.is_dir() {
            return Err(format!("{} is not a folder.", root.display()));
        }
        // Images anywhere in the folder can then be shown.
        let _ = app.asset_protocol_scope().allow_directory(&root, true);
        let walk = markdown_files(&root, hidden);
        let mut files: Vec<String> = walk.files.iter().map(|p| relative(&root, p)).collect();
        files.sort_by_key(|f| f.to_lowercase());
        let empty_folders = walk.empty_folders.iter().map(|p| relative(&root, p)).collect();
        Ok(FolderListing { files, empty_folders, truncated: walk.stopped })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// When each file and folder directly in `folder` (relative to `root`, "" or ending in /) last
/// changed, in milliseconds since 1970, keyed like the Files list ("notes/a.md", "notes/sub/"):
/// Files sorted newest first (0.94.0, Obsidian release G). A folder's time is its own, which
/// changes when something in it is added, removed or renamed.
#[tauri::command]
pub async fn file_times(root: String, folder: String) -> Result<std::collections::HashMap<String, u64>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = PathBuf::from(root);
        crate::guard::check_read(&root)?;
        let folder = folder.replace('\\', "/");
        if folder.split('/').any(|part| part == "..") {
            return Err("The folder must be inside the open folder.".into());
        }
        let dir = root.join(folder.trim_end_matches('/'));
        let mut out = std::collections::HashMap::new();
        let entries = match fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(_) => return Ok(out),
        };
        for entry in entries.flatten().take(5000) {
            let Ok(meta) = entry.metadata() else { continue };
            let Ok(modified) = meta.modified() else { continue };
            let Ok(since) = modified.duration_since(std::time::UNIX_EPOCH) else { continue };
            let name = entry.file_name().to_string_lossy().to_string();
            let key = if meta.is_dir() { format!("{folder}{name}/") } else { format!("{folder}{name}") };
            out.insert(key, since.as_millis() as u64);
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Case-insensitive plain-text search through every Markdown file under `root` (with
/// `hidden`, AGENTS.md and the other hidden text files too).
#[tauri::command]
pub async fn search_folder(root: String, query: String, hidden: Option<bool>) -> Result<SearchResults, String> {
    let hidden = hidden.unwrap_or(false);
    let needle = query.trim().to_lowercase();
    if needle.is_empty() {
        return Ok(SearchResults { matches: Vec::new(), truncated: false });
    }
    let root = PathBuf::from(root);
    crate::guard::check_read(&root)?;
    tauri::async_runtime::spawn_blocking(move || {
        let files = markdown_files(&root, hidden).files;
        let mut matches = Vec::new();
        for file in files {
            if fs::metadata(&file).map(|m| m.len()).unwrap_or(0) > MAX_SEARCH_FILE_BYTES {
                continue;
            }
            let Ok(text) = fs::read_to_string(&file) else { continue };
            let rel = relative(&root, &file);
            let name_hit = rel.to_lowercase().contains(&needle);
            let mut file_hit = false;
            for (i, line) in text.lines().enumerate() {
                if line.to_lowercase().contains(&needle) {
                    file_hit = true;
                    matches.push(SearchMatch { path: rel.clone(), line: i + 1, text: trim_line(line) });
                    if matches.len() >= MAX_SEARCH_RESULTS {
                        return SearchResults { matches, truncated: true };
                    }
                }
            }
            if name_hit && !file_hit {
                matches.push(SearchMatch { path: rel, line: 0, text: String::new() });
            }
        }
        SearchResults { matches, truncated: false }
    })
    .await
    .map_err(|e| e.to_string())
}

/// Best matches: the notes under `root` that best match `query`'s words, best first, each
/// with its best lines (`rank.rs`). A note found by its name alone comes with one entry at line
/// 0, as in `search_folder`.
#[tauri::command]
pub async fn rank_folder(root: String, query: String, hidden: Option<bool>) -> Result<SearchResults, String> {
    let hidden = hidden.unwrap_or(false);
    // path:, file:, tag: and "phrases" (0.86.0, like Metatrash 0.129.0).
    let ops = crate::notes::parse_search_operators(&query);
    let words = crate::rank::query_words(&ops.rest);
    if words.is_empty() && !ops.any() {
        return Ok(SearchResults { matches: Vec::new(), truncated: false });
    }
    let root = PathBuf::from(root);
    crate::guard::check_read(&root)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut notes = Vec::new();
        for file in markdown_files(&root, hidden).files {
            if fs::metadata(&file).map(|m| m.len()).unwrap_or(0) > MAX_SEARCH_FILE_BYTES {
                continue;
            }
            let Ok(text) = fs::read_to_string(&file) else { continue };
            let rel = relative(&root, &file);
            if ops.any() && !ops.keep(&rel, &text) {
                continue;
            }
            notes.push((rel, text));
        }
        let mut matches = Vec::new();
        if words.is_empty() {
            // Only operators: every note that passes, with its phrase lines.
            let truncated = notes.len() > MAX_RANKED_FILES;
            for (path, text) in notes.into_iter().take(MAX_RANKED_FILES) {
                let lines = ops.phrase_lines(&text);
                if lines.is_empty() {
                    matches.push(SearchMatch { path, line: 0, text: String::new() });
                    continue;
                }
                for (line, text) in lines {
                    matches.push(SearchMatch { path: path.clone(), line, text: trim_line(&text) });
                }
            }
            return SearchResults { matches, truncated };
        }
        let (ranked, truncated) = crate::rank::rank(&notes, &words, MAX_RANKED_FILES);
        for file in ranked {
            if file.lines.is_empty() {
                matches.push(SearchMatch { path: file.path, line: 0, text: String::new() });
                continue;
            }
            for (line, text) in file.lines {
                matches.push(SearchMatch { path: file.path.clone(), line, text: trim_line(&text) });
            }
        }
        SearchResults { matches, truncated }
    })
    .await
    .map_err(|e| e.to_string())
}

/// Every listed file under `root` and the text of its notes (up to the search size limit).
fn files_and_texts(root: &Path, hidden: bool) -> (Vec<String>, std::collections::HashMap<String, String>) {
    let walk = markdown_files(root, hidden);
    let mut files = Vec::new();
    let mut texts = std::collections::HashMap::new();
    for file in walk.files {
        let rel = relative(root, &file);
        if is_markdown(&file) && fs::metadata(&file).map(|m| m.len()).unwrap_or(0) <= MAX_SEARCH_FILE_BYTES {
            if let Ok(text) = fs::read_to_string(&file) {
                texts.insert(rel.clone(), text);
            }
        }
        files.push(rel);
    }
    files.sort_by_key(|f| f.to_lowercase());
    (files, texts)
}

/// The finder behind `[[`, Go to File and the palette (0.86.0): names and aliases first, then
/// notes whose text holds the query (`notes.rs`, the twin of Metatrash's finder.go).
#[tauri::command]
pub async fn find_in_folder(root: String, query: String, near: Option<String>, hidden: Option<bool>) -> Result<crate::notes::FindResult, String> {
    let root = PathBuf::from(root);
    crate::guard::check_read(&root)?;
    tauri::async_runtime::spawn_blocking(move || {
        let (files, texts) = files_and_texts(&root, hidden.unwrap_or(false));
        crate::notes::find(&files, &texts, &query, near.as_deref())
    })
    .await
    .map_err(|e| e.to_string())
}

/// Backlinks, outgoing links and (with `unlinked`) unlinked mentions of `path` (0.86.0).
#[tauri::command]
pub async fn links_of_file(root: String, path: String, unlinked: Option<bool>) -> Result<crate::notes::LinksInfo, String> {
    let root = PathBuf::from(root);
    crate::guard::check_read(&root)?;
    tauri::async_runtime::spawn_blocking(move || {
        let (files, texts) = files_and_texts(&root, false);
        crate::notes::links_of(&path, &files, &texts, unlinked.unwrap_or(false))
    })
    .await
    .map_err(|e| e.to_string())
}

/// Every #tag under `root` with how many notes carry it (0.86.0).
#[tauri::command]
pub async fn tags_in_folder(root: String, hidden: Option<bool>) -> Result<Vec<crate::notes::TagCount>, String> {
    let root = PathBuf::from(root);
    crate::guard::check_read(&root)?;
    tauri::async_runtime::spawn_blocking(move || {
        let (_, texts) = files_and_texts(&root, hidden.unwrap_or(false));
        crate::notes::tags(&texts)
    })
    .await
    .map_err(|e| e.to_string())
}

/// The graph (0.98.0, Obsidian release H): every note under `root` (inside `prefix`) as a dot and
/// every link as a line (`notes.rs` graph, the twin of Metatrash's graph.go).
#[tauri::command]
pub async fn graph_of_folder(root: String, prefix: Option<String>, hidden: Option<bool>) -> Result<crate::notes::Graph, String> {
    let root = PathBuf::from(root);
    crate::guard::check_read(&root)?;
    tauri::async_runtime::spawn_blocking(move || {
        let (files, texts) = files_and_texts(&root, hidden.unwrap_or(false));
        crate::notes::graph(&files, &texts, prefix.as_deref().unwrap_or(""))
    })
    .await
    .map_err(|e| e.to_string())
}

/// Every file under `root` for the vault check (0.88.0): shown files and pictures, plus one
/// entry inside each `.obsidian/` and `.trash/` folder so the check can name them. Other hidden
/// folders (.git) and the folders listings skip are not walked.
fn vault_files(root: &Path) -> (Vec<String>, std::collections::HashMap<String, String>) {
    let in_space = is_space_folder(root);
    let mut files = Vec::new();
    let mut texts = std::collections::HashMap::new();
    let mut stack = vec![(root.to_path_buf(), 0usize)];
    let mut folders = 0usize;
    while let Some((dir, depth)) = stack.pop() {
        folders += 1;
        if folders > MAX_FOLDERS || files.len() >= MAX_FILES * 4 {
            break;
        }
        let Ok(entries) = fs::read_dir(&dir) else { continue };
        for entry in entries.flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().into_owned();
            if kind.is_dir() {
                let lower = name.to_lowercase();
                if lower == ".obsidian" || lower == ".trash" {
                    files.push(format!("{}/_", relative(root, &path)));
                } else if depth < MAX_DEPTH && !skip_folder(&name, in_space) {
                    stack.push((path, depth + 1));
                }
            } else if kind.is_file() {
                let rel = relative(root, &path);
                if is_markdown(&path) && fs::metadata(&path).map(|m| m.len()).unwrap_or(0) <= MAX_SEARCH_FILE_BYTES {
                    if let Ok(text) = fs::read_to_string(&path) {
                        texts.insert(rel.clone(), text);
                    }
                }
                files.push(rel);
            }
        }
    }
    (files, texts)
}

/// Check Folder as Obsidian Vault (0.88.0): `folder` is relative to `root`, "" or ending in /.
#[tauri::command]
pub async fn vault_report(root: String, folder: String) -> Result<crate::vault::VaultReport, String> {
    let root = PathBuf::from(root);
    crate::guard::check_read(&root)?;
    tauri::async_runtime::spawn_blocking(move || {
        let (files, texts) = vault_files(&root);
        crate::vault::vault_report(&folder, &files, &texts)
    })
    .await
    .map_err(|e| e.to_string())
}

fn trim_line(line: &str) -> String {
    let line = line.trim();
    match line.char_indices().nth(200) {
        Some((cut, _)) => format!("{}…", &line[..cut]),
        None => line.to_string(),
    }
}

/// Creates `<folder>/<name>.md` with a heading, unless it already exists. A name that gives its
/// own extension (`jobs.csv`, `.gitignore`, 0.44.1) is kept as typed, and a file that isn't
/// Markdown starts empty. Returns its path.
#[tauri::command(async)]
pub fn create_note(folder: String, name: String, title: Option<String>) -> Result<String, String> {
    let file = if has_own_extension(&name) { name.clone() } else { format!("{name}.md") };
    let stem = Path::new(&file).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    if name.trim().is_empty() || stem.is_empty() { return Err("A name is needed.".into()); }
    if let Some(problem) = crate::files::name_problem(&file) {
        return Err(problem);
    }
    let path = PathBuf::from(folder).join(&file);
    crate::guard::check_write(&path)?;
    if path.exists() {
        return Err(format!("{} already exists.", path.display()));
    }
    let text = if is_markdown(&path) {
        let title = title.filter(|t| !t.trim().is_empty()).unwrap_or_else(|| stem.clone());
        format!("# {}\n", title.trim())
    } else {
        String::new()
    };
    fs::write(&path, text).map_err(|e| format!("Could not create {}: {e}", path.display()))?;
    Ok(path.to_string_lossy().into_owned())
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct FolderDescription {
    /// Relative folder path with a trailing `/`, or "" for the root.
    folder: String,
    purpose: Option<String>,
    /// Descriptions of child folders and files, keyed as written (e.g. "notes/").
    children: std::collections::BTreeMap<String, String>,
    /// The folder mirrors a GitHub repository.
    github: bool,
    /// Locked files: name, pattern or `subfolder/` to "agents" or "everyone".
    read_only: std::collections::BTreeMap<String, String>,
    /// The folder's published version (`publishedVersion`, Metatrash 0.48.0), if it publishes.
    published_version: Option<u64>,
    /// People are asked to confirm they read the published files (an acknowledge service).
    acknowledge: bool,
    /// The order the folder lists in (`sort`, Metatrash 0.101.0): "a-z" or "z-a".
    sort: Option<String>,
    /// Locked against deleting (`deleteLock`, Metatrash 0.108.0): "folder" or "all".
    delete_lock: Option<String>,
}

/// The settings file (`.mt.json` or `.metatrash.json`) descriptions in a Metatrash space folder
/// (any folder may have one).
#[tauri::command]
pub async fn folder_descriptions(root: String) -> Result<Vec<FolderDescription>, String> {
    crate::guard::check_read(&PathBuf::from(&root))?;
    tauri::async_runtime::spawn_blocking(move || {
        let root = PathBuf::from(root);
        let mut found = Vec::new();
        let in_space = is_space_folder(&root);
        let mut stack = vec![(root.clone(), 0usize)];
        while let Some((dir, depth)) = stack.pop() {
            if let Some(Ok(text)) = settings_file_in(&dir).map(fs::read_to_string) {
                if let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) {
                    let mut folder = relative(&root, &dir);
                    if !folder.is_empty() {
                        folder.push('/');
                    }
                    let children = value["children"]
                        .as_object()
                        .map(|map| map.iter().filter_map(|(k, v)| Some((k.clone(), v.as_str()?.to_string()))).collect())
                        .unwrap_or_default();
                    let has_service = |kind: &str| {
                        value["services"].as_array().is_some_and(|list| list.iter().any(|s| s["type"].as_str() == Some(kind)))
                    };
                    let github = has_service("github");
                    let acknowledge = has_service("acknowledge");
                    // A list locks each name for agents, as a map with "agents" does.
                    let read_only = match &value["readOnly"] {
                        serde_json::Value::Array(list) => {
                            list.iter().filter_map(|v| Some((v.as_str()?.to_string(), "agents".to_string()))).collect()
                        }
                        serde_json::Value::Object(map) => {
                            map.iter().filter_map(|(k, v)| Some((k.clone(), v.as_str()?.to_string()))).collect()
                        }
                        _ => Default::default(),
                    };
                    found.push(FolderDescription {
                        folder,
                        purpose: value["purpose"].as_str().map(String::from),
                        children,
                        github,
                        read_only,
                        published_version: value["publishedVersion"].as_u64(),
                        acknowledge,
                        sort: value["sort"].as_str().map(String::from),
                        delete_lock: value["deleteLock"].as_str().map(String::from),
                    });
                }
            }
            if depth >= MAX_DEPTH {
                continue;
            }
            let Ok(entries) = fs::read_dir(&dir) else { continue };
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().into_owned();
                if entry.file_type().is_ok_and(|t| t.is_dir()) && !skip_folder(&name, in_space) {
                    stack.push((entry.path(), depth + 1));
                }
            }
        }
        found
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_markdown_and_skips_noise() {
        let root = std::env::temp_dir().join(format!("slate-viewer-ws-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        for dir in ["notes/sub", ".git", "node_modules/pkg", "empty", "hidden-only"] {
            fs::create_dir_all(root.join(dir)).unwrap();
        }
        for file in ["b.md", "a.MD", "notes/c.markdown", "notes/sub/d.md", "notes/x.bin", ".git/e.md", "node_modules/pkg/f.md", "notes/AGENTS.md"] {
            fs::write(root.join(file), "# hello world\n").unwrap();
        }
        fs::write(root.join("hidden-only/.metatrash.json"), "{}").unwrap();
        fs::write(root.join("notes/data.json"), "{}").unwrap();
        fs::write(root.join("hidden-only/agents.md"), "# agents\n").unwrap();
        let walk = markdown_files(&root, false);
        let mut names: Vec<String> = walk.files.iter().map(|p| relative(&root, p)).collect();
        names.sort();
        assert_eq!(names, ["a.MD", "b.md", "notes/c.markdown", "notes/data.json", "notes/sub/d.md"]);
        let mut empty: Vec<String> = walk.empty_folders.iter().map(|p| relative(&root, p)).collect();
        empty.sort();
        assert_eq!(empty, ["empty", "hidden-only"]);
        assert!(!walk.stopped);

        // Shown hidden files: everything but skipped folders.
        let walk = markdown_files(&root, true);
        let mut names: Vec<String> = walk.files.iter().map(|p| relative(&root, p)).collect();
        names.sort();
        assert_eq!(names, ["a.MD", "b.md", "hidden-only/.metatrash.json", "hidden-only/agents.md", "notes/AGENTS.md", "notes/c.markdown", "notes/data.json", "notes/sub/d.md", "notes/x.bin"]);
        let empty: Vec<String> = walk.empty_folders.iter().map(|p| relative(&root, p)).collect();
        assert_eq!(empty, ["empty"]);

        let results = tauri::async_runtime::block_on(search_folder(root.to_string_lossy().into(), "WORLD".into(), None)).unwrap();
        assert_eq!(results.matches.len(), 4);
        let results = tauri::async_runtime::block_on(search_folder(root.to_string_lossy().into(), "WORLD".into(), Some(true))).unwrap();
        assert_eq!(results.matches.len(), 6);
        assert_eq!(results.matches[0].line, 1);
        let ranked = tauri::async_runtime::block_on(rank_folder(root.to_string_lossy().into(), "Hello".into(), None)).unwrap();
        assert_eq!(ranked.matches.len(), 4);
        assert!(ranked.matches.iter().all(|m| m.line == 1));

        let created = create_note(root.join("notes").to_string_lossy().into(), "New idea".into(), None).unwrap();
        assert!(created.ends_with("New idea.md"));
        let csv = create_note(root.join("notes").to_string_lossy().into(), "jobs.csv".into(), None).unwrap();
        assert!(csv.ends_with("jobs.csv") && fs::read_to_string(&csv).unwrap().is_empty());
        assert!(create_note(root.join("notes").to_string_lossy().into(), "v1.2".into(), None).unwrap().ends_with("v1.2.md"));
        assert!(create_note(root.join("notes").to_string_lossy().into(), "report.final".into(), None).unwrap().ends_with("report.final"));
        assert!(has_own_extension(".gitignore") && has_own_extension("a.7z") && !has_own_extension("Mr. Smith"));
        assert!(create_note(root.to_string_lossy().into(), "a/b".into(), None).is_err());

        assert!(in_skipped_folder(&root, &root.join(".git").join("index")));
        assert!(in_skipped_folder(&root, &root.join("notes").join("node_modules").join("x")));
        assert!(!in_skipped_folder(&root, &root.join(".git")));
        assert!(!in_skipped_folder(&root, &root.join("notes").join("a.md")));
        assert!(in_skipped_folder(&root, &root.join("build").join("plan.md")));
        // In a space folder only hidden folders are skipped: build/ is an ordinary folder there.
        fs::create_dir_all(root.join(".mtsync")).unwrap();
        fs::create_dir_all(root.join("build")).unwrap();
        fs::write(root.join("build").join("plan.md"), "# Plan\n").unwrap();
        assert!(!in_skipped_folder(&root, &root.join("build").join("plan.md")));
        assert!(in_skipped_folder(&root, &root.join(".mtsync").join("state.json")));
        assert!(markdown_files(&root, false).files.iter().any(|f| f.ends_with("build/plan.md") || f.ends_with("build\\plan.md")));
        fs::remove_dir_all(&root).unwrap();
    }
}
