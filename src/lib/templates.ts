/**
 * Markdown templates (Metatrash 0.103.0). A folder's .metatrash.json may list `templates`, the
 * Markdown files new files there can start from, and a `defaultTemplate` a plain New File starts
 * from. A leading / is the space root; any other path is from the folder whose settings name it.
 * Both are inherited (`inherit: true`).
 *
 * New files from a template start with its text, with {{@today}}, {{@now}}, {{@name}}, {{@email}}
 * and {{@title}} filled in; its front matter's `newName` names the new file and is left out of it.
 * On the website Metatrash makes the file (POST .../from-template); the desktop app makes it here,
 * the same way, and Metatrash Sync sends it. This file mirrors Metatrash's templates.go: keep the
 * two in step. No imports, so tests/templates.test.mjs can load it on its own.
 */

/** A folder's templates and default template, as paths in the space ("" when it has none). */
export interface FolderTemplates { templates: string[]; defaultTemplate: string }

export interface TemplateValues { today: string; now: string; name: string; email: string; title: string }

// {{@today}} and the others; @today and @now may carry a date format (0.87.0, Metatrash 0.130.0):
// {{@today:dddd D MMMM}}.
const PLACEHOLDER = /\{\{\s*@(?:(today|now)(?:\s*:([^{}]*?))?|(name|email|title))\s*\}\}/g;
const TEMPLATE_ONLY_KEYS = new Set(['newName', 'properties']);

const parentOf = (folder: string) => {
  const trimmed = folder.replace(/\/$/, '');
  const slash = trimmed.lastIndexOf('/');
  return slash < 0 ? '' : trimmed.slice(0, slash + 1);
};

/** A templates entry written in `folder` ("" or ending in /) as a space path, or "" above the root. */
export function resolveTemplate(folder: string, entry: string): string {
  if (entry.startsWith('/')) return entry.slice(1);
  const out: string[] = [];
  for (const part of (folder + entry).split('/')) {
    if (part === '..') {
      if (!out.length) return '';
      out.pop();
    } else if (part !== '.' && part !== '') out.push(part);
  }
  return out.join('/');
}

function settingsObject(text: string | null | undefined): Record<string, unknown> {
  if (!text) return {};
  try {
    const value = JSON.parse(text.replace(/^﻿/, ''));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/**
 * `folder`'s templates ("" for the top of the space, otherwise ending in /), from `texts`: each
 * folder's settings text, by folder (missing folders inherit, as Metatrash makes them).
 */
export function templatesOf(texts: Map<string, string | null>, folder: string): FolderTemplates {
  const out: FolderTemplates = { templates: [], defaultTemplate: '' };
  let haveList = false, haveDefault = false;
  for (let f = folder; ; f = parentOf(f)) {
    const text = texts.get(f);
    const s = text == null ? (f === '' ? {} : { inherit: true }) : settingsObject(text);
    if (!haveList && Array.isArray(s.templates)) {
      haveList = true;
      out.templates = (s.templates as unknown[]).filter((e): e is string => typeof e === 'string').map(e => resolveTemplate(f, e)).filter(p => p !== '');
    }
    if (!haveDefault && typeof s.defaultTemplate === 'string') {
      haveDefault = true;
      out.defaultTemplate = s.defaultTemplate ? resolveTemplate(f, s.defaultTemplate) : '';
    }
    if (f === '' || s.inherit !== true || (haveList && haveDefault)) break;
  }
  return out;
}

/** The template's front matter `newName`, or "" (quoted values are unquoted). */
export function newNameOf(text: string): string {
  const lines = text.replace(/^﻿/, '').replace(/\r\n/g, '\n').split('\n');
  if (lines.length < 2 || lines[0].trimEnd() !== '---') return '';
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trimEnd() === '---' || line.trimEnd() === '...') return '';
    const m = /^newName\s*:(.*)$/.exec(line);
    if (!m) continue;
    let value = m[1].trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      try { value = JSON.parse(value); } catch { /* left as written */ }
    } else if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1).replace(/''/g, "'");
    }
    return value;
  }
  return '';
}

