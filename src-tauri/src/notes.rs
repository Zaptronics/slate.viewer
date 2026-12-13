//! Links and finding in a folder (0.86.0, Obsidian release B): the desktop twin of Metatrash's
//! note facts and finder (Core 0.129.0: note_facts.go, finder.go, links.go). The same rules, read
//! from the folder's files each time instead of an index: wiki links and embeds, #tags and front
//! matter `tags:`, `aliases:`, the file finder (names, aliases, then text), a note's links (linked
//! from, links out, unlinked mentions), the tags list, and `path:`, `file:`, `tag:` and "phrases"
//! for best matches. tests/fixtures/wikilinks.json holds the cases Go, TypeScript and this agree on.
//!
//! Nothing here touches Tauri, so `cargo test` can run it on its own.

use serde::Serialize;
use std::collections::{HashMap, HashSet};

// ---- What a note holds ------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq)]
pub struct WikiLink {
    pub name: String,
    pub embed: bool,
    /// Byte offset of the name in the text.
    pub start: usize,
}

#[derive(Debug, Clone, PartialEq)]
pub struct MdLink {
    /// The written path, %-decoded, without #anchor or ?query.
    pub path: String,
    pub start: usize,
}

#[derive(Debug, Default, Clone)]
pub struct NoteFacts {
    pub links: Vec<MdLink>,
    pub wiki: Vec<WikiLink>,
    pub tags: Vec<String>,
    pub aliases: Vec<String>,
}

/// The text after front matter, where it starts, and the front matter ("" when none).
fn split_front_matter(text: &str) -> (&str, usize, &str) {
    let first = if text.starts_with("---\n") { 4 } else if text.starts_with("---\r\n") { 5 } else { return (text, 0, "") };
    let mut offset = first;
    for line in text[first..].split_inclusive('\n') {
        let t = line.trim_end_matches(['\r', '\n']);
        if t == "---" || t == "..." {
            let front = &text[first..offset];
            let end = offset + line.len();
            return (&text[end..], end, front);
        }
        offset += line.len();
    }
    (text, 0, "")
}

fn is_tag_char(c: char) -> bool {
    c.is_alphanumeric() || c == '_' || c == '-' || c == '/'
}

/// The #tag starting at byte `i` of `line` (without #), as Slate's tagAt: it starts the line or
/// follows a space or "(", is letters, digits, _, - and /, not all digits, not starting with /.
pub fn tag_at(line: &str, i: usize) -> Option<String> {
    if line.as_bytes().get(i) != Some(&b'#') {
        return None;
    }
    if i > 0 {
        let before = line[..i].chars().next_back()?;
        if !(before.is_whitespace() || before == '(') {
            return None;
        }
        // A link to a heading, [text](#anchor), or a reference [r]: #anchor, is not a tag.
        if before == '(' && line[..i - 1].ends_with(']') {
            return None;
        }
        let lead = line[..i].trim();
        if lead.starts_with('[') && lead.ends_with("]:") {
            return None;
        }
    }
    let body: String = line[i + 1..].chars().take_while(|&c| is_tag_char(c)).take(255).collect();
    if body.is_empty() || body.starts_with('/') || body.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    let tag = body.trim_end_matches('/').to_string();
    if tag.is_empty() { None } else { Some(tag) }
}

/// Byte ranges of a line's `code` spans.
fn code_spans(line: &str) -> Vec<(usize, usize)> {
    let b = line.as_bytes();
    let mut spans = Vec::new();
    let mut i = 0;
    while i < b.len() {
        if b[i] != b'`' {
            i += 1;
            continue;
        }
        let mut n = i;
        while n < b.len() && b[n] == b'`' {
            n += 1;
        }
        let run = &line[i..n];
        match line[n..].find(run) {
            Some(close) => {
                let end = n + close + run.len();
                spans.push((i, end));
                i = end;
            }
            None => i = n,
        }
    }
    spans
}

fn in_spans(spans: &[(usize, usize)], i: usize) -> bool {
    spans.iter().any(|&(a, b)| i >= a && i < b)
}

/// The note name inside [[...]] and where it starts: before the first | and #, trimmed.
pub fn wiki_name(inner: &str) -> Option<(String, usize)> {
    let mut target = inner;
    if let Some(pipe) = target.find('|') {
        target = target[..pipe].strip_suffix('\\').unwrap_or(&target[..pipe]);
    }
    if let Some(hash) = target.find('#') {
        target = &target[..hash];
    }
    let name = target.trim();
    if name.is_empty() || name.contains(['\n', '[', ']']) {
        return None;
    }
    Some((name.to_string(), target.find(name).unwrap_or(0)))
}

