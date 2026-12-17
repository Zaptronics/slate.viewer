//! Export a note as Word, PDF or HTML (0.99.0, Obsidian release I): the desktop twin of Core's
//! `POST .../export-note` (Metatrash internal/service/export_note.go). Runs Pandoc, and Typst for
//! PDF, when they are installed on this computer (on the PATH, or where their installers put them).
//!
//! The same care as the server's, because a synced note may come from someone else: Pandoc first
//! only parses the Markdown (raw HTML, raw TeX and raw blocks off), then every picture is checked
//! here and must be a picture file inside the open folder (never `..` out of it, never a web address
//! or a key file); anything else becomes its words, and raw blocks are dropped. Only then does
//! Pandoc write the file the person chose in the Save dialog.
//!
//! 0.99.2: when Pandoc or Typst is missing, the app offers to set them up itself
//! (`install_export_tools`): their official GitHub release files, pinned by version and SHA-256,
//! unpacked into the app's own data folder (no installer, no administrator). Those copies are used
//! before any on the PATH. Converter output is now read while the program runs: before, a note
//! bigger than a few kilobytes filled the pipe, Pandoc waited for it to be read, and the export
//! hung until the two-minute stop.

use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::{ipc::Channel, AppHandle, Manager};

/// Pandoc's Markdown, with nothing passed through raw: the same reader as the server's.
const READER: &str = "markdown-raw_html-raw_tex-raw_attribute-yaml_metadata_block-pandoc_title_block+mark";
const PICTURES: &[&str] = &["png", "jpg", "jpeg", "gif", "svg", "webp"];
const MAX_PICTURES: usize = 200;
const TIMEOUT: Duration = Duration::from_secs(120);

fn exe_name(name: &str) -> String {
    if cfg!(windows) { format!("{name}.exe") } else { name.to_string() }
}

/// The app's own copies of Pandoc and Typst (`install_export_tools`), e.g.
/// `%LOCALAPPDATA%\davezap.slateviewer\tools` on Windows.
fn tools_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|d| d.join("tools"))
}

/// The app's own copy first (`tools`), then the PATH, then the installers' usual places.
fn find_program(name: &str, tools: Option<&Path>) -> Option<PathBuf> {
    let exe = exe_name(name);
    let mut places: Vec<PathBuf> = tools.map(|t| vec![t.join(&exe)]).unwrap_or_default();
    places.extend(
        std::env::var_os("PATH")
            .map(|p| std::env::split_paths(&p).map(|dir| dir.join(&exe)).collect::<Vec<_>>())
            .unwrap_or_default(),
    );
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        let local = PathBuf::from(local);
        places.push(local.join("Pandoc").join(&exe));
        places.push(local.join("Microsoft").join("WinGet").join("Links").join(&exe));
        places.push(local.join("Programs").join("Typst").join(&exe));
    }
    if let Some(programs) = std::env::var_os("ProgramFiles") {
        places.push(PathBuf::from(programs).join("Pandoc").join(&exe));
    }
    if let Some(home) = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")) {
        places.push(PathBuf::from(home).join(".cargo").join("bin").join(&exe));
    }
    for dir in ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"] {
        places.push(Path::new(dir).join(&exe));
    }
    places.into_iter().find(|p| p.is_file())
}