export function fillTemplate(text: string, v: TemplateValues): string {
  return text.replace(PLACEHOLDER, (_m, dated: string | undefined, format: string | undefined, other: string | undefined) => {
    if (format && format.trim()) return formatTemplateDate(v.today, v.now.replace(/\./g, ':'), format.trim());
    return v[(dated ?? other) as keyof TemplateValues];
  });
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Longest first, as Metatrash's template_dates.go.
const DATE_TOKENS = ['YYYY', 'GGGG', 'MMMM', 'DDDD', 'dddd', 'MMM', 'DDD', 'ddd', 'YY', 'MM', 'DD', 'Do', 'dd', 'WW', 'HH', 'hh', 'mm', 'Q', 'M', 'D', 'd', 'W', 'H', 'h', 'm', 'A', 'a'];

/** ISO week and its year, for a date given as UTC midnight. */
function isoWeek(date: Date): [number, number] {
  const d = new Date(date.getTime());
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const year = d.getUTCFullYear();
  const first = new Date(Date.UTC(year, 0, 4));
  return [year, 1 + Math.round(((d.getTime() - first.getTime()) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7)];
}

/**
 * The day (YYYY-MM-DD) at clock (HH:MM) written as `format` says, with Obsidian's (Moment.js)
 * tokens: YYYY YY Q MMMM MMM MM M DDDD DDD DD D Do dddd ddd dd d WW W GGGG HH H hh h mm m A a;
 * [text] is written as it is. Metatrash's template_dates.go does the same (fixture
 * tests/fixtures/template-dates.json).
 */
export function formatTemplateDate(day: string, clock: string, format: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  const c = /^(\d{2}):(\d{2})$/.exec(clock) ?? ['', '00', '00'];
  const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (date.getUTCMonth() !== +m[2] - 1) return day;
  const hour = +c[1], minute = +c[2];
  const two = (n: number) => String(n).padStart(2, '0');
  const yearDay = Math.round((date.getTime() - Date.UTC(+m[1], 0, 1)) / 86400000) + 1;
  const [weekYear, week] = isoWeek(date);
  const h12 = hour % 12 || 12;
  const value = (token: string): string => {
    switch (token) {
      case 'YYYY': return String(date.getUTCFullYear()).padStart(4, '0');
      case 'YY': return two(date.getUTCFullYear() % 100);
      case 'GGGG': return String(weekYear).padStart(4, '0');
      case 'Q': return String(Math.floor(date.getUTCMonth() / 3) + 1);
      case 'MMMM': return MONTHS[date.getUTCMonth()];
      case 'MMM': return MONTHS[date.getUTCMonth()].slice(0, 3);
      case 'MM': return two(date.getUTCMonth() + 1);
      case 'M': return String(date.getUTCMonth() + 1);
      case 'DDDD': return String(yearDay).padStart(3, '0');
      case 'DDD': return String(yearDay);
      case 'DD': return two(date.getUTCDate());
      case 'D': return String(date.getUTCDate());
      case 'Do': {
        const n = date.getUTCDate();
        const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
        return `${n}${suffix}`;
      }
      case 'dddd': return DAYS[date.getUTCDay()];
      case 'ddd': return DAYS[date.getUTCDay()].slice(0, 3);
      case 'dd': return DAYS[date.getUTCDay()].slice(0, 2);
      case 'd': return String(date.getUTCDay());
      case 'WW': return two(week);
      case 'W': return String(week);
      case 'HH': return two(hour);
      case 'H': return String(hour);
      case 'hh': return two(h12);
      case 'h': return String(h12);
      case 'mm': return two(minute);
      case 'm': return String(minute);
      case 'A': return hour < 12 ? 'AM' : 'PM';
      case 'a': return hour < 12 ? 'am' : 'pm';
    }
    return token;
  };
  let out = '';
  for (let i = 0; i < format.length;) {
    if (format[i] === '[') {
      const end = format.indexOf(']', i + 1);
      if (end >= 0) { out += format.slice(i + 1, end); i = end + 1; continue; }
    }
    const token = DATE_TOKENS.find(t => format.startsWith(t, i));
    if (!token) { out += format[i]; i += 1; continue; }
    out += value(token);
    i += token.length;
  }
  return out;
}

/** A form template (a `form` key and no `submittedAt`) is filled in and sent, never copied. */
export function isFormTemplate(text: string): boolean {
  const lines = text.replace(/^﻿/, '').replace(/\r\n/g, '\n').split('\n');
  if (lines.length < 2 || lines[0].trimEnd() !== '---') return false;
  let form = false, filed = false;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trimEnd() === '---' || line.trimEnd() === '...') return form && !filed;
    if (/^form\s*:/.test(line)) form = true;
    if (/^submittedAt\s*:/.test(line)) filed = true;
  }
  return false;
}

