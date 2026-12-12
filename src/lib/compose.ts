// Note composer (0.94.0, Obsidian release G): Extract Selection to a New Note (the selection moves
// to a new note and a [[link]] takes its place) and Merge Into… (this note's text goes to the end
// of another, links to it follow, and it is deleted).

/** The new note made from a selection: the text as it was, ending with one newline. */
export function extractedText(selected: string): string {
  return selected.replace(/^\s*\n/, '').replace(/\s+$/, '') + '\n';
}

/** A sensible name from a selection: its first line, without Markdown marks, at most 60 characters. */
export function suggestedNoteName(selected: string): string {
  const first = selected.split(/\r?\n/).map(l => l.trim()).find(Boolean) ?? '';
  const plain = first.replace(/^#+\s*/, '').replace(/^[-*+]\s+(\[[ xX]\]\s+)?/, '').replace(/^\d+[.)]\s+/, '').replace(/^>\s*/, '')
    .replace(/[*_`~=[\]]/g, '').replace(/[\\/:*?"<>|#^]/g, ' ').replace(/\s+/g, ' ').trim();
  // A sentence's full stop or colon doesn't belong in a file name.
  if (plain.length <= 60) return plain.replace(/[.,;!]+$/, '').trim();
  const cut = plain.slice(0, 60);
  const space = cut.lastIndexOf(' ');
  return (space > 30 ? cut.slice(0, space) : cut).trim();
}

/** The text after the front matter (for a merge: the merged note's own properties stay behind). */
export function bodyOf(text: string): string {
  const m = /^---\r?\n[\s\S]*?\r?\n(---|\.\.\.)[ \t]*(\r?\n|$)/.exec(text);
  return m ? text.slice(m[0].length) : text;
}

/** `target` with `source`'s text after it, a blank line between. */
export function mergedText(target: string, source: string): string {
  const body = bodyOf(source).replace(/^\s*\n/, '').replace(/\s+$/, '');
  const head = target.replace(/\s+$/, '');
  if (!body) return head + '\n';
  return (head ? head + '\n\n' : '') + body + '\n';
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * `text` with its links to the note `from` (a path relative to the folder, such as
 * "Jobs/Fix pump.md") pointing at `to` instead: wiki links by name or path ([[Fix pump]],
 * [[Jobs/Fix pump|alias]], ![[Fix pump#Parts]]) and Markdown links to the file ((Fix%20pump.md)).
 */
export function retargetLinks(text: string, from: string, to: string): string {
  const fromNoExt = from.replace(/\.md$/i, '');
  const fromName = fromNoExt.slice(fromNoExt.lastIndexOf('/') + 1);
  const toNoExt = to.replace(/\.md$/i, '');
  const toName = toNoExt.slice(toNoExt.lastIndexOf('/') + 1);
  const names = [...new Set([fromNoExt, fromName, `${fromNoExt}.md`, `${fromName}.md`])].map(escape).join('|');
  const wiki = new RegExp(`(!?\\[\\[)(?:\\/)?(${names})((?:[#|][^\\]]*)?\\]\\])`, 'gi');
  let out = text.replace(wiki, (_m, open: string, name: string, rest: string) => {
    // A path stays a path; a name stays a name.
    const usePath = name.includes('/');
    return `${open}${usePath ? toNoExt : toName}${rest}`;
  });
  // Markdown links: ](…from.md) with spaces as %20 or as they are, any folder before it.
  const md = new RegExp(`(\\]\\()((?:[^)\\s]*\\/)?)(${escape(fromName).replace(/ /g, '(?: |%20)')})(\\.md)((?:#[^)]*)?\\))`, 'gi');
  out = out.replace(md, (_m, open: string, dir: string, name: string, ext: string, rest: string) => {
    const encoded = name.includes('%20');
    return `${open}${dir}${encoded ? toName.replace(/ /g, '%20') : toName}${ext}${rest}`;
  });
  return out;
}