fn command(program: &Path) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// Runs a program with `input` on stdin, stopping it after TIMEOUT; its output, or the first line
/// of its error output. Output and error output are read while it runs (threads), so a program
/// that writes more than the pipe holds never waits on us.
fn run(mut cmd: Command, input: &[u8]) -> Result<Vec<u8>, String> {
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start the converter: {e}"))?;
    let mut stdin = child.stdin.take().ok_or("No input to the converter.")?;
    let mut stdout = child.stdout.take().ok_or("No output from the converter.")?;
    let mut stderr = child.stderr.take().ok_or("No output from the converter.")?;
    let data = input.to_vec();
    let writer = std::thread::spawn(move || {
        let _ = stdin.write_all(&data);
        // stdin closes here, so the program sees the end of its input.
    });
    let out_reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = stdout.read_to_end(&mut buf);
        buf
    });
    let err_reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = stderr.read_to_end(&mut buf);
        buf
    });
    let started = Instant::now();
    let status = loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            break status;
        }
        if started.elapsed() > TIMEOUT {
            let _ = child.kill();
            let _ = child.wait();
            let _ = writer.join();
            let _ = out_reader.join();
            let _ = err_reader.join();
            return Err("The export took longer than two minutes and was stopped.".into());
        }
        std::thread::sleep(Duration::from_millis(50));
    };
    let _ = writer.join();
    let stdout = out_reader.join().unwrap_or_default();
    let stderr = err_reader.join().unwrap_or_default();
    if !status.success() {
        let err = String::from_utf8_lossy(&stderr);
        let line = err
            .lines()
            .map(str::trim)
            .find(|l| !l.is_empty() && !l.starts_with("[WARNING]"))
            .unwrap_or("the converter gave no reason.");
        return Err(format!("The note could not be exported: {line}"));
    }
    Ok(stdout)
}

/// The picture file `src` names from the note's folder, if it is a picture inside `root`.
pub(crate) fn picture_path(root: &Path, folder: &Path, src: &str) -> Option<PathBuf> {
    let src = src.trim();
    if src.is_empty() || src.starts_with("//") || src.contains('\\') {
        return None;
    }
    if let Some(i) = src.find([':', '/', '?', '#']) {
        if src.as_bytes()[i] == b':' {
            return None;
        }
    }
    let src = src.split(['?', '#']).next().unwrap_or("");
    let src = percent_decode(src)?;
    let start = if let Some(rest) = src.strip_prefix('/') { root.join(rest) } else { folder.join(&src) };
    // Made plain by hand, so a path that climbs out is seen before anything is read.
    let mut clean = PathBuf::new();
    for part in start.components() {
        match part {
            Component::ParentDir => {
                if !clean.pop() {
                    return None;
                }
            }
            Component::CurDir => {}
            other => clean.push(other.as_os_str()),
        }
    }
    let ext = clean.extension()?.to_string_lossy().to_lowercase();
    if !PICTURES.contains(&ext.as_str()) || !crate::guard::within(&clean, root) || crate::guard::check_read(&clean).is_err() {
        return None;
    }
    Some(clean)
}

