/**
 * Today's note (0.87.0, Obsidian release C): one dated note a day, Daily/2026-12-10.md, never moved
 * or archived. Opening Today makes it when it isn't there: from the daily folder's default
 * template (as New File uses), or a heading, a To do list and a Notes heading; the unfinished
 * to-dos of the newest earlier daily note are copied in where the text says {{@todos}}, or under
 * "Carried over" at the end. The earlier note is left as it is.
 *
 * On the website Metatrash makes it (POST .../today, Metatrash 0.130.0); the desktop app makes it
 * here, the same way. This file mirrors Metatrash's daily.go: keep the two in step
 * (tests/fixtures/daily.json runs in both). No imports beyond templates.ts.
 */
import { fillTemplate, type TemplateValues } from './templates';

/** The daily notes folder when the person hasn't chosen one. */
export const DEFAULT_DAILY_FOLDER = 'Daily/';

const DAILY_NAME = /^(\d{4}-\d{2}-\d{2})\.md$/;
const TODO_LINE = /^([ \t]*)([-*+]|\d+[.)]) \[([ xX])\][ \t]+(.*)$/;
const TODOS_PLACEHOLDER = /^[ \t]*\{\{\s*@todos\s*\}\}[ \t]*(\r?)$/gm;
const DEFAULT_TEXT = '# {{@today:dddd D MMMM YYYY}}\n\n## To do\n\n{{@todos}}\n\n## Notes\n\n';

/** The open to-do lines of a note, outside fenced code; children keep their place under a carried parent. */
export function unfinishedTodos(text: string): string[] {
  const out: string[] = [];
  let fence = '';
  const stack: { indent: number; shift: number }[] = [];
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = line.replace(/^[ \t]+/, '');
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      const marker = trimmed.slice(0, 3);
      if (!fence) fence = marker;
      else if (fence === marker) fence = '';
      continue;
    }
    if (fence) continue;
    const m = TODO_LINE.exec(line);
    if (!m) continue;
    const indent = m[1].replace(/\t/g, '    ').length;
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    if (m[3] !== ' ' || m[4].trim() === '') continue;
    const shift = stack.length ? stack[stack.length - 1].shift : indent;
    stack.push({ indent, shift });
    out.push(' '.repeat(indent - shift) + m[2] + ' [ ] ' + m[4].replace(/[ \t]+$/, ''));
  }
  return out;
}

const collapse = (text: string) => {
  while (text.includes('\n\n\n')) text = text.replace(/\n\n\n/g, '\n\n');
  while (text.includes('\r\n\r\n\r\n')) text = text.replace(/\r\n\r\n\r\n/g, '\r\n\r\n');
  return text;
};

/**
 * A new daily note's text: `base` (the filled-in template) when `own`, otherwise the built-in
 * text, with `todos` carried in. Returns the text and how many were carried.
 */
export function dailyText(base: string, values: TemplateValues, own: boolean, todos: string[]): { text: string; carried: number } {
  if (!own) base = fillTemplate(DEFAULT_TEXT, values);
  const have = new Set<string>();
  for (const line of base.replace(/\r\n/g, '\n').split('\n')) {
    const m = TODO_LINE.exec(line);
    if (m) have.add(m[4].trim());
  }
  const kept = todos.filter(todo => !have.has((TODO_LINE.exec(todo)?.[4] ?? '').trim()));
  const nl = base.includes('\r\n') ? '\r\n' : '\n';
  let block = kept.join(nl);
  TODOS_PLACEHOLDER.lastIndex = 0;
  if (TODOS_PLACEHOLDER.test(base)) {
    if (block === '' && !own) block = '- [ ] ';
    let replaced = false;
    base = base.replace(TODOS_PLACEHOLDER, (_m, cr: string) => {
      if (replaced) return cr;
      replaced = true;
      return block + cr;
    });
    if (block === '') base = collapse(base);
    return { text: base, carried: kept.length };
  }
  if (!kept.length) return { text: base, carried: 0 };
  base = base.replace(/[ \t\r\n]+$/, '');
  if (base) base += nl + nl;
  return { text: `${base}## Carried over${nl}${nl}${block}${nl}`, carried: kept.length };
}

/** The newest daily note directly in `folder` ("" or ending in /) dated before `today`, or "". */
export function previousDailyNote(files: string[], folder: string, today: string): string {
  let best = '';
  for (const file of files) {
    if (!file.startsWith(folder)) continue;
    const rest = file.slice(folder.length);
    if (rest.includes('/')) continue;
    const m = DAILY_NAME.exec(rest);
    if (m && m[1] < today && rest > best) best = rest;
  }
  return best ? folder + best : '';
}

/** A daily notes folder as the person typed it, made a folder path ("" or ending in /), or null when it can't be one. */
export function dailyFolder(text: string): string | null {
  const t = text.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (t === '') return '';
  const parts = t.replace(/\/+$/, '').split('/');
  if (parts.some(part => part === '' || part === '.' || part === '..' || part.startsWith('.') || /[:*?"<>|]/.test(part))) return null;
  return parts.join('/') + '/';
}
