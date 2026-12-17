// Excalidraw drawings (0.101.0, roadmap phase 3). Two kinds of file hold one:
//
// - `Name.excalidraw`: Excalidraw's own JSON ({type: "excalidraw", version: 2, elements, appState,
//   files}), as excalidraw.com saves it. Pictures sit in `files` as data: addresses.
// - `Name.excalidraw.md`: the Obsidian Excalidraw plugin's note. Front matter with
//   `excalidraw-plugin: parsed`, any Markdown the person wrote above `# Excalidraw Data`, then the
//   drawing's words (`## Text Elements`, each `text ^id`, so search and [[links]] find them),
//   pictures as links (`## Embedded Files`, `id: [[picture.png]]`), and the JSON itself under
//   `## Drawing` in a ```json or ```compressed-json fence (LZString base64, the plugin's default).
//   A note whose front matter says `excalidraw-plugin:` is a drawing whatever its name.
//
// This file only reads and writes the text: no Excalidraw code, so the tests run in Node and the
// big editor (excalidrawHost.ts) loads only when a drawing is shown. Whatever this file does not
// understand is kept as it was: the front matter, the Markdown above the data, other sections,
// and embedded-file lines that are not [[links]] (LaTeX, web addresses).
import LZString from 'lz-string';

export interface DrawingScene {
  elements: Record<string, unknown>[];
  appState: Record<string, unknown>;
  /** Pictures by file id: {mimeType, id, dataURL, created}. */
  files: Record<string, Record<string, unknown>>;
  /** Anything else at the top of the JSON (source, libraryItems...), written back as it was. */
  extra: Record<string, unknown>;
}

export interface DrawingNote {
  /** Everything above `# Excalidraw Data` (front matter and the person's Markdown), unchanged. */
  head: string;
  /** `## Embedded Files` lines: file id to its link text, such as `[[Pasted image.png]]`. */
  embedded: Map<string, string>;
  /** Sections inside the data part that this file does not write itself (`## Element Links`...). */
  otherSections: string;
  /** The drawing was compressed (```compressed-json): write it back the same way. */
  compressed: boolean;
}

export interface ParsedDrawing {
  scene: DrawingScene;
  /** Set for a .excalidraw.md note. */
  note: DrawingNote | null;
}

export class DrawingError extends Error {}

/** A path that is a drawing by its name. */
export function isDrawingPath(path: string): boolean {
  return /\.excalidraw(\.md)?$/i.test(path);
}

/** Markdown whose front matter carries `excalidraw-plugin:` (the plugin's mark), whatever the file's name. */
export function isDrawingMarkdown(text: string): boolean {
  const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(text);
  return !!front && /^excalidraw-plugin\s*:/m.test(front[1]);
}

/** Whether a file opens as a drawing: by name, or a Markdown note carrying the plugin's mark. */
export function isDrawingFile(path: string, text: string | null | undefined): boolean {
  if (/\.excalidraw$/i.test(path)) return true;
  if (!/\.(md|markdown)$/i.test(path)) return false;
  return /\.excalidraw\.md$/i.test(path) || (typeof text === 'string' && isDrawingMarkdown(text));
}

const DATA_HEADING = /^#[ \t]+Excalidraw Data[ \t]*$/m;
const DRAWING_FENCE = /^(%%\r?\n)?#{1,6}[ \t]+Drawing[ \t]*\r?\n(`{3,})(json|compressed-json)[ \t]*\r?\n([\s\S]*?)\r?\n\2[ \t]*(?:\r?\n%%)?/m;

function emptyScene(): DrawingScene {
  return { elements: [], appState: {}, files: {}, extra: {} };
}