fn percent_decode(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// Pandoc's JSON document made safe: raw blocks and raw text dropped, pictures that are files of
/// the folder given as full paths (`picture`), every other picture as its words.
pub(crate) fn safe_document(doc: &mut Value, picture: &dyn Fn(&str) -> Option<PathBuf>) {
    if let Some(meta) = doc.get_mut("meta") {
        *meta = json!({});
    }
    let mut seen = 0usize;
    if let Some(blocks) = doc.get_mut("blocks") {
        walk(blocks, picture, &mut seen);
    }
}

fn walk(v: &mut Value, picture: &dyn Fn(&str) -> Option<PathBuf>, seen: &mut usize) {
    match v {
        Value::Array(items) => items.iter_mut().for_each(|item| walk(item, picture, seen)),
        Value::Object(map) => {
            match map.get("t").and_then(Value::as_str) {
                Some("RawBlock") => {
                    *v = json!({"t": "Plain", "c": []});
                    return;
                }
                Some("RawInline") => {
                    *v = json!({"t": "Str", "c": ""});
                    return;
                }
                Some("Image") => {
                    let mut c = map.get("c").cloned().unwrap_or(Value::Null);
                    let ok = c.as_array().map(|a| a.len() == 3).unwrap_or(false);
                    if !ok {
                        *v = json!({"t": "Str", "c": ""});
                        return;
                    }
                    walk(&mut c[1], picture, seen);
                    let src = c[2][0].as_str().unwrap_or("").to_string();
                    let found = if *seen < MAX_PICTURES { picture(&src) } else { None };
                    match found {
                        Some(path) => {
                            *seen += 1;
                            c[2][0] = Value::String(path.to_string_lossy().into_owned());
                            *v = json!({"t": "Image", "c": c});
                        }
                        None => *v = json!({"t": "Span", "c": [["", [], []], c[1].clone()]}),
                    }
                    return;
                }
                _ => {}
            }
            for (key, child) in map.iter_mut() {
                if key != "t" {
                    walk(child, picture, seen);
                }
            }
        }
        _ => {}
    }
}

/// Exports `markdown` (the note's text, Obsidian syntax already made plain by the page) from
/// `document_path` inside the open folder `root`, as `format`, into `target` (from Save).
#[tauri::command(async)]
pub fn export_note(app: AppHandle, root: String, document_path: String, format: String, markdown: String, target: String) -> Result<(), String> {
    export_with(tools_dir(&app), root, document_path, format, markdown, target)
}

fn export_with(tools: Option<PathBuf>, root: String, document_path: String, format: String, markdown: String, target: String) -> Result<(), String> {
    let root = PathBuf::from(root);
    let document = PathBuf::from(&document_path);
    let target = PathBuf::from(&target);
    crate::guard::check_read(&document)?;
    crate::guard::check_write(&target)?;
    if !crate::guard::within(&document, &root) {
        return Err("The note is not in the open folder.".into());
    }
    let wanted = match format.as_str() {
        "docx" => "docx",
        "html" => "html",
        "pdf" => "pdf",
        _ => return Err("Export to Word, PDF or HTML.".into()),
    };
    let pandoc = find_program("pandoc", tools.as_deref()).ok_or("PANDOC_MISSING")?;
    // Checked before any work, so a missing Typst is asked about at once.
    let typst = if wanted == "pdf" { Some(find_program("typst", tools.as_deref()).ok_or("TYPST_MISSING")?) } else { None };
    let folder = document.parent().ok_or("The note has no folder.")?.to_path_buf();

    let mut parse = command(&pandoc);
    parse.args(["--sandbox", "-f", READER, "-t", "json"]);
    let ast = run(parse, markdown.as_bytes())?;
    let mut doc: Value = serde_json::from_slice(&ast).map_err(|e| e.to_string())?;
    let title = document.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "Note".into());

    if let Some(typst) = typst {
        // PDF: Pandoc writes Typst source into a folder of our own, the checked pictures are
        // copied in beside it under plain names, and Typst runs with that folder as its root, so
        // it reads nothing else (and drive letters never matter).
        let work = WorkDir::new()?;
        let copies = std::cell::RefCell::new(0usize);
        let copy_problem = std::cell::RefCell::new(None::<String>);
        safe_document(&mut doc, &|src| {
            let found = picture_path(&root, &folder, src)?;
            let ext = found.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
            let mut n = copies.borrow_mut();
            *n += 1;
            let name = format!("picture-{n}.{ext}");
            match std::fs::copy(&found, work.0.join(&name)) {
                Ok(_) => Some(PathBuf::from(name)),
                Err(e) => {
                    copy_problem.borrow_mut().get_or_insert(format!("Could not read {}: {e}", found.display()));
                    None
                }
            }
        });
        if let Some(problem) = copy_problem.into_inner() {
            return Err(problem);
        }
        let safe = serde_json::to_vec(&doc).map_err(|e| e.to_string())?;
        let source = work.0.join("note.typ");
        let mut write = command(&pandoc);
        write.args(["-f", "json", "-t", "typst", "--standalone"]).arg("-o").arg(&source);
        write.current_dir(&work.0);
        run(write, &safe)?;
        let mut compile = command(&typst);
        compile.arg("compile").arg("--root").arg(&work.0).arg(&source).arg(&target);
        compile.current_dir(&work.0);
        run(compile, b"")?;
        return Ok(());
    }

    safe_document(&mut doc, &|src| picture_path(&root, &folder, src));
    let safe = serde_json::to_vec(&doc).map_err(|e| e.to_string())?;
    let mut write = command(&pandoc);
    write.args(["-f", "json", "-o"]).arg(&target);
    if wanted == "docx" {
        write.args(["-t", "docx"]);
    } else {
        write.args(["-t", "html5", "--standalone", "--embed-resources", "--mathml"]).arg(format!("--metadata=pagetitle:{title}"));
    }
    run(write, &safe)?;
    Ok(())
}

