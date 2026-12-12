// Lenses (0.89.0, Obsidian parity release F; Slate 0.36.0 editable grids, Metatrash 0.132.0).
// "New Lens on This Folder" writes a note beside the folder whose grid card lists the folder's
// notes with their properties as columns; clicking a cell changes that note's front matter.
// No imports, so tests/lens.test.mjs can load it on its own.

/** The properties answer the lens needs (Metatrash GET .../properties). */
export interface LensInfo {
  declared: { name: string }[];
  used: { name: string; count: number }[];
}

/** Columns besides the note's name: declared first, then the most used; at most this many. */
const MAX_COLUMNS = 6;
/** Names that are not worth a column: template-only keys and Slate/Metatrash settings. */
const SKIP = new Set(['name', 'file', 'folder', 'line', 'properties', 'newname', 'form', 'submitto']);

/** A card value can't hold a line break; a column list can't hold a comma. */
const columnName = (name: string) => !/[,\r\n]/.test(name) && name.trim() === name && name !== '';

/**
 * Where the lens on `folder` (relative to the space, "" for the top, no trailing /) goes, and the
 * source its card names: beside the folder, so the lens isn't one of its own rows. A lens on the
 * top of the space sits in it and is called "Lens.md".
 */
export function lensPlace(folder: string): { path: string; source: string; title: string } {
  const trimmed = folder.replace(/\/+$/, '');
  if (!trimmed) return { path: 'Lens.md', source: './', title: 'Lens' };
  const slash = trimmed.lastIndexOf('/');
  const name = trimmed.slice(slash + 1);
  const parent = slash < 0 ? '' : trimmed.slice(0, slash + 1);
  return { path: `${parent}${name} lens.md`, source: `${name}/`, title: `${name} lens` };
}

/** The columns for a lens: name, then declared properties, then the most used, without repeats. */
export function lensColumns(info: LensInfo | null): string[] {
  const out = ['name'];
  const seen = new Set(out);
  const add = (n: string) => {
    const key = n.toLowerCase();
    if (out.length > MAX_COLUMNS || seen.has(key) || SKIP.has(key) || !columnName(n)) return;
    seen.add(key);
    out.push(n);
  };
  for (const p of info?.declared ?? []) add(p.name);
  for (const p of [...(info?.used ?? [])].sort((a, b) => b.count - a.count)) add(p.name);
  return out;
}

/** The lens note's text. */
export function lensText(folder: string, info: LensInfo | null, name?: string): string {
  const place = lensPlace(folder);
  // A name chosen in the name box (0.93.0) titles the note and its card.
  if (name?.trim()) place.title = name.trim();
  const where = folder.replace(/\/+$/, '') || 'the top of this space';
  const columns = lensColumns(info);
  return [
    `# ${place.title}`,
    '',
    `Every note in ${where}, with its properties. Click a cell to change it; the note is changed straight away.`,
    'Change the columns in the card below (in Edit, click the card’s ✎).',
    '',
    '```card',
    `title: ${place.title.replace(/ lens$/, '') || 'Notes'}`,
    'size: full',
    'show: grid',
    `source: ${place.source}`,
    `columns: ${columns.join(', ')}`,
    'search: name',
    'edit: yes',
    '```',
    '',
  ].join('\n');
}

type PropertyValue = string | number | boolean | string[] | null;

/**
 * Lens edits: sets and removes front matter keys of the note `full` with Slate's own rewrite
 * (SlateMarkdownEditor.properties.set), writing it back only when it hasn't changed since it was
 * read (the website sends the state it read; the desktop app reads it again just before writing).
 * False when nothing changed.
 */
export async function changeNoteProperties(
  full: string,
  set: Record<string, PropertyValue>,
  remove: string[],
  io: { read(path: string): Promise<{ text: string; hasBom: boolean }>; write(path: string, text: string, hasBom: boolean): Promise<void>; recheck: boolean },
  helpers: { set(text: string, set?: Record<string, PropertyValue>, remove?: string[]): string },
): Promise<boolean> {
  // Only the keys asked for change, so when the note changed meanwhile (someone else saved it,
  // 0.93.0) the change is made again on the newer text once, instead of refused.
  for (let attempt = 0; ; attempt++) {
    const doc = await io.read(full);
    const text = helpers.set(doc.text, set, remove);
    if (text === doc.text) return false;
    try {
      if (io.recheck && (await io.read(full)).text !== doc.text) {
        const changed = new Error('That note changed while it was being saved. Try again.');
        changed.name = 'SaveConflict';
        throw changed;
      }
      await io.write(full, text, doc.hasBom);
      return true;
    } catch (error) {
      if (attempt === 0 && error instanceof Error && error.name === 'SaveConflict') continue;
      throw error;
    }
  }
}

/** Each note's last property change, so the next one waits for it (keyed by lower-case path). */
const pendingChanges = new Map<string, Promise<unknown>>();

/** Runs `job` after any earlier job for the same note has finished, whether or not it worked. */
export function oneAtATime<T>(full: string, job: () => Promise<T>): Promise<T> {
  const key = full.replace(/\\/g, '/').toLowerCase();
  const before = pendingChanges.get(key) ?? Promise.resolve();
  const run = before.catch(() => undefined).then(job);
  const settled = run.catch(() => undefined);
  pendingChanges.set(key, settled);
  settled.then(() => { if (pendingChanges.get(key) === settled) pendingChanges.delete(key); });
  return run;
}
