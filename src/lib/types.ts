/** `inPrivate`: the match is in the person's Private space, searched beside the open space (0.55.0). */
export interface SearchMatch { path: string; line: number; text: string; inPrivate?: boolean }

/** `find` highlights a search term once the note is open, starting at `line` (one-based). */
/** `external`: Ctrl+click (0.67.0), the file goes to the computer's own app. */
export type OpenOptions = { newWindow: boolean; find?: string; line?: number; external?: boolean };

export const isNewWindowClick = (event: MouseEvent) => event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1;

/** In Files, Ctrl+click (Cmd+click on a Mac) opens a file in the computer's own app (0.67.0); Shift+click
 *  and the middle button still open a new window or tab. */
export const fileClickOptions = (event: MouseEvent) => (event.ctrlKey || event.metaKey) && event.button === 0
  ? { newWindow: false, external: true }
  : { newWindow: event.shiftKey || event.button === 1 };


const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** A folder's AGENTS.md or .metatrash.json: in a Metatrash space every folder keeps them. */
export const isSpaceFolderFile = (path: string) => {
  const name = fileName(path);
  return name === '.metatrash.json' || name.toLowerCase() === 'agents.md';
};

/**
 * Whether a typed name says its own type (0.44.1): it ends in an extension (letters and digits,
 * not digits only, so "Plan v1.2" has none) or starts with a dot (.gitignore).
 */
export const hasOwnExtension = (name: string) => name.startsWith('.') || /\.(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{1,16}$/.test(name);

/**
 * A file's name in Files and Search: a Markdown note without its .md, unless what is left still
 * says a type of its own (jobs.csv.md stays jobs.csv.md, 0.44.2), so the real name can be seen.
 */
export const displayName = (name: string) => {
  const stem = name.replace(/\.(md|markdown|mdown|mkd)$/i, '');
  return stem !== name && !hasOwnExtension(stem) ? stem : name;
};

/** The name a new file or a rename gets: as typed when it says its type, else `fallback` (.md) added. */
export const withOwnExtension = (name: string, fallback = '.md') => (hasOwnExtension(name) ? name : name + fallback);

/**
 * Text and data files listed like notes (0.58.0): CSV and TSV (a dashboard's source, 0.44.1), JSON,
 * YAML, TOML, XML, INI, logs and plain text. They open here as text (CSV and TSV as a grid).
 * Keep in step with LISTED_DATA in src-tauri/src/workspace.rs.
 */
export const LISTED_DATA_EXTENSIONS = ['csv', 'tsv', 'txt', 'json', 'jsonc', 'jsonl', 'ndjson', 'yaml', 'yml', 'toml', 'xml', 'ini', 'log'];
const LISTED_NAME = new RegExp(`\\.(md|markdown|mdown|mkd|${LISTED_DATA_EXTENSIONS.join('|')})$`, 'i');

/**
 * Listed only with View > Show Hidden Files (and dimmed when shown): not Markdown or one of the
 * text and data files above, a folder's AGENTS.md, or a dot name (.metatrash.json).
 */
export const isHiddenFile = (path: string) => {
  const name = fileName(path);
  return !LISTED_NAME.test(name) || name.toLowerCase() === 'agents.md' || name.startsWith('.');
};

/** A CSV or TSV file, which shows as a grid in Preview (0.58.0). */
export const isGridName = (path: string) => /\.(csv|tsv)$/i.test(fileName(path));

/** Markdown, which the editor shows as a page (the home page and New File's starting title). */
export const isMarkdownName = (path: string) => /\.(md|markdown|mdown|mkd)$/i.test(fileName(path));

/**
 * A space's home page among its top-level files (Metatrash 0.99.0): the top folder's `home`
 * setting when that file is there, else dashboard.md, else README.md; null when none is.
 */
export function homeNote(files: string[], home = ''): string | null {
  const top = files.filter(f => !f.includes('/'));
  const find = (name: string) => (name ? top.find(f => f.toLowerCase() === name.toLowerCase()) ?? null : null);
  return find(home.trim()) ?? find('dashboard.md') ?? find('readme.md');
}

/** The note a folder opens on: its home page (see homeNote), else its first top-level note. */
export function firstNote(files: string[], home = ''): string | null {
  const top = files.filter(f => !f.includes('/') && !isHiddenFile(f) && isMarkdownName(f));
  return homeNote(files, home) ?? top[0] ?? null;
}
