//! Checking a folder that holds an Obsidian vault (0.88.0, Obsidian release D): the desktop twin
//! of Metatrash's vault report (Core 0.131.0, vault_report.go). On the desktop a vault is already
//! a folder of files, so there is nothing to import: open it, or copy it into the open folder, and
//! Check Folder as Obsidian Vault says what to look at: links that reach no file, Obsidian
//! features Collumii doesn't show as Obsidian does, and Obsidian's own folders found there.
//! tests/fixtures/obsidian-vault.json holds the cases Go and this agree on.
//!
//! Nothing here touches Tauri, so `cargo test` can run it on its own.

use crate::notes::{parse_note, NoteFacts, Resolver};
use serde::Serialize;
use std::collections::{BTreeSet, HashMap, HashSet};

const MAX_REPORT_LINKS: usize = 1000;
const MAX_REPORT_FILES: usize = 200;
const REPORT_NAME: &str = "Obsidian import report";
const KINDS: [&str; 9] = ["canvas", "base", "excalidraw", "kanban", "dataview", "tasks", "query", "templater", "templateWords"];

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct VaultLink {
    pub file: String,
    pub link: String,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct VaultFeature {
    pub kind: String,
    pub files: Vec<String>,
    pub count: usize,
}

#[derive(Serialize, Debug, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct VaultReport {
    pub folder: String,
    pub notes: usize,
    pub other_files: usize,
    pub obsidian_folders: Vec<String>,
    pub unresolved: Vec<VaultLink>,
    pub unresolved_count: usize,
    pub unsupported: Vec<VaultFeature>,
}

fn is_markdown_path(p: &str) -> bool {
    let lower = p.to_lowercase();
    lower.ends_with(".md") || lower.ends_with(".markdown")
}

/// finder.go hiddenPath: a name starting with a dot anywhere, or a folder's AGENTS.md.
fn hidden_path(p: &str) -> bool {
    p.split('/').any(|s| s.starts_with('.')) || p.rsplit('/').next().is_some_and(|n| n.eq_ignore_ascii_case("AGENTS.md"))
}

fn is_report_file(p: &str) -> bool {
    let base = p.rsplit('/').next().unwrap_or(p);
    base.starts_with(REPORT_NAME) && is_markdown_path(base)
}

/// The front matter of a note ("" when none) and the text after it.
fn front_and_body(text: &str) -> (&str, &str) {
    let first = if text.starts_with("---\n") { 4 } else if text.starts_with("---\r\n") { 5 } else { return ("", text) };
    let mut offset = first;
    for line in text[first..].split_inclusive('\n') {
        let t = line.trim_end_matches(['\r', '\n']);
        if t == "---" || t == "..." {
            return (&text[first..offset], &text[offset + line.len()..]);
        }
        offset += line.len();
    }
    ("", text)
}

/// `{{date}}`, `{{time}}` or `{{title}}`, with or without `:format`, in a line.
fn has_template_word(line: &str) -> bool {
    let mut rest = line;
    while let Some(at) = rest.find("{{") {
        let after = &rest[at + 2..];
        for word in ["date", "time", "title"] {
            if let Some(tail) = after.strip_prefix(word) {
                if tail.starts_with("}}") {
                    return true;
                }
                if let Some(fmt) = tail.strip_prefix(':') {
                    if let Some(end) = fmt.find("}}") {
                        if !fmt[..end].contains(['}', '\n']) {
                            return true;
                        }
                    }
                }
            }
        }
        rest = after;
    }
    false
}