fn percent_decode(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let hex = s.get(i + 1..i + 3)?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

fn has_scheme(s: &str) -> bool {
    let mut chars = s.chars();
    if !chars.next().is_some_and(|c| c.is_ascii_alphabetic()) {
        return false;
    }
    for c in chars {
        if c == ':' {
            return true;
        }
        if !(c.is_ascii_alphanumeric() || c == '+' || c == '.' || c == '-') {
            return false;
        }
    }
    false
}

/// A Markdown link's target starting at byte `i` of `line` (links.go readLinkTarget).
fn read_link_target(line: &str, i: usize, line_start: usize, inline: bool) -> Option<MdLink> {
    let b = line.as_bytes();
    let (written, start) = if b.get(i) == Some(&b'<') {
        let end = line[i + 1..].find(['>', '\n'])?;
        if b[i + 1 + end] != b'>' {
            return None;
        }
        (&line[i + 1..i + 1 + end], line_start + i + 1)
    } else {
        let (mut j, mut depth) = (i, 0);
        while j < b.len() {
            let c = b[j];
            if c == b' ' || c == b'\t' || c == b'\n' || c == b'\r' {
                break;
            }
            if inline && c == b'(' {
                depth += 1;
            }
            if inline && c == b')' {
                if depth == 0 {
                    break;
                }
                depth -= 1;
            }
            j += 1;
        }
        (&line[i..j], line_start + i)
    };
    let written = match written.find(['#', '?']) { Some(cut) => &written[..cut], None => written };
    if written.is_empty() || written.starts_with('/') || has_scheme(written) {
        return None;
    }
    let path = if written.contains('%') { percent_decode(written)? } else { written.to_string() };
    Some(MdLink { path, start })
}

/// A front matter list key (`tags: [a, b]`, `tags: a, b` or `- a` lines). Tags lose a leading #
/// and split on spaces too; aliases split on commas only.
fn front_matter_values(front: &str, keys: &[&str]) -> Vec<String> {
    let is_tags = keys[0] == "tags";
    let lines: Vec<&str> = front.split('\n').map(|l| l.trim_end_matches('\r')).collect();
    let mut out = Vec::new();
    let add = |v: &str, out: &mut Vec<String>| {
        let v = v.trim().trim_matches(['"', '\'']);
        if is_tags {
            for t in v.replace(',', " ").split_whitespace() {
                let t = t.trim_start_matches('#').trim_end_matches('/');
                if !t.is_empty() && t.chars().all(is_tag_char) {
                    out.push(t.to_string());
                }
            }
        } else if !v.is_empty() {
            out.push(v.to_string());
        }
    };
    let mut i = 0;
    while i < lines.len() {
        let line = lines[i];
        i += 1;
        let Some((key, value)) = line.split_once(':') else { continue };
        if key.starts_with([' ', '\t']) || !keys.iter().any(|k| key.trim().eq_ignore_ascii_case(k)) {
            continue;
        }
        let value = value.trim();
        if value.starts_with('[') && value.ends_with(']') && value.len() >= 2 {
            for v in value[1..value.len() - 1].split(',') {
                add(v, &mut out);
            }
            continue;
        }
        if !value.is_empty() {
            if is_tags {
                add(value, &mut out);
            } else {
                for v in value.split(',') {
                    add(v, &mut out);
                }
            }
            continue;
        }
        while i < lines.len() {
            let item = lines[i].trim();
            if !(item.starts_with("- ") || item == "-") {
                break;
            }
            add(&item[1..], &mut out);
            i += 1;
        }
    }
    out
}

fn unique_fold(values: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    values.into_iter().filter(|v| seen.insert(v.to_lowercase())).collect()
}

/// Reads a Markdown file's links, wiki links, tags and aliases (note_facts.go parseNote).
pub fn parse_note(text: &str) -> NoteFacts {
    let mut f = NoteFacts::default();
    let (body, mut offset, front) = split_front_matter(text);
    if !front.is_empty() {
        f.tags = front_matter_values(front, &["tags", "tag"]);
        f.aliases = front_matter_values(front, &["aliases", "alias"]);
    }
    let mut fence = String::new();
    for line in body.split_inclusive('\n') {
        let start = offset;
        offset += line.len();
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
            continue;
        }
        // Reference definitions: [id]: target
        let lead = line.len() - line.trim_start_matches(' ').len();
        if lead <= 3 && line[lead..].starts_with('[') {
            if let Some(close) = line[lead..].find("]:") {
                let label = &line[lead + 1..lead + close];
                if !label.is_empty() && !label.contains(['[', ']', '\n']) {
                    let mut j = lead + close + 2;
                    while j < line.len() && matches!(line.as_bytes()[j], b' ' | b'\t') {
                        j += 1;
                    }
                    if let Some(l) = read_link_target(line, j, start, false) {
                        f.links.push(l);
                    }
                    continue;
                }
            }
        }
        let code = code_spans(line);
        let b = line.as_bytes();
        let mut i = 0;
        while i + 1 < b.len() {
            if in_spans(&code, i) {
                i += 1;
                continue;
            }
            if b[i] == b'[' && b[i + 1] == b'[' {
                let Some(close) = line[i + 2..].find("]]") else { break };
                let inner = &line[i + 2..i + 2 + close];
                if let Some((name, at)) = wiki_name(inner) {
                    f.wiki.push(WikiLink { name, embed: i > 0 && b[i - 1] == b'!', start: start + i + 2 + at });
                }
                i += 2 + close + 2;
                continue;
            }
            if b[i] == b']' && b[i + 1] == b'(' {
                let mut j = i + 2;
                while j < b.len() && matches!(b[j], b' ' | b'\t') {
                    j += 1;
                }
                if let Some(l) = read_link_target(line, j, start, true) {
                    f.links.push(l);
                }
                i += 2;
                continue;
            }
            if b[i] == b'#' {
                if let Some(tag) = tag_at(line, i) {
                    i += 1 + tag.len();
                    f.tags.push(tag);
                    continue;
                }
            }
            i += 1;
        }
    }
    f.tags = unique_fold(std::mem::take(&mut f.tags));
    f
}

// ---- Finding the file a wiki link names (wiki.ts resolveWikiLink) -----------------------------

