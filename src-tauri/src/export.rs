//! Export a note as Word, PDF or HTML (0.99.0, Obsidian release I): the desktop twin of Core's
//! `POST .../export-note` (Metatrash internal/service/export_note.go). Runs Pandoc, and Typst for
//! PDF, when they are installed on this computer (on the PATH, or where their installers put them).
//!
//! The same care as the server's, because a synced note may come from someone else: Pandoc first
//! only parses the Markdown (raw HTML, raw TeX and raw blocks off), then every picture is checked
//! here and must be a picture file inside the open folder (never `..` out of it, never a web address
//! or a key file); anything else becomes its words, and raw blocks are dropped. Only then does
//! Pandoc write the file the person chose in the Save dialog.

use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

/// Pandoc's Markdown, with nothing passed through raw: the same reader as the server's.
const READER: &str = "markdown-raw_html-raw_tex-raw_attribute-yaml_metadata_block-pandoc_title_block+mark";
const PICTURES: &[&str] = &["png", "jpg", "jpeg", "gif", "svg", "webp"];
const MAX_PICTURES: usize = 200;
const TIMEOUT: Duration = Duration::from_secs(120);

/// Where a program may be when it isn't on the PATH: the installers' usual places.
fn find_program(name: &str) -> Option<PathBuf> {
    let exe = if cfg!(windows) { format!("{name}.exe") } else { name.to_string() };
    let mut places: Vec<PathBuf> = std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).map(|dir| dir.join(&exe)).collect())
        .unwrap_or_default();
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
/// of its error output.
fn run(mut cmd: Command, input: &[u8]) -> Result<Vec<u8>, String> {
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start the converter: {e}"))?;
    let mut stdin = child.stdin.take().ok_or("No input to the converter.")?;
    let data = input.to_vec();
    let writer = std::thread::spawn(move || {
        let _ = stdin.write_all(&data);
    });
    let started = Instant::now();
    loop {
        if child.try_wait().map_err(|e| e.to_string())?.is_some() {
            break;
        }
        if started.elapsed() > TIMEOUT {
            let _ = child.kill();
            let _ = child.wait();
            return Err("The export took longer than two minutes and was stopped.".into());
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    let _ = writer.join();
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        let line = err
            .lines()
            .map(str::trim)
            .find(|l| !l.is_empty() && !l.starts_with("[WARNING]"))
            .unwrap_or("the converter gave no reason.");
        return Err(format!("The note could not be exported: {line}"));
    }
    Ok(out.stdout)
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
pub fn export_note(root: String, document_path: String, format: String, markdown: String, target: String) -> Result<(), String> {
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
    let pandoc = find_program("pandoc").ok_or("PANDOC_MISSING")?;
    let folder = document.parent().ok_or("The note has no folder.")?.to_path_buf();

    let mut parse = command(&pandoc);
    parse.args(["--sandbox", "-f", READER, "-t", "json"]);
    let ast = run(parse, markdown.as_bytes())?;
    let mut doc: Value = serde_json::from_slice(&ast).map_err(|e| e.to_string())?;
    safe_document(&mut doc, &|src| picture_path(&root, &folder, src));
    let safe = serde_json::to_vec(&doc).map_err(|e| e.to_string())?;

    let title = document.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "Note".into());
    let mut write = command(&pandoc);
    write.args(["-f", "json", "-o"]).arg(&target);
    match wanted {
        "docx" => {
            write.args(["-t", "docx"]);
        }
        "html" => {
            write.args(["-t", "html5", "--standalone", "--embed-resources", "--mathml"]).arg(format!("--metadata=pagetitle:{title}"));
        }
        _ => {
            let typst = find_program("typst").ok_or("TYPST_MISSING")?;
            // Pandoc copies the pictures to the temporary folder for Typst, so Typst's root is
            // that drive's top: the pictures were already checked above.
            let temp = std::env::temp_dir();
            let top = temp.ancestors().last().unwrap_or(&temp).to_path_buf();
            write.args(["-t", "pdf"]).arg(format!("--pdf-engine={}", typst.display())).arg(format!("--pdf-engine-opt=--root={}", top.display()));
            write.current_dir(&temp);
        }
    }
    run(write, &safe)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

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
