// Resolving [[wiki links]] to Markdown files in the open folder.

import { basename, dirname, joinPath } from './paths';
import { legacySpaceSlug } from './slug';

const strip = (name: string) => name.replace(/\.(md|markdown|mdown|mkd)$/i, '');
const norm = (path: string) => path.replace(/\\/g, '/').toLowerCase();

/**
 * Finds the file a wiki link points at. `target` may be a bare note name (`Ideas`),
 * a relative path (`projects/Ideas`) and may carry a `#heading`, which is ignored.
 * Among several notes with the same name, the one nearest the current document wins.
 * The rules are Metatrash's (note_facts.go) and the desktop app's (links.rs): tests/fixtures/wikilinks.json.
 */
export function resolveWikiLink(target: string, files: string[], root: string, currentPath: string | null, aliases?: Record<string, string[]>): string | null {
  const wanted = norm(strip(target.split('#')[0].trim()));
  if (!wanted) return null;
  // Keep resolving older slugged notes: [[My Note]] also finds my-note.md.
  const slug = legacySpaceSlug(basename(wanted));
  const spelling = strip(target.split('#')[0].trim()).replace(/\\/g, '/');
  const exact = files.filter(rel => strip(rel) === spelling || strip(rel).endsWith(`/${spelling}`));
  const candidates = exact.length ? exact : files.filter(rel => {
    const bare = norm(strip(rel));
    return bare === wanted || bare.endsWith(`/${wanted}`) || (!wanted.includes('/') && basename(bare) === slug);
  });
  // An alias (front matter aliases:, 0.86.0) counts only when no file has the name, as in Obsidian.
  // `aliases`: lower-case alias -> the files (relative) that have it.
  if (candidates.length === 0 && aliases) candidates.push(...(aliases[wanted] ?? []));
  if (candidates.length === 0) return null;

  const currentDir = currentPath ? norm(dirname(currentPath)) : norm(root);
  const distance = (rel: string) => {
    const dir = norm(dirname(joinPath(root, rel)));
    if (dir === currentDir) return 0;
    if (dir.startsWith(`${currentDir}/`)) return 1 + dir.slice(currentDir.length).split('/').length;
    return 100 + rel.split('/').length;
  };
  candidates.sort((a, b) => distance(a) - distance(b) || a.length - b.length);
  return joinPath(root, candidates[0]);
}

/** File name to create for a missing note: the last path segment, as a .md file. */
export function noteFileName(target: string): string {
  return basename(strip(target.split('#')[0].trim()));
}

/**
 * What to write between [[ and ]] for `relative` (0.86.0, [[ suggestions): its bare name when that
 * finds it from the current note, else its path; Markdown notes without their extension.
 */
export function wikiNameFor(relative: string, files: string[], root: string, currentPath: string | null): string {
  const full = /\.(md|markdown|mdown|mkd)$/i.test(relative) ? strip(relative) : relative;
  const short = basename(full);
  return resolveWikiLink(short, files, root, currentPath) === joinPath(root, relative) ? short : full;
}