/** A filled-in newName as one file name: slashes and colons become hyphens, controls go. */
export function templateFileName(name: string): string {
  // eslint-disable-next-line no-control-regex
  let out = name.replace(/[/\\:]/g, '-').replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/^\.+|\.+$/g, '');
  if ([...out].length > 120) out = [...out].slice(0, 120).join('');
  return out.trim();
}

/** The new file's name from newName, before the folder's other files are checked; "" when none. */
export function suggestedName(text: string, v: Omit<TemplateValues, 'title'>): string {
  const pattern = newNameOf(text).trim();
  if (!pattern) return '';
  const filled = pattern.replace(PLACEHOLDER, (_m, dated: string | undefined, format: string | undefined, other: string | undefined) => {
    if (format && format.trim()) return formatTemplateDate(v.today, v.now, format.trim());
    const key = (dated ?? other) as string;
    return key === 'title' ? '' : key === 'now' ? v.now.replace(/:/g, '.') : (v as Record<string, string>)[key];
  });
  return templateFileName(filled);
}

/** Leaves template-only keys (newName, properties: 0.89.0) out of the front matter, and the block when it empties. */
export function stripTemplateKeys(text: string): string {
  text = text.replace(/^﻿/, '');
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines.length < 2 || lines[0].trimEnd() !== '---') return text;
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trimEnd() === '---' || lines[i].trimEnd() === '...') { end = i; break; }
  }
  if (end < 0) return text;
  const kept: string[] = [];
  let skipping = false;
  for (const line of lines.slice(1, end)) {
    if (line !== '' && line[0] !== ' ' && line[0] !== '\t' && line[0] !== '#') {
      skipping = TEMPLATE_ONLY_KEYS.has(line.split(':')[0].trim());
    }
    if (!skipping) kept.push(line);
  }
  let rest = lines.slice(end + 1);
  if (kept.join('').trim() === '') {
    if (rest.length > 1 && rest[0].trim() === '') rest = rest.slice(1);
    return rest.join(nl);
  }
  return [lines[0], ...kept, lines[end], ...rest].join(nl);
}

/** The new file's text: the template with its fill-ins, without template-only keys. */
export function newFileText(template: string, v: TemplateValues): string {
  return fillTemplate(stripTemplateKeys(template), v);
}

/** The person's local date and time, as forms send them. */
export function localClock(at = new Date()): { today: string; now: string } {
  const two = (n: number) => String(n).padStart(2, '0');
  return { today: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`, now: `${two(at.getHours())}:${two(at.getMinutes())}` };
}

/** A template's name in menus: its file name without .md. */
export const templateLabel = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '');

/**
 * A folder's settings text with `template` (a space path) as the template its new notes start from
 * and one of its templates (0.93.0, a template's "Use for a Folder…"). `text` is the folder's
 * settings file, or null when it has none yet (`isRoot`: the top of the space). Other settings stay.
 */
export function useTemplateIn(text: string | null, template: string, isRoot: boolean): string {
  let s: Record<string, unknown> = {};
  if (text !== null) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) s = parsed as Record<string, unknown>;
    } catch {
      throw new Error("This folder's settings file isn't valid JSON, so the template can't be added. Fix it in Folder Properties first.");
    }
  } else if (!isRoot) {
    s = { inherit: true };
  }
  const path = '/' + template.replace(/^\/+/, '');
  const listed = Array.isArray(s.templates) ? (s.templates as unknown[]).filter((e): e is string => typeof e === 'string') : [];
  const same = (e: string) => e.replace(/^\/+/, '').toLowerCase() === path.slice(1).toLowerCase();
  const templates = listed.some(same) ? listed : [...listed, path].slice(-20);
  return JSON.stringify({ ...s, templates, defaultTemplate: path }, null, 2) + '\n';
}