/// A fresh folder under the temporary folder, removed when dropped.
struct WorkDir(PathBuf);

impl WorkDir {
    fn new() -> Result<Self, String> {
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("slate-export-{}-{nanos}", std::process::id()));
        std::fs::create_dir_all(&dir).map_err(|e| format!("Could not make a temporary folder: {e}"))?;
        Ok(WorkDir(dir))
    }
}

impl Drop for WorkDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

// ---- Setting up Pandoc and Typst (0.99.2) --------------------------------------------------

/// One program's official release file for this computer, pinned by SHA-256 (downloaded and
/// checked 2026-12-17; the Linux ones are the same pins as Metatrash's deploy/pandoc/install.sh).
struct Pin {
    url: String,
    sha256: &'static str,
    /// The program's path inside the archive.
    member: &'static str,
    /// Its licence inside the archive, copied beside it.
    licence: Option<&'static str>,
}

const PANDOC: &str = "https://github.com/jgm/pandoc/releases/download/3.14/";
const TYPST: &str = "https://github.com/typst/typst/releases/download/v0.15.1/";

fn pin(name: &str) -> Option<Pin> {
    let os = std::env::consts::OS;
    let arm = std::env::consts::ARCH == "aarch64";
    macro_rules! p {
        ($base:expr, $file:literal, $sha:literal, $member:literal, $licence:expr) => {
            Some(Pin { url: format!("{}{}", $base, $file), sha256: $sha, member: $member, licence: $licence })
        };
    }
    match (name, os, arm) {
        // No Windows-on-Arm Pandoc is published; the x64 one runs there.
        ("pandoc", "windows", _) => p!(PANDOC, "pandoc-3.14-windows-x86_64.zip", "0144b96e8c7b023fd382ec5ef5bdc475e873f1019d6fa72502492df2c9a94a3b", "pandoc-3.14/pandoc.exe", Some("pandoc-3.14/COPYRIGHT.txt")),
        ("pandoc", "macos", true) => p!(PANDOC, "pandoc-3.14-arm64-macOS.zip", "58d6593884fec9d4424b641b92503c316d9c36decb2891ff8d73ae74dd3b6304", "pandoc-3.14-arm64/bin/pandoc", None),
        ("pandoc", "macos", false) => p!(PANDOC, "pandoc-3.14-x86_64-macOS.zip", "891708579061e7b1c1a6ce0df30ebb3cb2b6d0ca045ed3c8554ab830c1e0c270", "pandoc-3.14-x86_64/bin/pandoc", None),
        ("pandoc", "linux", true) => p!(PANDOC, "pandoc-3.14-linux-arm64.tar.gz", "c692f3d78a415741bbbac4cdbbbe26fa7edca1f43d2301b982fbf4009cc8cf7f", "pandoc-3.14/bin/pandoc", None),
        ("pandoc", "linux", false) => p!(PANDOC, "pandoc-3.14-linux-amd64.tar.gz", "c5f4720cdefb3f7bdc5d07202ef579feef0d1370773c873804dd8fdaa8c4f1b8", "pandoc-3.14/bin/pandoc", None),
        ("typst", "windows", true) => p!(TYPST, "typst-aarch64-pc-windows-msvc.zip", "4ab28e1b71ec3184d38d580ab797f499b6770d952b6b19167be5cea5c2662e14", "typst-aarch64-pc-windows-msvc/typst.exe", Some("typst-aarch64-pc-windows-msvc/LICENSE")),
        ("typst", "windows", false) => p!(TYPST, "typst-x86_64-pc-windows-msvc.zip", "19ce3551153c2fe7ee9fa2f95208310c8f4d3209fedb699e0333faf8913f6736", "typst-x86_64-pc-windows-msvc/typst.exe", Some("typst-x86_64-pc-windows-msvc/LICENSE")),
        ("typst", "macos", true) => p!(TYPST, "typst-aarch64-apple-darwin.tar.xz", "48f62ed034aa3a7978309579ac6ca00045e2ef0da73114e8af27cfd8e74dc05a", "typst-aarch64-apple-darwin/typst", Some("typst-aarch64-apple-darwin/LICENSE")),
        ("typst", "macos", false) => p!(TYPST, "typst-x86_64-apple-darwin.tar.xz", "7f9fdd9584866245de9a79e0add8f9236fae6f40a8a45e2c4771ccc14db4e0fa", "typst-x86_64-apple-darwin/typst", Some("typst-x86_64-apple-darwin/LICENSE")),
        ("typst", "linux", true) => p!(TYPST, "typst-aarch64-unknown-linux-musl.tar.xz", "5aa8d74a3d906e60ea12a66ac2f37f8eef1b14cbad7182a745e393a10c23dcee", "typst-aarch64-unknown-linux-musl/typst", Some("typst-aarch64-unknown-linux-musl/LICENSE")),
        ("typst", "linux", false) => p!(TYPST, "typst-x86_64-unknown-linux-musl.tar.xz", "a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c", "typst-x86_64-unknown-linux-musl/typst", Some("typst-x86_64-unknown-linux-musl/LICENSE")),
        _ => None,
    }
}