fn strip_note_extension(name: &str) -> &str {
    let lower = name.to_lowercase();
    for ext in [".md", ".markdown", ".mdown", ".mkd"] {
        if lower.ends_with(ext) && name.len() >= ext.len() && name.is_char_boundary(name.len() - ext.len()) {
            return &name[..name.len() - ext.len()];
        }
    }
    name
}

fn base_name(p: &str) -> &str {
    p.rsplit('/').next().unwrap_or(p)
}

fn dir_name(p: &str) -> &str {
    match p.rfind('/') { Some(i) => &p[..i], None => "" }
}

/// space.ts legacySpaceSlug, without its accent folding (the desktop has no Unicode tables):
/// older notes were saved under a slug of their title.
fn legacy_slug(name: &str) -> String {
    let mut slug = String::new();
    for c in name.to_lowercase().chars() {
        if c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '_' | '-') {
            slug.push(c);
        } else if !slug.ends_with('-') {
            slug.push('-');
        }
    }
    while slug.contains("--") {
        slug = slug.replace("--", "-");
    }
    let slug = slug.trim_start_matches(['-', '.']).trim_end_matches('-').to_string();
    if slug.is_empty() { "note".into() } else { slug }
}

pub struct Resolver {
    files: Vec<String>,
    /// Lower-case alias -> notes that have it.
    aliases: HashMap<String, Vec<String>>,
}

impl Resolver {
    pub fn new(files: &[String], aliases: HashMap<String, Vec<String>>) -> Self {
        let mut files = files.to_vec();
        files.sort();
        Resolver { files, aliases }
    }

    /// From every note's facts: aliases by lower-case name.
    pub fn from_notes(files: &[String], facts: &HashMap<String, NoteFacts>) -> Self {
        let mut aliases: HashMap<String, Vec<String>> = HashMap::new();
        let mut paths: Vec<&String> = facts.keys().collect();
        paths.sort();
        for p in paths {
            for a in &facts[p].aliases {
                aliases.entry(a.to_lowercase()).or_default().push(p.clone());
            }
        }
        Resolver::new(files, aliases)
    }

    /// The file `name` finds from a note in `folder` ("" or "a/b"), or None.
    pub fn resolve(&self, name: &str, folder: &str) -> Option<String> {
        let name = name.split('#').next().unwrap_or("").trim();
        let spelling = strip_note_extension(name).replace('\\', "/");
        let spelling = spelling.trim_start_matches('/');
        let wanted = spelling.to_lowercase();
        if wanted.is_empty() {
            return None;
        }
        let ends = |bare: &str, s: &str| bare == s || bare.ends_with(&format!("/{s}"));
        let mut candidates: Vec<String> = self.files.iter().filter(|f| ends(strip_note_extension(f), spelling)).cloned().collect();
        if candidates.is_empty() {
            let slug = legacy_slug(base_name(&wanted));
            candidates = self
                .files
                .iter()
                .filter(|f| {
                    let bare = strip_note_extension(f).to_lowercase();
                    ends(&bare, &wanted) || (!wanted.contains('/') && base_name(&bare) == slug)
                })
                .cloned()
                .collect();
        }
        if candidates.is_empty() {
            candidates = self.aliases.get(&wanted).cloned().unwrap_or_default();
        }
        let folder = folder.trim_end_matches('/').to_lowercase();
        candidates.sort_by_key(|f| (folder_distance(&f.to_lowercase(), &folder), f.len()));
        candidates.into_iter().next()
    }
}

/// How far `file` is from `folder`: 0 in it, small under it, large elsewhere.
fn folder_distance(file: &str, folder: &str) -> usize {
    let dir = dir_name(file);
    if dir == folder {
        0
    } else if folder.is_empty() {
        1 + dir.matches('/').count() + 1
    } else if dir.starts_with(&format!("{folder}/")) {
        1 + dir[folder.len()..].matches('/').count()
    } else {
        100 + file.matches('/').count() + 1
    }
}

/// Where a Markdown link written in `folder` reaches, or None when it leaves the folder.
fn resolve_md_link(folder: &str, written: &str) -> Option<String> {
    let mut out: Vec<&str> = folder.split('/').filter(|s| !s.is_empty()).collect();
    for part in written.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                out.pop()?;
            }
            p => out.push(p),
        }
    }
    if out.is_empty() { None } else { Some(out.join("/")) }
}

// ---- The finder (finder.go) -------------------------------------------------------------------

/// fuzzy.ts scoreOf: every query character in order; more for runs, the name and word starts.
pub fn fuzzy_score(item: &str, q: &str) -> Option<f64> {
    let text: Vec<char> = item.to_lowercase().chars().collect();
    let name_start = text.iter().rposition(|&c| c == '/').map_or(0, |i| i + 1);
    let (mut score, mut pos, mut previous) = (0.0, 0usize, -2isize);
    for ch in q.chars() {
        let found = (pos..text.len()).find(|&i| text[i] == ch)?;
        if found as isize == previous + 1 {
            score += 3.0;
        }
        if found >= name_start {
            score += 2.0;
        }
        if found == name_start || found == 0 || " \t/_.-".contains(text[found - 1]) || text[found - 1].is_whitespace() {
            score += 4.0;
        }
        score -= (found - pos) as f64 * 0.05;
        previous = found as isize;
        pos = found + 1;
    }
    if text[name_start..].iter().collect::<String>().starts_with(q) {
        score += 10.0;
    }
    Some(score)
}

#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FoundFile {
    pub path: String,
    pub kind: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub alias: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
}