/// vault_report.go noteFeatures: the kinds a note's text uses.
fn note_features(text: &str) -> Vec<&'static str> {
    let mut found = HashSet::new();
    let (front, body) = front_and_body(text);
    for line in front.split('\n') {
        if let Some((key, _)) = line.split_once(':') {
            match key.trim() {
                "excalidraw-plugin" => {
                    found.insert("excalidraw");
                }
                "kanban-plugin" => {
                    found.insert("kanban");
                }
                _ => {}
            }
        }
    }
    let mut fence = String::new();
    for line in body.split('\n') {
        let trimmed = line.trim_start_matches(' ');
        let indent = line.len() - trimmed.len();
        if !fence.is_empty() {
            if indent <= 3 && trimmed.starts_with(fence.as_str()) && trimmed.trim_start_matches(fence.chars().next().unwrap()).trim().is_empty() {
                fence.clear();
            }
            continue;
        }
        if indent <= 3 && (trimmed.starts_with("```") || trimmed.starts_with("~~~")) {
            let c = trimmed.chars().next().unwrap();
            fence = trimmed.chars().take_while(|&x| x == c).collect();
            let info = trimmed[fence.len()..].to_lowercase();
            match info.split_whitespace().next() {
                Some("dataview") | Some("dataviewjs") => {
                    found.insert("dataview");
                }
                Some("tasks") => {
                    found.insert("tasks");
                }
                Some("query") => {
                    found.insert("query");
                }
                _ => {}
            }
            continue;
        }
        if line.contains("<%") && line.contains("%>") {
            found.insert("templater");
        }
        if has_template_word(line) {
            found.insert("templateWords");
        }
    }
    KINDS.iter().copied().filter(|k| found.contains(k)).collect()
}

fn file_feature(p: &str) -> Option<&'static str> {
    let lower = p.to_lowercase();
    if lower.ends_with(".canvas") {
        Some("canvas")
    } else if lower.ends_with(".base") {
        Some("base")
    } else if lower.ends_with(".excalidraw") || lower.ends_with(".excalidraw.md") {
        Some("excalidraw")
    } else {
        None
    }
}

/// links.go resolveLink: where a Markdown link written in `dir` ("" or "a/b/") reaches, and
/// whether it names a folder; None when it leaves the space or names the top.
fn resolve_link(dir: &str, written: &str) -> Option<(String, bool)> {
    let is_folder = written.ends_with('/');
    let mut out: Vec<&str> = dir.split('/').filter(|s| !s.is_empty()).collect();
    for part in written.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                out.pop()?;
            }
            p => out.push(p),
        }
    }
    if out.is_empty() { None } else { Some((out.join("/"), is_folder)) }
}