function sceneFromJson(json: string, where: string): DrawingScene {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (error) {
    throw new DrawingError(`${where} is not a drawing Collumii can read: ${(error as Error).message}`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new DrawingError(`${where} is not a drawing (it should be a JSON object).`);
  const { elements, appState, files, ...extra } = data as Record<string, unknown>;
  if (elements !== undefined && !Array.isArray(elements)) throw new DrawingError(`${where}: "elements" should be a list.`);
  return {
    elements: ((elements as unknown[]) ?? []).filter(e => e && typeof e === 'object') as Record<string, unknown>[],
    appState: appState && typeof appState === 'object' ? (appState as Record<string, unknown>) : {},
    files: files && typeof files === 'object' ? (files as Record<string, Record<string, unknown>>) : {},
    extra,
  };
}

/** Reads a drawing file's text. An empty file is an empty drawing. */
export function parseDrawing(text: string, path: string): ParsedDrawing {
  const name = path.slice(path.lastIndexOf('/') + 1) || 'The drawing';
  if (!isDrawingFile(path, text) || /\.excalidraw$/i.test(path)) {
    if (!text.trim()) return { scene: emptyScene(), note: null };
    return { scene: sceneFromJson(text, name), note: null };
  }
  const note: DrawingNote = { head: text, embedded: new Map(), otherSections: '', compressed: false };
  const data = DATA_HEADING.exec(text);
  // Old plugin notes have no `# Excalidraw Data`: the drawing fence is all there is.
  const start = data ? data.index : text.search(/^(%%\r?\n)?#{1,6}[ \t]+Drawing[ \t]*$/m);
  if (start < 0) return { scene: emptyScene(), note };
  note.head = text.slice(0, start);
  const body = text.slice(start);
  const fence = DRAWING_FENCE.exec(body);
  let scene = emptyScene();
  if (fence) {
    note.compressed = fence[3] === 'compressed-json';
    const raw = note.compressed ? LZString.decompressFromBase64(fence[4].replace(/\s+/g, '')) : fence[4];
    if (raw === null || raw === undefined || (note.compressed && !raw)) throw new DrawingError(`${name}: the compressed drawing can't be unpacked.`);
    scene = sceneFromJson(raw, name);
  }
  // The sections between the data heading and the drawing.
  const middle = (fence ? body.slice(0, fence.index) : body).replace(DATA_HEADING, '');
  const sections = middle.split(/^(?=##[ \t])/m);
  const kept: string[] = [];
  for (const section of sections) {
    const heading = /^##[ \t]+(.+?)[ \t]*$/m.exec(section)?.[1]?.trim().toLowerCase();
    if (heading === 'text elements') continue; // written again from the drawing
    if (heading === 'embedded files') {
      for (const line of section.split(/\r?\n/).slice(1)) {
        const m = /^([A-Za-z0-9_-]{4,}):[ \t]*(.+?)[ \t]*$/.exec(line);
        if (m) note.embedded.set(m[1], m[2]);
      }
      continue;
    }
    if (!heading) continue; // blank lines, a stray %%
    kept.push(section.replace(/\s+$/, ''));
  }
  note.otherSections = kept.filter(Boolean).join('\n\n');
  return { scene, note };
}

/** The link name inside `[[name]]` or `[[name|alias]]` (an embedded file line), else null. */
export function embeddedLinkName(link: string): string | null {
  const m = /^!?\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]$/.exec(link.trim());
  return m ? m[1].trim() : null;
}

function sceneJson(scene: DrawingScene, files: DrawingScene['files']): string {
  return JSON.stringify({ type: 'excalidraw', version: 2, source: 'https://collumii.com', ...scene.extra, elements: scene.elements, appState: scene.appState, files }, null, '\t');
}

/** LZString base64 cut into lines, as the plugin writes it (lines of 256 characters). */
function compress(json: string): string {
  const packed = LZString.compressToBase64(json);
  const lines: string[] = [];
  for (let i = 0; i < packed.length; i += 256) lines.push(packed.slice(i, i + 256));
  return lines.join('\n\n');
}

function textOf(element: Record<string, unknown>): string {
  const text = typeof element.originalText === 'string' ? element.originalText : typeof element.text === 'string' ? element.text : '';
  return text.replace(/\r\n/g, '\n');
}

/**
 * The drawing as file text. `note` is what parseDrawing gave for a .excalidraw.md note (null writes
 * Excalidraw's JSON). Pictures a note already links stay links; `linked` adds new ones (file id to
 * link name, saved beside the note by the caller), and their data leaves the JSON.
 */
export function writeDrawing(scene: DrawingScene, note: DrawingNote | null, linked: Map<string, string> = new Map()): string {
  if (!note) return `${sceneJson(scene, scene.files)}\n`;
  const live = scene.elements.filter(e => !e.isDeleted);
  const used = new Set(live.map(e => e.fileId).filter((id): id is string => typeof id === 'string'));
  const embedded = new Map<string, string>();
  for (const [id, link] of note.embedded) if (used.has(id)) embedded.set(id, link);
  for (const [id, name] of linked) if (used.has(id)) embedded.set(id, `[[${name}]]`);
  // Linked pictures come back from their files: only the others stay in the JSON.
  const files: DrawingScene['files'] = {};
  for (const [id, file] of Object.entries(scene.files)) if (used.has(id) && !embedded.has(id)) files[id] = file;

  let head = note.head;
  if (!isDrawingMarkdown(head)) head = `---\n\nexcalidraw-plugin: parsed\ntags: [excalidraw]\n\n---\n${head.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n?/, '')}`;
  head = head.replace(/\s*$/, '\n\n');

  const parts: string[] = ['# Excalidraw Data', ''];
  const texts = live.filter(e => e.type === 'text' && textOf(e).trim());
  parts.push('## Text Elements');
  for (const element of texts) parts.push(`${textOf(element)} ^${String(element.id)}`, '');
  if (!texts.length) parts.push('');
  if (note.otherSections) parts.push(note.otherSections, '');
  if (embedded.size) {
    parts.push('## Embedded Files');
    for (const [id, link] of embedded) parts.push(`${id}: ${link}`);
    parts.push('');
  }
  const json = sceneJson(scene, files);
  parts.push('%%', '## Drawing', note.compressed ? '```compressed-json' : '```json', note.compressed ? compress(json) : json, '```', '%%');
  return `${head}${parts.join('\n')}\n`;
}

/** A new, empty drawing for `path` (a .excalidraw.md note gets the plugin's front matter). */
export function newDrawingText(path: string): string {
  if (/\.excalidraw$/i.test(path)) return writeDrawing({ ...emptyScene(), appState: { viewBackgroundColor: '#ffffff', gridSize: 20 } }, null);
  return writeDrawing(emptyScene(), { head: '', embedded: new Map(), otherSections: '', compressed: false });
}

/** A free name for a new drawing beside `note` ("Note drawing.excalidraw.md", "Note drawing 2..."). */
export function drawingName(note: string, taken: Set<string>): string {
  const base = (note.slice(note.lastIndexOf('/') + 1).replace(/\.(md|markdown)$/i, '') || 'Drawing').replace(/[\\/:*?"<>|#^[\]]/g, ' ').trim() || 'Drawing';
  for (let i = 1; ; i++) {
    const name = `${base} drawing${i > 1 ? ` ${i}` : ''}.excalidraw.md`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

/**
 * A short fingerprint of what a save would change (elements' ids, versions and deletions, and the
 * pictures): Excalidraw calls onChange for every pointer move, and only real changes are saved.
 */
export function sceneSignature(elements: readonly Record<string, unknown>[], files: Record<string, unknown>, background?: unknown): string {
  let s = `${String(background ?? '')}|`;
  for (const e of elements) s += `${String(e.id)}:${String(e.version)}:${e.isDeleted ? 1 : 0};`;
  return `${s}|${Object.keys(files).sort().join(',')}`;
}

/**
 * Elements an agent (or a person) wrote by hand lack Excalidraw's bookkeeping (seed, version...).
 * They are Excalidraw's "skeleton" elements: the editor completes them when it loads (labels,
 * arrows bound to shapes). True when any element needs that.
 */
export function needsCompleting(elements: readonly Record<string, unknown>[]): boolean {
  return elements.some(e => typeof e.seed !== 'number' || typeof e.versionNonce !== 'number' || 'label' in e || (typeof e.start === 'object' && e.start !== null) || (typeof e.end === 'object' && e.end !== null));
}

/** A data: address's MIME type and bytes, or null. */
export function dataUrlBytes(url: string): { mime: string; bytes: Uint8Array } | null {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(url);
  if (!m) return null;
  const raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i) & 0xff;
  return { mime: m[1], bytes };
}

const PICTURE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif', 'image/bmp': 'bmp' };

/** The file extension for a picture's MIME type ('' when it isn't a picture Collumii shows). */
export function pictureExtension(mime: string): string {
  return PICTURE_TYPES[mime.toLowerCase()] ?? '';
}

/** The MIME type for a picture file's name, by its extension. */
export function pictureMime(name: string): string {
  const ext = /\.([A-Za-z0-9]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
  return Object.entries(PICTURE_TYPES).find(([, e]) => e === ext || (ext === 'jpeg' && e === 'jpg'))?.[0] ?? '';
}