#[derive(Serialize, Debug)]
pub struct FindResult {
    pub names: Vec<FoundFile>,
    pub text: Vec<FoundFile>,
}

const FIND_LIMIT: usize = 30;
const FIND_TEXT_LIMIT: usize = 10;

fn clip(line: &str) -> String {
    let line = line.trim();
    match line.char_indices().nth(200) {
        Some((i, _)) => format!("{}…", &line[..i]),
        None => line.to_string(),
    }
}

/// Names (and aliases) first, best first, nearest `near` first; then notes whose text holds the
/// query. `files` are every listed file; `texts` the notes' text.
pub fn find(files: &[String], texts: &HashMap<String, String>, query: &str, near: Option<&str>) -> FindResult {
    let query = query.trim();
    let q: String = query.to_lowercase().split_whitespace().collect();
    let near = near.map(dir_name).unwrap_or("").to_lowercase();
    let mut hits: Vec<(FoundFile, f64, usize)> = Vec::new();
    if q.is_empty() {
        return FindResult { names: Vec::new(), text: Vec::new() };
    }
    for f in files {
        if let Some(score) = fuzzy_score(f, &q) {
            hits.push((FoundFile { path: f.clone(), kind: "name", alias: None, line: None, text: None }, score, folder_distance(&f.to_lowercase(), &near)));
        }
    }
    let named: HashSet<String> = hits.iter().map(|h| h.0.path.clone()).collect();
    let mut notes: Vec<&String> = texts.keys().collect();
    notes.sort();
    for p in &notes {
        if named.contains(*p) {
            continue;
        }
        let facts = parse_note(&texts[*p]);
        let best = facts.aliases.iter().filter_map(|a| fuzzy_score(a, &q).map(|s| (s, a))).max_by(|x, y| x.0.total_cmp(&y.0));
        if let Some((score, alias)) = best {
            hits.push((FoundFile { path: (*p).clone(), kind: "alias", alias: Some(alias.clone()), line: None, text: None }, score - 1.0, folder_distance(&p.to_lowercase(), &near)));
        }
    }
    hits.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.2.cmp(&b.2)).then(a.0.path.len().cmp(&b.0.path.len())).then(a.0.path.cmp(&b.0.path)));
    let names: Vec<FoundFile> = hits.into_iter().take(FIND_LIMIT).map(|h| h.0).collect();
    let listed: HashSet<String> = names.iter().map(|f| f.path.clone()).collect();
    let needle = query.to_lowercase();
    let mut text = Vec::new();
    for p in notes {
        if text.len() == FIND_TEXT_LIMIT {
            break;
        }
        if listed.contains(p) {
            continue;
        }
        if let Some((i, line)) = texts[p].lines().enumerate().find(|(_, l)| l.to_lowercase().contains(&needle)) {
            text.push(FoundFile { path: p.clone(), kind: "text", alias: None, line: Some(i + 1), text: Some(clip(line)) });
        }
    }
    FindResult { names, text }
}

// ---- A note's links (links.go linksTo) --------------------------------------------------------

#[derive(Serialize, Debug, Clone)]
pub struct LinkLine {
    pub line: usize,
    pub text: String,
}

#[derive(Serialize, Debug, Clone)]
pub struct LinkingFile {
    pub path: String,
    pub links: usize,
    pub lines: Vec<LinkLine>,
}