/// The report for `folder` ("" or "a/b/") of a folder whose files are `paths` (all of them,
/// relative) with the Markdown files' text in `texts`.
pub fn vault_report(folder: &str, paths: &[String], texts: &HashMap<String, String>) -> VaultReport {
    let mut rep = VaultReport { folder: folder.to_string(), ..Default::default() };
    let mut paths = paths.to_vec();
    paths.sort();
    let mut shown = Vec::new();
    let mut obsidian = BTreeSet::new();
    let mut exists = HashSet::new();
    let mut folders = HashSet::new();
    for p in &paths {
        if let Some(rel) = p.strip_prefix(folder) {
            let segments: Vec<&str> = rel.split('/').collect();
            for (i, s) in segments[..segments.len() - 1].iter().enumerate() {
                let lower = s.to_lowercase();
                if lower == ".obsidian" || lower == ".trash" {
                    obsidian.insert(format!("{}/", segments[..=i].join("/")));
                    break;
                }
            }
        }
        if hidden_path(p) {
            continue;
        }
        shown.push(p.clone());
        exists.insert(p.clone());
        let parts: Vec<&str> = p.split('/').collect();
        for i in 1..parts.len() {
            folders.insert(parts[..i].join("/"));
        }
    }
    rep.obsidian_folders = obsidian.into_iter().collect();
    let mut facts: HashMap<String, NoteFacts> = HashMap::new();
    let mut aliases: HashMap<String, Vec<String>> = HashMap::new();
    let mut notes = Vec::new();
    let mut features: HashMap<&str, Vec<String>> = HashMap::new();
    for p in &shown {
        if !p.starts_with(folder) || is_report_file(p) {
            continue;
        }
        if let Some(kind) = file_feature(p) {
            features.entry(kind).or_default().push(p.clone());
        }
        let Some(text) = texts.get(p).filter(|_| is_markdown_path(p)) else {
            rep.other_files += 1;
            continue;
        };
        rep.notes += 1;
        notes.push(p.clone());
        let f = parse_note(text);
        for a in &f.aliases {
            aliases.entry(a.to_lowercase()).or_default().push(p.clone());
        }
        for kind in note_features(text) {
            if kind == "excalidraw" && file_feature(p) == Some("excalidraw") {
                continue;
            }
            features.entry(kind).or_default().push(p.clone());
        }
        facts.insert(p.clone(), f);
    }
    let resolver = Resolver::new(&shown, aliases);
    for p in &notes {
        let dir = match p.rfind('/') { Some(i) => &p[..=i], None => "" };
        let mut seen = HashSet::new();
        let mut add = |link: &str, rep: &mut VaultReport| {
            if !seen.insert(link.to_string()) {
                return;
            }
            rep.unresolved_count += 1;
            if rep.unresolved.len() < MAX_REPORT_LINKS {
                rep.unresolved.push(VaultLink { file: p.clone(), link: link.to_string() });
            }
        };
        let f = &facts[p];
        for w in &f.wiki {
            if resolver.resolve(&w.name, dir.trim_end_matches('/')).is_none() {
                add(&w.name, &mut rep);
            }
        }
        for l in &f.links {
            match resolve_link(dir, &l.path) {
                None => add(&l.path, &mut rep),
                Some((target, is_folder)) => {
                    if is_folder || folders.contains(&target) {
                        if !folders.contains(&target) {
                            add(&l.path, &mut rep);
                        }
                    } else if !exists.contains(&target) {
                        add(&l.path, &mut rep);
                    }
                }
            }
        }
    }
    for kind in KINDS {
        let Some(files) = features.remove(kind) else { continue };
        let files: Vec<String> = files.into_iter().collect::<BTreeSet<_>>().into_iter().collect();
        let count = files.len();
        rep.unsupported.push(VaultFeature { kind: kind.to_string(), files: files.into_iter().take(MAX_REPORT_FILES).collect(), count });
    }
    rep
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde::Deserialize;

    #[derive(Deserialize)]
    struct Link {
        file: String,
        link: String,
    }
    #[derive(Deserialize)]
    struct Feature {
        kind: String,
        files: Vec<String>,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Expect {
        notes: usize,
        other_files: usize,
        obsidian_folders: Vec<String>,
        unresolved: Vec<Link>,
        unsupported: Vec<Feature>,
    }
    #[derive(Deserialize)]
    struct Case {
        name: String,
        folder: String,
        files: HashMap<String, Option<String>>,
        expect: Expect,
    }
    #[derive(Deserialize)]
    struct Fixture {
        reports: Vec<Case>,
    }

    #[test]
    fn fixture_reports() {
        let fx: Fixture = serde_json::from_str(include_str!("../../tests/fixtures/obsidian-vault.json")).unwrap();
        for c in fx.reports {
            let paths: Vec<String> = c.files.keys().cloned().collect();
            let texts: HashMap<String, String> = c.files.iter().filter_map(|(p, t)| t.clone().map(|t| (p.clone(), t))).collect();
            let got = vault_report(&c.folder, &paths, &texts);
            assert_eq!((got.notes, got.other_files), (c.expect.notes, c.expect.other_files), "{}: counts", c.name);
            assert_eq!(got.obsidian_folders, c.expect.obsidian_folders, "{}: obsidian folders", c.name);
            let want: Vec<(String, String)> = c.expect.unresolved.into_iter().map(|l| (l.file, l.link)).collect();
            let have: Vec<(String, String)> = got.unresolved.into_iter().map(|l| (l.file, l.link)).collect();
            assert_eq!(have, want, "{}: unresolved", c.name);
            let want: Vec<(String, Vec<String>)> = c.expect.unsupported.into_iter().map(|f| (f.kind, f.files)).collect();
            let have: Vec<(String, Vec<String>)> = got.unsupported.into_iter().map(|f| (f.kind, f.files)).collect();
            assert_eq!(have, want, "{}: unsupported", c.name);
        }
    }

    #[test]
    fn template_words() {
        assert!(has_template_word("x {{date}} y"));
        assert!(has_template_word("{{date:YYYY-MM-DD}}"));
        assert!(has_template_word("{{title}}"));
        assert!(!has_template_word("{{@today:YYYY}}"));
        assert!(!has_template_word("{{dates}}"));
        assert!(!has_template_word("{{date"));
    }
}