/// The file name at the end of a release address.
fn file_of(url: &str) -> &str {
    url.rsplit('/').next().unwrap_or(url)
}

/// The programs an export as `format` needs that this computer hasn't got: "pandoc", "typst".
#[tauri::command]
pub fn export_tools_missing(app: AppHandle, format: String) -> Vec<String> {
    let tools = tools_dir(&app);
    let mut names = vec!["pandoc"];
    if format == "pdf" {
        names.push("typst");
    }
    names.into_iter().filter(|n| find_program(n, tools.as_deref()).is_none()).map(String::from).collect()
}

/// The system's own tar, by full path: it unpacks .zip (Windows 10 and later, macOS) as well as
/// .tar.gz and .tar.xz.
fn system_tar() -> PathBuf {
    if cfg!(windows) {
        let root = std::env::var_os("SystemRoot").map(PathBuf::from).unwrap_or_else(|| PathBuf::from(r"C:\Windows"));
        root.join("System32").join("tar.exe")
    } else if Path::new("/usr/bin/tar").is_file() {
        PathBuf::from("/usr/bin/tar")
    } else {
        PathBuf::from("/bin/tar")
    }
}

/// Downloads, checks and unpacks `names` ("pandoc", "typst") into the app's tools folder,
/// reporting `{name, done, total}` as the bytes arrive. Nothing is kept unless it matches its pin
/// and then runs.
#[tauri::command]
pub async fn install_export_tools(app: AppHandle, names: Vec<String>, on_progress: Channel<Value>) -> Result<(), String> {
    let tools = tools_dir(&app).ok_or("No folder to set the converters up in.")?;
    std::fs::create_dir_all(&tools).map_err(|e| format!("Could not create {}: {e}", tools.display()))?;
    for name in names.iter().filter(|n| *n == "pandoc" || *n == "typst") {
        let pin = pin(name).ok_or_else(|| format!("There is no ready-made {name} for this computer. Install it yourself, then try again."))?;
        let mut response = crate::updates::client()?
            .get(&pin.url)
            .send()
            .await
            .map_err(|e| format!("Could not download {name}: {e}"))?;
        if !response.status().is_success() {
            return Err(format!("Could not download {name}: GitHub answered {}", response.status()));
        }
        let total = response.content_length().unwrap_or(0);
        let mut bytes: Vec<u8> = Vec::with_capacity(total as usize);
        let mut last = 0u64;
        while let Some(chunk) = response.chunk().await.map_err(|e| format!("Could not download {name}: {e}"))? {
            bytes.extend_from_slice(&chunk);
            let done = bytes.len() as u64;
            if done - last >= 512 * 1024 || done == total {
                last = done;
                let _ = on_progress.send(json!({"name": name, "done": done, "total": total}));
            }
        }
        if !crate::updates::sha256_matches(&bytes, pin.sha256) {
            return Err(format!("The {name} download didn't match its checksum, so nothing was set up."));
        }
        let _ = on_progress.send(json!({"name": name, "done": bytes.len(), "total": total, "unpacking": true}));
        let tools = tools.clone();
        let name = name.clone();
        tauri::async_runtime::spawn_blocking(move || place_tool(&tools, &name, &pin, &bytes))
            .await
            .map_err(|e| e.to_string())??;
    }
    Ok(())
}