#[derive(Serialize, Debug, Clone)]
pub struct OutgoingLink {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub missing: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub embed: bool,
    pub links: usize,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LinksInfo {
    pub linked_from: Vec<LinkingFile>,
    pub outgoing: Vec<OutgoingLink>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub unlinked: Option<Vec<LinkingFile>>,
}

fn line_of(text: &str, at: usize) -> usize {
    text.as_bytes()[..at.min(text.len())].iter().filter(|&&b| b == b'\n').count()
}

fn lines_at(text: &str, offsets: &mut [usize]) -> Vec<LinkLine> {
    offsets.sort_unstable();
    let lines: Vec<&str> = text.lines().collect();
    let mut out: Vec<LinkLine> = Vec::new();
    for &off in offsets.iter() {
        let n = line_of(text, off);
        if out.len() == 3 || n >= lines.len() || out.last().is_some_and(|l| l.line == n + 1) {
            continue;
        }
        out.push(LinkLine { line: n + 1, text: clip(lines[n]) });
    }
    out
}

/// Whether `line` holds `name` (lower case) as whole words, not inside a link or after #.
pub fn mentions(line: &str, name: &str) -> bool {
    let low = line.to_lowercase();
    let word = |c: Option<char>| c.is_some_and(|c| c.is_alphanumeric() || c == '_');
    let mut from = 0;
    while let Some(i) = low[from..].find(name) {
        let i = from + i;
        let end = i + name.len();
        from = i + low[i..].chars().next().map_or(1, |c| c.len_utf8());
        let before = low[..i].chars().next_back();
        if word(before) || word(low[end..].chars().next()) || before == Some('#') {
            continue;
        }
        if let Some(open) = low[..i].rfind("[[") {
            if !low[open..i].contains("]]") {
                continue;
            }
        }
        if let Some(bracket) = low[..i].rfind('[') {
            if !low[bracket..i].contains(']') && low[end..].contains("](") {
                continue;
            }
        }
        return true;
    }
    false
}

/// The links of note `p`: what links to it, where it links, and (with `unlinked`) the notes
/// that mention its name or an alias without a link. `files` are every listed file.
pub fn links_of(p: &str, files: &[String], texts: &HashMap<String, String>, unlinked: bool) -> LinksInfo {
    let facts: HashMap<String, NoteFacts> = texts.iter().map(|(k, v)| (k.clone(), parse_note(v))).collect();
    let resolver = Resolver::from_notes(files, &facts);
    let mut paths: Vec<&String> = facts.keys().collect();
    paths.sort();
    let mut linked_from = Vec::new();
    let mut linking = HashSet::new();
    for fp in &paths {
        if fp.as_str() == p {
            continue;
        }
        let f = &facts[*fp];
        let folder = dir_name(fp);
        let mut at: Vec<usize> = Vec::new();
        for l in &f.links {
            if resolve_md_link(folder, &l.path).as_deref() == Some(p) {
                at.push(l.start);
            }
        }
        for l in &f.wiki {
            if resolver.resolve(&l.name, folder).as_deref() == Some(p) {
                at.push(l.start);
            }
        }
        if at.is_empty() {
            continue;
        }
        linking.insert((*fp).clone());
        let n = at.len();
        linked_from.push(LinkingFile { path: (*fp).clone(), links: n, lines: lines_at(&texts[*fp], &mut at) });
    }
    let mut outgoing: Vec<OutgoingLink> = Vec::new();
    if let Some(own) = facts.get(p) {
        let folder = dir_name(p);
        let known: HashSet<&String> = files.iter().collect();
        let add = |key: Option<String>, name: Option<String>, missing: bool, embed: bool, out: &mut Vec<OutgoingLink>| {
            if let Some(o) = out.iter_mut().find(|o| (key.is_some() && o.path == key) || (key.is_none() && o.name.as_deref().map(str::to_lowercase) == name.as_deref().map(str::to_lowercase))) {
                o.links += 1;
                o.embed |= embed;
                return;
            }
            out.push(OutgoingLink { path: key, name, missing, embed, links: 1 });
        };
        for l in &own.links {
            if l.path.ends_with('/') {
                continue;
            }
            if let Some(target) = resolve_md_link(folder, &l.path) {
                let exists = known.contains(&target) || texts.contains_key(&target);
                add(Some(target), None, !exists, false, &mut outgoing);
            }
        }
        for l in &own.wiki {
            match resolver.resolve(&l.name, folder) {
                Some(target) => add(Some(target), None, false, l.embed, &mut outgoing),
                None => add(None, Some(l.name.clone()), true, l.embed, &mut outgoing),
            }
        }
    }
    let unlinked = unlinked.then(|| {
        let mut names = vec![strip_note_extension(base_name(p)).to_string()];
        if let Some(own) = facts.get(p) {
            names.extend(own.aliases.iter().cloned());
        }
        let mut out: Vec<LinkingFile> = Vec::new();
        for fp in &paths {
            if fp.as_str() == p || linking.contains(*fp) || fp.split('/').any(|s| s.starts_with('.')) {
                continue;
            }
            let mut file = LinkingFile { path: (*fp).clone(), links: 0, lines: Vec::new() };
            for (i, line) in texts[*fp].lines().enumerate() {
                if names.iter().any(|n| n.chars().count() >= 3 && mentions(line, &n.to_lowercase())) {
                    file.links += 1;
                    if file.lines.len() < 3 {
                        file.lines.push(LinkLine { line: i + 1, text: clip(line) });
                    }
                }
            }
            if file.links > 0 && out.len() < 50 {
                out.push(file);
            }
        }
        out
    });
    LinksInfo { linked_from, outgoing, unlinked }
}

// ---- Tags -------------------------------------------------------------------------------------

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct TagCount {
    pub tag: String,
    pub count: usize,
}

pub fn tags(texts: &HashMap<String, String>) -> Vec<TagCount> {
    let mut counts: HashMap<String, TagCount> = HashMap::new();
    let mut paths: Vec<&String> = texts.keys().collect();
    paths.sort();
    for p in paths {
        for t in parse_note(&texts[p]).tags {
            counts.entry(t.to_lowercase()).and_modify(|c| c.count += 1).or_insert(TagCount { tag: t, count: 1 });
        }
    }
    let mut out: Vec<TagCount> = counts.into_values().collect();
    out.sort_by_key(|c| c.tag.to_lowercase());
    out
}

pub fn has_tag(tags: &[String], tag: &str) -> bool {
    let tag = tag.trim_start_matches('#').to_lowercase();
    tags.iter().any(|t| {
        let t = t.to_lowercase();
        t == tag || t.starts_with(&format!("{tag}/"))
    })
}

// ---- Search operators (finder.go parseSearchOperators) ----------------------------------------

#[derive(Debug, Default, PartialEq)]
pub struct SearchOperators {
    pub paths: Vec<String>,
    pub files: Vec<String>,
    pub tags: Vec<String>,
    pub phrases: Vec<String>,
    /// The words left to rank by (phrases' words included).
    pub rest: String,
}

impl SearchOperators {
    pub fn any(&self) -> bool {
        !(self.paths.is_empty() && self.files.is_empty() && self.tags.is_empty() && self.phrases.is_empty())
    }

    /// Whether note `p` with `text` passes every operator.
    pub fn keep(&self, p: &str, text: &str) -> bool {
        let low = p.to_lowercase();
        if !self.paths.iter().all(|v| low.contains(v)) || !self.files.iter().all(|v| base_name(&low).contains(v)) {
            return false;
        }
        if !self.tags.is_empty() {
            let tags = parse_note(text).tags;
            if !self.tags.iter().all(|t| has_tag(&tags, t)) {
                return false;
            }
        }
        let body = text.to_lowercase();
        self.phrases.iter().all(|v| body.contains(v))
    }

