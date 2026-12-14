// Boards and bases in notes (0.98.0, Slate 0.39.0; Dave 2026-12-14: Obsidian's own files, never a
// copy). Insert Canvas makes a companion .canvas beside the note: in the note's hidden
// .mt.assets/ folder, or, in a folder synced with an Obsidian vault, where the vault's own setting
// (.obsidian/app.json attachmentFolderPath) puts attachments, so ![[...]] works in both apps.
// No imports, so tests/boards.test.mjs can load it on its own.

/** A new board's text: an empty JSON Canvas, as Obsidian writes one. */
export const EMPTY_BOARD = '{\n\t"nodes":[],\n\t"edges":[]\n}\n';

const parentOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const clean = (p: string) => p.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').replace(/\/{2,}/g, '/');

/**
 * The vault that holds `note` (relative to the open folder): the nearest folder above it (or the
 * open folder itself, "") that has `.obsidian/` among `paths` (every path of the open folder, hidden
 * ones too), or null when none does.
 */
export function vaultOf(note: string, paths: Iterable<string>): string | null {
  const vaults = new Set<string>();
  for (const p of paths) {
    const at = p.replace(/\\/g, '/').toLowerCase().indexOf('.obsidian/');
    if (at === 0) vaults.add('');
    else if (at > 0 && p[at - 1] === '/') vaults.add(p.slice(0, at - 1));
  }
  let folder = parentOf(clean(note));
  for (;;) {
    for (const v of vaults) if (v.toLowerCase() === folder.toLowerCase()) return v;
    if (!folder) return null;
    folder = parentOf(folder);
  }
}

/**
 * Where an attachment of `note` goes (a folder relative to the open folder, "" for the top), from
 * Obsidian's attachmentFolderPath in `appJson` (the vault's .obsidian/app.json text): "/" or unset is
 * the vault's top, "./" beside the note, "./sub" a folder under the note's folder, anything else a
 * folder from the vault's top. `vault` is where the vault starts ("" for the open folder).
 */
export function obsidianAttachmentFolder(appJson: string | null, note: string, vault: string): string {
  let setting = '/';
  try {
    const parsed = appJson ? JSON.parse(appJson) : null;
    if (parsed && typeof parsed.attachmentFolderPath === 'string' && parsed.attachmentFolderPath.trim()) setting = parsed.attachmentFolderPath.trim();
  } catch {
    // A broken app.json: the vault's top, Obsidian's own default.
  }
  const noteFolder = parentOf(clean(note));
  const join = (a: string, b: string) => clean([a, b].filter(Boolean).join('/'));
  if (setting === '/' ) return clean(vault);
  if (setting === './' || setting === '.') return noteFolder;
  if (setting.startsWith('./')) return join(noteFolder, setting.slice(2));
  // Never above the vault: ".." parts are dropped.
  return join(vault, setting.split('/').filter(part => part && part !== '..' && part !== '.').join('/'));
}

/** "Plan board 1.canvas", "Plan board 2.canvas", ...: the first name not in `taken` (lower case names). */
export function boardName(note: string, taken: Set<string>): string {
  const base = clean(note).split('/').pop()!.replace(/\.[^.]+$/, '') || 'Note';
  for (let n = 1; ; n++) {
    const name = `${base} board ${n}.canvas`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}
