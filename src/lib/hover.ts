// What a page preview shows (0.86.0): the first lines of a note as plain text, front matter left
// out, from a heading when the link names one. Markup is dropped, never drawn: the card shows text.

export interface PreviewLine { kind: 'heading' | 'item' | 'text' | 'gap'; text: string; level?: number }

const MAX_LINES = 14;

/** Markdown inline markup taken off: links keep their text, wiki links their alias or name. */
export function plainInline(text: string): string {
  return text
    .replace(/!?\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2')
    .replace(/!?\[\[([^\]]*)\]\]/g, (_, inner: string) => inner.replace(/#\^?/g, ' › '))
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/%%.*?%%/g, '')
    .replace(/(\*\*|__|==|~~)(.+?)\1/g, '$2')
    .replace(/(^|[^*_\w])[*_]([^*_]+)[*_]/g, '$1$2')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\s\^[A-Za-z0-9-]+$/, '')
    .trim();
}

/** The lines to show for `text`, from `anchor` (#heading or #^block) when it is found. */
export function previewLines(text: string, anchor = ''): PreviewLine[] {
  let lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines[0] === '---') {
    const end = lines.findIndex((line, i) => i > 0 && (line === '---' || line === '...'));
    if (end > 0) lines = lines.slice(end + 1);
  }
  if (anchor.startsWith('#^')) {
    const id = anchor.slice(2);
    const at = lines.findIndex(line => line.trimEnd().endsWith(` ^${id}`));
    if (at >= 0) lines = lines.slice(at);
  } else if (anchor.startsWith('#') && anchor.length > 1) {
    const wanted = anchor.slice(1).split('#').at(-1)!.trim().toLowerCase();
    const at = lines.findIndex(line => /^#{1,6}\s/.test(line) && plainInline(line.replace(/^#{1,6}\s+/, '')).toLowerCase() === wanted);
    if (at >= 0) lines = lines.slice(at);
  }
  const out: PreviewLine[] = [];
  let fence = false;
  for (const raw of lines) {
    if (out.length >= MAX_LINES) break;
    if (/^\s*(```|~~~)/.test(raw)) { fence = !fence; continue; }
    if (fence) { if (raw.trim()) out.push({ kind: 'text', text: raw }); continue; }
    const line = raw.trimEnd();
    if (!line.trim()) { if (out.length && out.at(-1)!.kind !== 'gap') out.push({ kind: 'gap', text: '' }); continue; }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) { out.push({ kind: 'heading', level: heading[1].length, text: plainInline(heading[2]) }); continue; }
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(line);
    if (item) { out.push({ kind: 'item', text: plainInline(item[1]) }); continue; }
    const text = plainInline(line.replace(/^>\s?(\[![^\]]*\][+-]?\s*)?/, ''));
    if (text) out.push({ kind: 'text', text });
  }
  while (out.length && out.at(-1)!.kind === 'gap') out.pop();
  return out;
}
