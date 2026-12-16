// Export as Word, PDF or HTML (0.99.0, Obsidian release I): a note's Obsidian Markdown made into
// plain Markdown that Pandoc reads, before the website's server (Metatrash 0.143.0,
// POST .../export-note) or the desktop app (src-tauri/src/export.rs) runs Pandoc on it.
//
// Pandoc knows ==highlights==, footnotes, tables, task lists and $maths$ itself. What only
// Obsidian (and Slate) know is turned into what reads the same on paper:
//   - front matter is left out (properties are not part of the page);
//   - %%comments%% are left out;
//   - [[Note]], [[Note|words]] and [[Note#Heading]] become their words;
//   - ![[picture.png]] and ![[picture.png|300]] become a picture (found like a wiki link, given
//     relative to the note), other ![[embeds]] their name in italics;
//   - > [!note] Title callouts become a quote opening with the title in bold;
//   - block ids (^abc at a line's end) are left out.
// Code blocks are left exactly as they are, wiki links and all.

export type ExportFormat = 'docx' | 'pdf' | 'html';

export const EXPORT_FORMATS: { format: ExportFormat; label: string; ext: string; filter: string }[] = [
  { format: 'docx', label: 'Word', ext: 'docx', filter: 'Word document' },
  { format: 'pdf', label: 'PDF', ext: 'pdf', filter: 'PDF document' },
  { format: 'html', label: 'HTML', ext: 'html', filter: 'Web page' },
];

const PICTURE = /\.(png|jpe?g|gif|svg|webp)$/i;

export interface ExportOptions {
  /** The path, relative to the note's folder, of the file a wiki embed names; null when none. */
  resolve?: (name: string) => string | null;
}

/** Encodes a relative path for a Markdown link: each part, slashes kept. */
function linkPath(path: string): string {
  return path.split('/').map(part => encodeURIComponent(part)).join('/');
}

function words(inner: string): string {
  const [target, alias] = splitPipe(inner);
  if (alias !== null) return alias.trim();
  const [name, ...rest] = target.split('#');
  const heading = rest.join(' › ').replace(/^\^/, '');
  const base = name.replace(/\.md$/i, '').split('/').pop() ?? name;
  return heading ? (base ? `${base} › ${heading}` : heading) : base;
}

function splitPipe(inner: string): [string, string | null] {
  const i = inner.indexOf('|');
  return i < 0 ? [inner, null] : [inner.slice(0, i), inner.slice(i + 1)];
}

function escapeText(text: string): string {
  return text.replace(/([\\`*_[\]<>#])/g, '\\$1');
}

/** One line of text outside code: wiki links, embeds, comments and block ids made plain. */
function plainLine(line: string, options: ExportOptions): string {
  return line
    .replace(/!\[\[([^\]]+)\]\]/g, (_, inner: string) => {
      const [target, size] = splitPipe(inner);
      const name = target.split('#')[0].trim();
      if (PICTURE.test(name)) {
        const found = options.resolve?.(name) ?? name;
        const width = size && /^\d+(x\d+)?$/.test(size.trim()) ? `{width=${size.trim().split('x')[0]}px}` : '';
        return `![${escapeText(name.split('/').pop() ?? name)}](${linkPath(found)})${width}`;
      }
      return `*${escapeText(words(inner))}*`;
    })
    .replace(/\[\[([^\]]+)\]\]/g, (_, inner: string) => escapeText(words(inner)))
    .replace(/\s\^[A-Za-z0-9-]+$/, '');
}

/** The note's text as Markdown for Pandoc. */
export function toPandocMarkdown(text: string, options: ExportOptions = {}): string {
  let lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  if (lines[0] === '---') {
    const end = lines.findIndex((line, i) => i > 0 && (line === '---' || line === '...'));
    if (end > 0) lines = lines.slice(end + 1);
  }
  const out: string[] = [];
  let fence: string | null = null;
  let comment = false;
  for (const raw of lines) {
    if (fence !== null) {
      out.push(raw);
      if (raw.trim().startsWith(fence) && raw.trim().replace(/[`~]/g, '') === '') fence = null;
      continue;
    }
    const opening = /^\s*(`{3,}|~{3,})/.exec(raw);
    if (opening && !comment) {
      fence = opening[1];
      out.push(raw);
      continue;
    }
    // %%comments%%, on one line or across several.
    let line = '';
    let rest = raw;
    while (rest) {
      const at = rest.indexOf('%%');
      if (comment) {
        if (at < 0) { rest = ''; break; }
        comment = false;
        rest = rest.slice(at + 2);
      } else {
        if (at < 0) { line += rest; break; }
        line += rest.slice(0, at);
        comment = true;
        rest = rest.slice(at + 2);
      }
    }
    if (comment && !line.trim()) continue;
    // > [!type]+ Title: the quote opens with its title in bold.
    line = line.replace(/^(\s*(?:>\s*)+)\[!([^\]]+)\][+-]?\s*(.*)$/, (_, quote: string, type: string, title: string) => {
      const label = title.trim() || type.trim().charAt(0).toUpperCase() + type.trim().slice(1).toLowerCase();
      return `${quote}**${escapeText(label)}**\n${quote.trimEnd()}`;
    });
    out.push(plainLine(line, options));
  }
  return out.join('\n');
}

/** The name an export is saved under: the note's name with the format's extension. */
export function exportName(noteName: string, format: ExportFormat): string {
  const base = noteName.replace(/\.(md|markdown|mdown|mkd)$/i, '') || 'Note';
  return `${base}.${EXPORT_FORMATS.find(f => f.format === format)?.ext ?? format}`;
}