    /// Up to three lines holding a phrase.
    pub fn phrase_lines(&self, text: &str) -> Vec<(usize, String)> {
        text.lines()
            .enumerate()
            .filter(|(_, l)| {
                let low = l.to_lowercase();
                self.phrases.iter().any(|v| low.contains(v))
            })
            .take(3)
            .map(|(i, l)| (i + 1, l.to_string()))
            .collect()
    }
}

pub fn parse_search_operators(q: &str) -> SearchOperators {
    let mut o = SearchOperators::default();
    let mut rest: Vec<String> = Vec::new();
    let chars: Vec<char> = q.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == ' ' || chars[i] == '\t' {
            i += 1;
            continue;
        }
        let (mut j, mut quoted) = (i, false);
        while j < chars.len() && (quoted || (chars[j] != ' ' && chars[j] != '\t')) {
            if chars[j] == '"' {
                quoted = !quoted;
            }
            j += 1;
        }
        let token: String = chars[i..j].iter().collect();
        i = j;
        let (key, value) = token.split_once(':').map_or((token.as_str(), ""), |(k, v)| (k, v));
        let value = value.trim_matches('"');
        let has_key = token.contains(':');
        if has_key && key.eq_ignore_ascii_case("path") && !value.is_empty() {
            o.paths.push(value.to_lowercase());
        } else if has_key && key.eq_ignore_ascii_case("file") && !value.is_empty() {
            o.files.push(value.to_lowercase());
        } else if has_key && key.eq_ignore_ascii_case("tag") && !value.is_empty() {
            o.tags.push(value.trim_start_matches('#').to_string());
        } else if token.chars().count() > 2 && token.starts_with('"') && token.ends_with('"') {
            let phrase = token[1..token.len() - 1].trim().to_string();
            if !phrase.is_empty() {
                o.phrases.push(phrase.to_lowercase());
                rest.push(phrase);
            }
        } else {
            rest.push(token.trim_matches('"').to_string());
        }
    }
    o.rest = rest.join(" ");
    o
}

// ---- The graph (0.98.0, Obsidian release H) ------------------------------------------------------

/// One dot of the graph: a file, or (missing) a wiki link's name that finds no file yet.
#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct GraphNode {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub missing: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub note: bool,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    pub links: usize,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct GraphEdge {
    pub from: String,
    pub to: String,
    pub links: usize,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct Graph {
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub truncated: bool,
}

const GRAPH_MAX_NODES: usize = 5000;

fn is_agents_file(p: &str) -> bool {
    base_name(p) == "AGENTS.md"
}