/// Unpacks the checked archive beside the tools folder and puts the program (and its licence) in
/// place once it runs.
fn place_tool(tools: &Path, name: &str, pin: &Pin, bytes: &[u8]) -> Result<(), String> {
    let work = tools.join(format!("_{name}-download"));
    let _ = std::fs::remove_dir_all(&work);
    std::fs::create_dir_all(&work).map_err(|e| format!("Could not create {}: {e}", work.display()))?;
    let result = (|| {
        let archive = work.join(file_of(&pin.url));
        std::fs::write(&archive, bytes).map_err(|e| format!("Could not save the {name} download: {e}"))?;
        let mut tar = command(&system_tar());
        tar.arg("-xf").arg(&archive).arg("-C").arg(&work).arg(pin.member);
        if let Some(licence) = pin.licence {
            tar.arg(licence);
        }
        run(tar, b"").map_err(|e| format!("Could not unpack {name}: {}", e.trim_start_matches("The note could not be exported: ")))?;
        let program = work.join(pin.member);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&program, std::fs::Permissions::from_mode(0o755));
        }
        let mut check = command(&program);
        check.arg("--version");
        run(check, b"").map_err(|_| format!("The downloaded {name} doesn't run on this computer, so it wasn't set up."))?;
        let target = tools.join(exe_name(name));
        let _ = std::fs::remove_file(&target);
        std::fs::rename(&program, &target).map_err(|e| format!("Could not put {name} in {}: {e}", tools.display()))?;
        if let Some(licence) = pin.licence {
            let _ = std::fs::rename(work.join(licence), tools.join(format!("{name}-LICENSE.txt")));
        }
        Ok(())
    })();
    let _ = std::fs::remove_dir_all(&work);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_platform_has_pins() {
        for name in ["pandoc", "typst"] {
            let p = pin(name).expect(name);
            assert!(p.url.starts_with("https://github.com/") && p.sha256.len() == 64, "{}", p.url);
            assert!(p.member.ends_with(&exe_name(name)), "{}", p.member);
        }
        assert!(pin("other").is_none());
    }

    #[cfg(unix)]
    #[test]
    fn big_output_does_not_hang() {
        // More than any pipe holds, both ways: before 0.99.2 this waited for the two-minute stop.
        let big = vec![b'x'; 4 * 1024 * 1024];
        let mut cat = Command::new("cat");
        cat.current_dir(std::env::temp_dir());
        let started = Instant::now();
        let out = run(cat, &big).unwrap();
        assert!(out.len() >= big.len() && started.elapsed() < Duration::from_secs(30));
    }

    /// Needs Pandoc and Typst on the PATH (skipped otherwise): a long note with a picture, as PDF,
    /// Word and HTML.
    #[test]
    fn long_note_exports() {
        if find_program("pandoc", None).is_none() || find_program("typst", None).is_none() {
            eprintln!("pandoc/typst not on PATH: skipped");
            return;
        }
        let root = std::env::temp_dir().join(format!("slate-export-long-{}", std::process::id()));
        let notes = root.join("Notes");
        std::fs::create_dir_all(&notes).unwrap();
        // A 1x1 PNG.
        let png: &[u8] = &[137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 144, 119, 83, 222, 0, 0, 0, 12, 73, 68, 65, 84, 120, 156, 99, 248, 207, 192, 0, 0, 3, 1, 1, 0, 201, 254, 146, 239, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130];
        std::fs::write(notes.join("pic.png"), png).unwrap();
        let doc = notes.join("Long.md");
        let mut markdown = String::from("# Long\n\n![a picture](pic.png)\n\n");
        for i in 0..400 {
            markdown.push_str(&format!("## Part {i}\n\nSome **bold** words and a [link](https://example.com).\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n"));
        }
        std::fs::write(&doc, &markdown).unwrap();
        for format in ["pdf", "docx", "html"] {
            let target = root.join(format!("Long.{format}"));
            let started = Instant::now();
            export_with(None, root.to_string_lossy().into(), doc.to_string_lossy().into(), format.into(), markdown.clone(), target.to_string_lossy().into()).unwrap();
            assert!(std::fs::metadata(&target).unwrap().len() > 1000, "{format}");
            assert!(started.elapsed() < Duration::from_secs(60), "{format} took {:?}", started.elapsed());
        }
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn pictures_stay_inside_the_folder() {
        let root = std::env::temp_dir().join("slate-export-test");
        let notes = root.join("Notes");
        std::fs::create_dir_all(&notes).unwrap();
        std::fs::write(notes.join("pic.png"), b"x").unwrap();
        std::fs::write(root.join("top.png"), b"x").unwrap();
        assert_eq!(picture_path(&root, &notes, "pic.png"), Some(notes.join("pic.png")));
        assert_eq!(picture_path(&root, &notes, "../top.png"), Some(root.join("top.png")));
        assert_eq!(picture_path(&root, &notes, "/top.png"), Some(root.join("top.png")));
        assert_eq!(picture_path(&root, &notes, "my%20pic.png"), Some(notes.join("my pic.png")));
        for bad in ["../../x.png", "https://example.com/a.png", "//x/a.png", "data:image/png;base64,AA", "file:///etc/x.png", "note.md", "..\\x.png", ""] {
            assert_eq!(picture_path(&root, &notes, bad), None, "{bad}");
        }
    }

    #[test]
    fn raw_parts_and_strange_pictures_go() {
        let mut doc: Value = serde_json::from_str(r#"{"pandoc-api-version":[1,23,1],"meta":{"x":1},"blocks":[
          {"t":"RawBlock","c":["html","<img src=/etc/passwd>"]},
          {"t":"Para","c":[{"t":"RawInline","c":["typst","x"]},
            {"t":"Image","c":[["",[],[]],[{"t":"Str","c":"in"}],["pic.png",""]]},
            {"t":"Image","c":[["",[],[]],[{"t":"Str","c":"web"}],["https://e.com/a.png",""]]}]}]}"#).unwrap();
        safe_document(&mut doc, &|src| if src == "pic.png" { Some(PathBuf::from("/notes/pic.png")) } else { None });
        let text = doc.to_string();
        assert!(!text.contains("passwd") && !text.contains("Raw") && !text.contains("e.com"), "{text}");
        assert!(text.contains("/notes/pic.png") && text.contains("\"web\"") && text.contains("\"meta\":{}"), "{text}");
    }
}
