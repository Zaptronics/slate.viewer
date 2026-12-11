// Converted pages (0.91.0, Obsidian release E; Metatrash 0.134.0 converted_pages.go). A page made
// from an upload (a PDF, Word file, picture…) starts with front matter that says where it came from:
//
//   ---
//   original: .mt.assets/report.pdf
//   converter: collumii-compactor 1
//   converted: 2026-12-11
//   hash: sha256:…
//   ---
//
// `original` is relative to the page; `hash` is of the text after the front matter as it was
// written, so Convert Again can tell whether someone has edited the page since. Pages converted
// before start with a line `> [Open original PDF](assets/report.pdf)` instead; they are still read.
// The shared fixture is Metatrash internal/service/testdata/converted-pages.json.

export interface ConvertedPage {
  /** The original's path in the space. */
  original: string;
  /** The recorded hash; '' for a page converted before 0.134.0 (it can't tell edits). */
  hash: string;
  /** The text after the front matter (or the old link line). */
  body: string;
}

/** YAML text for a value, quoted (as JSON) when YAML would read it as something else. */
export function yamlScalar(s: string): string {
  let plain = s !== '' && !/[:#{}[\],&*!|>'"%@`\n\r\t]/.test(s) && s.trim() === s && !/^[-?]/.test(s);
  if (['true', 'false', 'yes', 'no', 'null', '~', 'on', 'off'].includes(s.toLowerCase())) plain = false;
  return plain ? s : JSON.stringify(s);
}

/** sha256:<hex> of text's UTF-8 bytes. */
export async function convertedHash(body: string): Promise<string> {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  return 'sha256:' + Array.from(new Uint8Array(sum), b => b.toString(16).padStart(2, '0')).join('');
}

/** A converted page's front matter; `date` is YYYY-MM-DD (UTC). */
export async function convertedFrontMatter(original: string, converter: string, date: string, body: string): Promise<string> {
  return `---\noriginal: ${yamlScalar(original)}\nconverter: ${yamlScalar(converter)}\nconverted: ${date}\nhash: ${await convertedHash(body)}\n---\n`;
}

/** Today in UTC, as a converted page records it. */
export const convertedToday = (now = new Date()) => now.toISOString().slice(0, 10);

/** The front matter block (both --- lines and the line end after the closing one) and the rest. */
function frontMatterBlock(text: string): { front: string; rest: string } | null {
  const t = text.replace(/^﻿/, '');
  if (!t.startsWith('---\n') && !t.startsWith('---\r\n')) return null;
  let i = t.indexOf('\n') + 1;
  while (i < t.length) {
    const j = t.indexOf('\n', i);
    const next = j < 0 ? t.length : j + 1;
    const line = (j < 0 ? t.slice(i) : t.slice(i, j)).replace(/\r$/, '');
    if (line === '---' || line === '...') return { front: t.slice(0, next), rest: t.slice(next) };
    i = next;
  }
  return null;
}

/** A top-level key's value in a front matter block, unquoted. */
function frontMatterValue(front: string, key: string): string | undefined {
  for (const raw of front.split('\n')) {
    const line = raw.replace(/\r$/, '');
    const colon = line.indexOf(':');
    if (colon < 0 || line.slice(0, colon) !== key) continue;
    const value = line.slice(colon + 1).trim();
    if (value.startsWith('"')) {
      try { return JSON.parse(value) as string; } catch { /* as written */ }
    }
    if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
    return value;
  }
  return undefined;
}

/** `link` (relative to `folder`, '' for the top) as a space path, as Metatrash's resolveLink reads
 *  it; null when it leaves the space. */
export function resolveFrom(folder: string, link: string): string | null {
  const parts: string[] = [];
  for (const seg of `${folder}/${link}`.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.length ? parts.join('/') : null;
}

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/** What a page at `pagePath` (a space path) says of where it came from; null when it isn't converted. */
export function readConvertedPage(pagePath: string, text: string): ConvertedPage | null {
  const block = frontMatterBlock(text);
  if (block) {
    const original = frontMatterValue(block.front, 'original');
    if (!original) return null;
    const target = resolveFrom(folderOf(pagePath), original);
    if (!target) return null;
    return { original: target, hash: frontMatterValue(block.front, 'hash') ?? '', body: block.rest };
  }
  const t = text.replace(/^﻿/, '');
  if (!t.startsWith('> [Open original ')) return null;
  const end = t.indexOf('\n');
  const line = (end < 0 ? t : t.slice(0, end)).replace(/\r$/, '');
  const open = line.lastIndexOf('](');
  if (open < 0 || !line.endsWith(')')) return null;
  let link = line.slice(open + 2, -1);
  try { link = decodeURIComponent(link); } catch { /* as written */ }
  const target = resolveFrom(folderOf(pagePath), link);
  if (!target) return null;
  return { original: target, hash: '', body: (end < 0 ? '' : t.slice(end + 1)).replace(/^[\r\n]+/, '') };
}

/** Whether the page was changed after it was converted (true when it can't tell). */
export async function pageEdited(page: ConvertedPage): Promise<boolean> {
  return !page.hash || (await convertedHash(page.body)) !== page.hash;
}

/** Folder names an original is kept in beside its page. */
const ORIGINALS_FOLDERS = ['.mt.assets', 'assets'];

/**
 * The page converted from `original` (a space path), if `has` says it is there: an original kept in
 * `<folder>/.mt.assets/` (or `assets/`) has its page `<folder>/<name>.md`.
 */
export function pageForOriginal(original: string, has: (path: string) => boolean): string | null {
  const folder = folderOf(original);
  const base = folder.includes('/') ? folder.slice(folder.lastIndexOf('/') + 1) : folder;
  if (!ORIGINALS_FOLDERS.includes(base)) return null;
  const docFolder = folderOf(folder);
  const name = original.slice(original.lastIndexOf('/') + 1).replace(/\.[^./]+$/, '');
  const page = (docFolder ? `${docFolder}/` : '') + name + '.md';
  return has(page) ? page : null;
}

/** `#page=N` (or `page=N`) in a link: the PDF page to open at, else 0. */
export function pdfPageOf(anchor: string): number {
  const m = /(?:^|[#&])page=(\d{1,5})(?:$|&)/.exec(anchor);
  return m ? Number(m[1]) : 0;
}

/** A relative link from `fromFolder` ('' for the top) to the space path `to`. */
export function relativeLink(fromFolder: string, to: string): string {
  const a = fromFolder.split('/').filter(Boolean), b = to.split('/');
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  return [...a.slice(i).map(() => '..'), ...b.slice(i)].join('/');
}

/** Markdown linking to page `n` of the PDF at space path `pdf`, from a note in `fromFolder`. */
export function pdfPageLink(fromFolder: string, pdf: string, n: number): string {
  const name = pdf.slice(pdf.lastIndexOf('/') + 1).replace(/\.pdf$/i, '');
  const link = relativeLink(fromFolder, pdf).split('/').map(seg => encodeURIComponent(seg)).join('/');
  return `[${name.replace(/[[\]]/g, '\\$&')}, page ${n}](${link}#page=${n})`;
}