/// The twin of Metatrash's graph.go: notes sorted by path, then attachments and missing names
/// ("?" + lower-case name) sorted by id, and the links between them. `prefix` keeps the dots inside
/// one folder; folders' AGENTS.md are left out. `files` and `texts` already leave hidden files out
/// unless asked for.
pub fn graph(files: &[String], texts: &HashMap<String, String>, prefix: &str) -> Graph {
    let prefix = prefix.trim_matches('/');
    let inside = |p: &str| !is_agents_file(p) && (prefix.is_empty() || p.starts_with(&format!("{prefix}/")));
    let facts: HashMap<String, NoteFacts> = texts.iter().map(|(k, v)| (k.clone(), parse_note(v))).collect();
    let resolver = Resolver::from_notes(files, &facts);
    let known: HashSet<&String> = files.iter().collect();
    let mut paths: Vec<&String> = facts.keys().filter(|p| inside(p)).collect();
    paths.sort();
    let mut nodes: HashMap<String, GraphNode> = HashMap::new();
    let mut order: Vec<String> = Vec::new();
    let mut add_node = |id: String, n: GraphNode, nodes: &mut HashMap<String, GraphNode>| {
        if !nodes.contains_key(&id) {
            order.push(id.clone());
            nodes.insert(id, n);
        }
    };
    for p in &paths {
        let n = GraphNode { id: (*p).clone(), path: Some((*p).clone()), name: None, missing: false, note: true, tags: facts[*p].tags.clone(), links: 0 };
        add_node((*p).clone(), n, &mut nodes);
    }
    let mut edges: HashMap<(String, String), usize> = HashMap::new();
    let mut edge_order: Vec<(String, String)> = Vec::new();
    let mut link = |from: &str, to: &str| {
        if from == to {
            return;
        }
        let k = (from.to_string(), to.to_string());
        if !edges.contains_key(&k) {
            edge_order.push(k.clone());
        }
        *edges.entry(k).or_insert(0) += 1;
    };
    let attachment = |t: &str| GraphNode { id: t.to_string(), path: Some(t.to_string()), name: None, missing: false, note: false, tags: vec![], links: 0 };
    for p in &paths {
        let f = &facts[*p];
        let folder = dir_name(p);
        for l in &f.links {
            if l.path.ends_with('/') {
                continue;
            }
            let Some(target) = resolve_md_link(folder, &l.path) else { continue };
            if !(known.contains(&target) || texts.contains_key(&target)) || !inside(&target) {
                continue;
            }
            if !facts.contains_key(&target) {
                add_node(target.clone(), attachment(&target), &mut nodes);
            }
            link(p, &target);
        }
        for l in &f.wiki {
            if let Some(target) = resolver.resolve(&l.name, folder) {
                if !inside(&target) {
                    continue;
                }
                if !facts.contains_key(&target) {
                    add_node(target.clone(), attachment(&target), &mut nodes);
                }
                link(p, &target);
                continue;
            }
            let name = l.name.trim();
            if name.is_empty() {
                continue;
            }
            let id = format!("?{}", name.to_lowercase());
            add_node(id.clone(), GraphNode { id: id.clone(), path: None, name: Some(name.to_string()), missing: true, note: false, tags: vec![], links: 0 }, &mut nodes);
            link(p, &id);
        }
    }
    let notes = paths.len();
    order[notes..].sort();
    let mut truncated = false;
    if order.len() > GRAPH_MAX_NODES {
        let mut count: HashMap<&str, usize> = HashMap::new();
        for ((a, b), n) in &edges {
            *count.entry(a).or_insert(0) += n;
            *count.entry(b).or_insert(0) += n;
        }
        let mut ranked = order.clone();
        ranked.sort_by_key(|id| std::cmp::Reverse(count.get(id.as_str()).copied().unwrap_or(0)));
        let keep: HashSet<String> = ranked.into_iter().take(GRAPH_MAX_NODES).collect();
        order.retain(|id| keep.contains(id));
        edge_order.retain(|(a, b)| keep.contains(a) && keep.contains(b));
        truncated = true;
    }
    let mut out_edges = Vec::new();
    for k in &edge_order {
        let n = edges[k];
        nodes.get_mut(&k.0).unwrap().links += n;
        nodes.get_mut(&k.1).unwrap().links += n;
        out_edges.push(GraphEdge { from: k.0.clone(), to: k.1.clone(), links: n });
    }
    let out_nodes = order.iter().map(|id| nodes[id].clone()).collect();
    Graph { nodes: out_nodes, edges: out_edges, truncated }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(serde::Deserialize)]
    struct GraphFixture { files: HashMap<String, String>, cases: Vec<GraphCase> }
    #[derive(serde::Deserialize)]
    struct GraphCase { prefix: String, hidden: bool, nodes: Vec<String>, missing: Vec<String>, edges: Vec<String> }

    /// The shared graph fixture: the desktop draws the same dots and lines as Metatrash's graph.go.
    #[test]
    fn graph_fixture() {
        let fx: GraphFixture = serde_json::from_str(include_str!("../../tests/fixtures/graph.json")).unwrap();
        for c in &fx.cases {
            let shown = |p: &String| c.hidden || !p.split('/').any(|s| s.starts_with('.'));
            let files: Vec<String> = fx.files.keys().filter(|p| shown(p)).cloned().collect();
            let texts: HashMap<String, String> = fx.files.iter().filter(|(p, _)| p.ends_with(".md") && shown(p)).map(|(k, v)| (k.clone(), v.clone())).collect();
            let g = graph(&files, &texts, &c.prefix);
            let nodes: Vec<String> = g.nodes.iter().map(|n| n.id.clone()).collect();
            let missing: Vec<String> = g.nodes.iter().filter(|n| n.missing).map(|n| n.id.clone()).collect();
            let mut edges: Vec<String> = g.edges.iter().map(|e| format!("{}>{}={}", e.from, e.to, e.links)).collect();
            edges.sort();
            let mut want = c.edges.clone();
            want.sort();
            assert_eq!(nodes, c.nodes, "nodes, prefix {:?} hidden {}", c.prefix, c.hidden);
            assert_eq!(missing, c.missing);
            assert_eq!(edges, want, "edges, prefix {:?} hidden {}", c.prefix, c.hidden);
        }
    }

    #[derive(serde::Deserialize)]
    struct Fixture {
        files: Vec<String>,
        aliases: HashMap<String, Vec<String>>,
        resolve: Vec<Case>,
        parse: Vec<ParseCase>,
        tags: Vec<TagCase>,
    }
    #[derive(serde::Deserialize)]
    struct Case { name: String, from: String, want: String }
    #[derive(serde::Deserialize)]
    struct ParseCase { inner: String, name: String }
    #[derive(serde::Deserialize)]
    struct TagCase { text: String, tags: Vec<String> }

    /// The shared fixture: the desktop finds and reads wiki links as Metatrash and the Viewer do.
    #[test]
    fn wiki_link_fixture() {
        let fx: Fixture = serde_json::from_str(include_str!("../../tests/fixtures/wikilinks.json")).unwrap();
        let mut aliases: HashMap<String, Vec<String>> = HashMap::new();
        for (note, list) in &fx.aliases {
            let file = fx.files.iter().find(|f| strip_note_extension(base_name(f)) == note).unwrap();
            for a in list {
                aliases.entry(a.to_lowercase()).or_default().push(file.clone());
            }
        }
        let r = Resolver::new(&fx.files, aliases);
        for c in &fx.resolve {
            let got = r.resolve(&c.name, dir_name(&c.from)).unwrap_or_default();
            assert_eq!(got, c.want, "[[{}]] from {:?}", c.name, c.from);
        }
        for c in &fx.parse {
            let facts = parse_note(&format!("[[{}]]", c.inner));
            let name = facts.wiki.first().map(|w| w.name.clone()).unwrap_or_default();
            assert_eq!(name, c.name, "parse [[{}]]", c.inner);
        }
        for c in &fx.tags {
            assert_eq!(parse_note(&c.text).tags, c.tags, "tags of {:?}", c.text);
        }
    }

    #[test]
    fn note_facts() {
        let text = "---\ntags: [project, \"#area/home\"]\naliases:\n  - Big Plan\n  - BP\n---\n# Plan #notatag\n\nSee [[Ideas]], ![[pics/photo.png|300]] and [[Ideas#Next|next]]. #todo and #todo again, `[[code]]` #1.\n```\n[[fenced]] #fenced\n```\n[md](other.md) [w](https://x.com/a.md) [e](my%20note.md#top)\n[ref]: ./r.md\n";
        let f = parse_note(text);
        assert_eq!(f.tags, ["project", "area/home", "notatag", "todo"]);
        assert_eq!(f.aliases, ["Big Plan", "BP"]);
        let names: Vec<(&str, bool)> = f.wiki.iter().map(|w| (w.name.as_str(), w.embed)).collect();
        assert_eq!(names, [("Ideas", false), ("pics/photo.png", true), ("Ideas", false)]);
        assert_eq!(&text[f.wiki[1].start..f.wiki[1].start + 14], "pics/photo.png");
        let links: Vec<&str> = f.links.iter().map(|l| l.path.as_str()).collect();
        assert_eq!(links, ["other.md", "my note.md", "./r.md"]);
    }

    fn space() -> (Vec<String>, HashMap<String, String>) {
        let notes = [
            ("people/Ann Smith.md", "---\naliases: [Ann]\n---\n# Ann\nWorks on [[Budget]] and [[Missing note]]; see [plan](../Plan.md) and ![[Budget]].\n"),
            ("Budget.md", "# Budget\nAsk [[Ann Smith]] first.\nThen [[Ann|her]] again.\n"),
            ("Plan.md", "# Plan\nAnn will help. Ann Smithers won't. #ann is a tag.\n"),
            ("Log.md", "# Log\n[Ann Smith](people/Ann%20Smith.md) called.\n"),
            ("projects/Garden plan.md", "---\ntags: [home]\n---\n# Garden\nPlant tomatoes in spring. #home/garden\n"),
            ("Shopping.md", "---\naliases: [Groceries]\n---\nBuy tomatoes. #home\n"),
        ];
        let texts: HashMap<String, String> = notes.iter().map(|(p, t)| (p.to_string(), t.to_string())).collect();
        let mut files: Vec<String> = texts.keys().cloned().collect();
        files.sort();
        (files, texts)
    }

    #[test]
    fn links_backlinks_outgoing_unlinked() {
        let (files, texts) = space();
        let l = links_of("people/Ann Smith.md", &files, &texts, true);
        let from: Vec<(&str, usize, usize)> = l.linked_from.iter().map(|f| (f.path.as_str(), f.links, f.lines.first().map_or(0, |x| x.line))).collect();
        assert_eq!(from, [("Budget.md", 2, 2), ("Log.md", 1, 2)]);
        let out: Vec<String> = l.outgoing.iter().map(|o| format!("{}{}{}{}", o.path.clone().unwrap_or_default(), o.name.clone().unwrap_or_default(), if o.missing { "?" } else { "" }, if o.embed { "!" } else { "" })).collect();
        assert_eq!(out, ["Plan.md", "Budget.md!", "Missing note?"]);
        let unlinked = l.unlinked.unwrap();
        assert_eq!(unlinked.len(), 1);
        assert_eq!(unlinked[0].path, "Plan.md");
        assert!(mentions("ann will help", "ann") && !mentions("[[ann]] here", "ann") && !mentions("annie", "ann") && !mentions("#ann", "ann") && !mentions("[ann](x.md)", "ann"));
    }

    #[test]
    fn finder_tags_and_operators() {
        let (files, texts) = space();
        let f = find(&files, &texts, "garden", None);
        assert_eq!(f.names[0].path, "projects/Garden plan.md");
        let f = find(&files, &texts, "groc", None);
        assert_eq!((f.names.len(), f.names[0].kind, f.names[0].alias.as_deref(), f.names[0].path.as_str()), (1, "alias", Some("Groceries"), "Shopping.md"));
        let f = find(&files, &texts, "tomatoes", None);
        assert_eq!(f.text.len(), 2);
        assert!(f.text[0].line.unwrap() > 0);
        assert_eq!(tags(&texts), [TagCount { tag: "ann".into(), count: 1 }, TagCount { tag: "home".into(), count: 2 }, TagCount { tag: "home/garden".into(), count: 1 }]);
        let mut linked = texts.clone();
        linked.insert("links.md".into(), "See [tools](#garden-tools) and [the list][r].\n\n[r]: #shopping-list\n".into());
        assert_eq!(tags(&linked).len(), 3);
        let o = parse_search_operators(r#"path:"my notes" file:x tag:#a "two words" rest"#);
        assert_eq!((o.paths[0].as_str(), o.files[0].as_str(), o.tags[0].as_str(), o.phrases[0].as_str(), o.rest.as_str()), ("my notes", "x", "a", "two words", "two words rest"));
        let o = parse_search_operators("tag:home/garden");
        assert!(o.keep("projects/Garden plan.md", &texts["projects/Garden plan.md"]) && !o.keep("Shopping.md", &texts["Shopping.md"]));
        let o = parse_search_operators("\"in spring\" path:projects");
        assert!(o.keep("projects/Garden plan.md", &texts["projects/Garden plan.md"]));
        assert_eq!(o.phrase_lines(&texts["projects/Garden plan.md"])[0].0, 5);
        assert!(fuzzy_score("projects/Garden plan.md", "gp").is_some() && fuzzy_score("a.md", "zz").is_none());
    }
}
