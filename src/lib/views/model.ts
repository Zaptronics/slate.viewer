// The working parts of the base views Slate Viewer adds (0.101.0, Obsidian release L): calendar,
// tasks, timeline, gantt and chart. Plain functions over values and rows, so they are tested
// without a page (tests/views.test.mjs); the views in this folder draw with them.

import * as rruleModule from 'rrule';

// rrule is an ES module in the app and CommonJS under node (the tests): both ways.
const rrule = ((rruleModule as unknown as { default?: typeof rruleModule }).default?.RRule ? (rruleModule as unknown as { default: typeof rruleModule }).default : rruleModule);
const { RRule, rrulestr } = rrule;
type RRule = InstanceType<typeof RRule>;

// ---- Dates --------------------------------------------------------------------------------------

/** A date as bases hold it: ms since 1970; a whole day (hasTime false) is UTC midnight. */
export interface DateValue {
  ms: number;
  hasTime: boolean;
}

const DATE_TEXT = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/** A date from a base value (a BaseDate, a Date, a text like 2026-12-20 or 2026-12-20T09:30), or null. */
export function toDate(value: unknown): DateValue | null {
  if (Array.isArray(value)) return value.length ? toDate(value[0]) : null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : { ms: value.getTime(), hasTime: true };
  if (value && typeof value === 'object' && typeof (value as DateValue).ms === 'number') {
    const v = value as DateValue;
    return { ms: v.ms, hasTime: Boolean(v.hasTime) };
  }
  const m = String(value ?? '').trim().replace(/^\[\[|\]\]$/g, '').match(DATE_TEXT);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, zone] = m;
  if (h === undefined) {
    const ms = Date.UTC(+y, +mo - 1, +d);
    return Number.isNaN(ms) ? null : { ms, hasTime: false };
  }
  if (zone) {
    const ms = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s || '00'}${zone === 'Z' ? 'Z' : zone.replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')}`);
    return Number.isNaN(ms) ? null : { ms, hasTime: true };
  }
  const ms = new Date(+y, +mo - 1, +d, +h, +mi, +(s || 0)).getTime();
  return Number.isNaN(ms) ? null : { ms, hasTime: true };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** The day a date falls on, YYYY-MM-DD (a whole day in UTC, a time in local time). */
export function dayOf(date: DateValue): string {
  const d = new Date(date.ms);
  return date.hasTime
    ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    : `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** The text written into a note's property: 2026-12-20, or 2026-12-20T09:30 (Obsidian's way). */
export function propertyText(date: DateValue): string {
  if (!date.hasTime) return dayOf(date);
  const d = new Date(date.ms);
  return `${dayOf(date)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A whole day from YYYY-MM-DD. */
export function day(text: string): DateValue {
  const [y, m, d] = text.split('-').map(Number);
  return { ms: Date.UTC(y, m - 1, d), hasTime: false };
}

/** A whole day `n` days on (a time keeps its clock time). */
export function addDays(date: DateValue, n: number): DateValue {
  if (!date.hasTime) return { ms: date.ms + n * 86400000, hasTime: false };
  const d = new Date(date.ms);
  d.setDate(d.getDate() + n);
  return { ms: d.getTime(), hasTime: true };
}

/** Whole days from a to b (by the day each falls on). */
export function daysBetween(a: DateValue, b: DateValue): number {
  return Math.round((day(dayOf(b)).ms - day(dayOf(a)).ms) / 86400000);
}

/** A local Date (what a calendar gives) as a base date; allDay keeps only the day. */
export function fromLocal(date: Date, allDay: boolean): DateValue {
  if (allDay) return { ms: Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()), hasTime: false };
  return { ms: date.getTime(), hasTime: true };
}

/** A base date as a local Date (a whole day at local midnight), for calendars. */
export function toLocal(date: DateValue): Date {
  if (date.hasTime) return new Date(date.ms);
  const d = new Date(date.ms);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Today as YYYY-MM-DD in local time. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// ---- Properties a view names ---------------------------------------------------------------------

/** A property a view key names: "due" and "note.due" are both note.due; file. and formula. stay. */
export function propertyId(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return /^(note|file|formula|this)\./.test(text) ? text : `note.${text}`;
}

/** The name a note property is written under (note.due -> due), or '' for file and formula ones. */
export function writableName(id: string): string {
  return id.startsWith('note.') ? id.slice(5) : '';
}

/** The view's key, else the first of `fallbacks` that some row has a value for, else ''. */
export function pickProperty(raw: Record<string, unknown>, key: string, fallbacks: string[], has: (id: string) => boolean): string {
  const given = propertyId(raw?.[key]);
  if (given) return given;
  for (const id of fallbacks) if (has(id)) return id;
  return '';
}

// ---- Recurrence ---------------------------------------------------------------------------------

const WORDS: Record<string, string> = {
  daily: 'FREQ=DAILY', 'every day': 'FREQ=DAILY',
  weekly: 'FREQ=WEEKLY', 'every week': 'FREQ=WEEKLY',
  fortnightly: 'FREQ=WEEKLY;INTERVAL=2', 'every 2 weeks': 'FREQ=WEEKLY;INTERVAL=2',
  monthly: 'FREQ=MONTHLY', 'every month': 'FREQ=MONTHLY',
  quarterly: 'FREQ=MONTHLY;INTERVAL=3',
  yearly: 'FREQ=YEARLY', annually: 'FREQ=YEARLY', 'every year': 'FREQ=YEARLY',
  weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', 'every weekday': 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
};

/** The rule's parts without DTSTART (TaskNotes writes "DTSTART:20260105;FREQ=WEEKLY"), or ''. */
export function ruleText(value: unknown): string {
  const text = String(Array.isArray(value) ? value[0] ?? '' : value ?? '').trim();
  if (!text) return '';
  const word = WORDS[text.toLowerCase()];
  if (word) return word;
  const parts = text.replace(/^RRULE:/i, '').split(/[;\n]/).map(p => p.trim()).filter(p => p && !/^DTSTART/i.test(p) && !/^RRULE:?$/i.test(p));
  const rule = parts.map(p => p.replace(/^RRULE:/i, '')).join(';');
  return /(^|;)FREQ=/i.test(rule) ? rule.toUpperCase() : '';
}

/** A base date as rrule's "floating" UTC date (its wall-clock values in UTC). */
function floating(date: DateValue): Date {
  if (!date.hasTime) return new Date(date.ms);
  const d = new Date(date.ms);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()));
}

function unfloating(date: Date, hasTime: boolean): DateValue {
  if (!hasTime) return { ms: Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()), hasTime: false };
  return { ms: new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes()).getTime(), hasTime: true };
}

function ruleFor(rule: string, start: DateValue): RRule | null {
  try {
    const parsed = rrulestr(`RRULE:${rule}`, { dtstart: floating(start) });
    return parsed instanceof RRule ? parsed : null;
  } catch {
    return null;
  }
}

/** The times a rule repeats from `start` between from and to (whole days, YYYY-MM-DD), at most `limit`. */
export function occurrences(rule: string, start: DateValue, from: string, to: string, limit = 400): DateValue[] {
  const r = ruleFor(rule, start);
  if (!r) return [];
  const after = new Date(day(from).ms);
  const before = new Date(day(to).ms + 86400000 - 1);
  return r.between(after, before, true, (_d, i) => i < limit).map(d => unfloating(d, start.hasTime));
}

/** The first time the rule repeats after the day `after` (later than it), or null. */
export function nextOccurrence(rule: string, start: DateValue, after: DateValue): DateValue | null {
  const r = ruleFor(rule, start);
  if (!r) return null;
  const end = new Date(day(dayOf(after)).ms + 86400000 - 1);
  const next = r.after(end, false);
  return next ? unfloating(next, start.hasTime) : null;
}

/** A short line for a rule: "Weekly", "Every 2 weeks on Mon, Fri". */
export function describeRule(rule: string): string {
  try {
    const text = RRule.fromString(rule).toText();
    return text.charAt(0).toUpperCase() + text.slice(1);
  } catch {
    return rule;
  }
}

// ---- Tasks --------------------------------------------------------------------------------------

/** Status values that mean done (TaskNotes uses "done"; others write completed, cancelled). */
export const DONE_STATUSES = ['done', 'completed', 'complete', 'closed', 'finished', 'cancelled', 'canceled', 'returned', 'x', 'true'];

export function isDone(status: unknown, done: string[] = DONE_STATUSES): boolean {
  if (status === true) return true;
  const s = String(Array.isArray(status) ? status[0] ?? '' : status ?? '').trim().toLowerCase();
  return Boolean(s) && done.map(d => d.toLowerCase()).includes(s);
}

/** How soon: high first. Words (highest, urgent, high, medium, normal, low, lowest) or numbers 1 (high) up. */
export function priorityRank(value: unknown): number {
  const s = String(Array.isArray(value) ? value[0] ?? '' : value ?? '').trim().toLowerCase();
  if (!s) return 50;
  const words: Record<string, number> = { urgent: 0, highest: 1, critical: 1, high: 2, medium: 3, normal: 4, low: 5, lowest: 6, none: 49 };
  if (s in words) return words[s];
  const n = Number(s.replace(/^p/, ''));
  return Number.isFinite(n) ? 10 + n : 40;
}

export type Bucket = 'overdue' | 'today' | 'week' | 'later' | 'none' | 'done';

export const BUCKETS: { key: Bucket; label: string }[] = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Next 7 days' },
  { key: 'later', label: 'Later' },
  { key: 'none', label: 'No date' },
  { key: 'done', label: 'Done' },
];

/** Which list a task goes in, by its date (due, else scheduled) and today (YYYY-MM-DD). */
export function bucketOf(when: DateValue | null, done: boolean, now: string): Bucket {
  if (done) return 'done';
  if (!when) return 'none';
  const d = dayOf(when);
  if (d < now) return 'overdue';
  if (d === now) return 'today';
  return daysBetween(day(now), day(d)) <= 7 ? 'week' : 'later';
}

export interface TaskFields {
  status: unknown;
  due: DateValue | null;
  scheduled: DateValue | null;
  recurrence: string;
  completeInstances: string[];
}

export interface TaskNames {
  status: string;
  due: string;
  scheduled: string;
  completed: string;
  instances: string;
}

export const TASK_NAMES: TaskNames = { status: 'status', due: 'due', scheduled: 'scheduled', completed: 'completedDate', instances: 'complete_instances' };

/**
 * What ticking a task writes. A repeating task records the day it was done in complete_instances
 * and moves its dates on to the next time (TaskNotes' properties); another one gets the done status
 * and completedDate. Unticking takes them back.
 */
export function tickChange(task: TaskFields, tick: boolean, now: string, names: TaskNames = TASK_NAMES, doneStatus = 'done', openStatus = 'open'): { set: Record<string, unknown>; remove: string[] } {
  const set: Record<string, unknown> = {};
  const remove: string[] = [];
  if (tick && task.recurrence) {
    const anchor = task.scheduled || task.due;
    const instance = anchor ? dayOf(anchor) : now;
    set[names.instances] = [...new Set([...task.completeInstances, instance])];
    if (anchor) {
      const next = nextOccurrence(task.recurrence, anchor, anchor);
      if (next) {
        const shift = daysBetween(anchor, next);
        if (task.scheduled) set[names.scheduled] = propertyText(addDays(task.scheduled, shift));
        if (task.due) set[names.due] = propertyText(addDays(task.due, shift));
      }
    }
    return { set, remove };
  }
  if (tick) {
    set[names.status] = doneStatus;
    set[names.completed] = now;
  } else {
    set[names.status] = openStatus;
    remove.push(names.completed);
  }
  return { set, remove };
}

// ---- Gantt and timeline -------------------------------------------------------------------------

/** The names a link list points at: "[[Fix pump]]", "Jobs/Fix pump.md", "Fix pump|label" -> Fix pump. */
export function linkNames(value: unknown): string[] {
  const list = Array.isArray(value) ? value : String(value ?? '').split(/,(?![^[]*\]\])/);
  return list
    .map(v => String(v ?? '').trim().replace(/^\[\[|\]\]$/g, '').split('|')[0].split('#')[0].trim())
    .map(v => v.replace(/\.md$/i, '').split('/').pop() || '')
    .filter(Boolean);
}

/** 0 to 100 from 40, "40%", 0.4 (a fraction when it is 1 or less with a point), else 0. */
export function progressOf(value: unknown): number {
  const s = String(Array.isArray(value) ? value[0] ?? '' : value ?? '').trim().replace(/%$/, '');
  const n = Number(s);
  if (!s || !Number.isFinite(n)) return 0;
  const pct = n > 0 && n < 1 && s.includes('.') ? n * 100 : n;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/** Start and end as Gantt bars want them: a missing end is the start; an end before the start is the start. */
export function barDates(start: DateValue, end: DateValue | null): { start: string; end: string } {
  const s = dayOf(start);
  const e = end ? dayOf(end) : s;
  return { start: s, end: e < s ? s : e };
}

// ---- Charts -------------------------------------------------------------------------------------

export type Summary = 'count' | 'sum' | 'average' | 'min' | 'max';

export function summaryOf(value: unknown): Summary {
  const s = String(value ?? '').trim().toLowerCase();
  if (s === 'avg' || s === 'mean' || s === 'average') return 'average';
  if (s === 'sum' || s === 'total') return 'sum';
  if (s === 'min' || s === 'max' || s === 'count') return s;
  return '' as Summary;
}

/** A number from a base value, or null. */
export function numberOf(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  const s = String(Array.isArray(value) ? value[0] ?? '' : value ?? '').trim().replace(/[,$€£%]/g, '');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** A label for a category value (a date as its day; a list as its first item; empty as "(none)"). */
export function categoryOf(value: unknown, by: '' | 'month' | 'year' = ''): string {
  const date = value && typeof value === 'object' && !Array.isArray(value) ? toDate(value) : null;
  if (date) {
    const d = dayOf(date);
    return by === 'month' ? d.slice(0, 7) : by === 'year' ? d.slice(0, 4) : d;
  }
  if (Array.isArray(value)) return value.length ? categoryOf(value[0], by) : '(none)';
  const s = String(value ?? '').trim();
  if (by && toDate(s)) return categoryOf(toDate(s), by);
  // A link shows as the note's name (0.101.2): [[Mere Thompson]] is Mere Thompson.
  if (/^\[\[[^\]]+\]\]$/.test(s)) return linkNames(s)[0] || s;
  return s || '(none)';
}

export interface Series {
  label: string;
  values: number[];
}

/**
 * Chart data: categories in order (numbers and dates in order, else by first seen) and one series
 * per group, each value the summary of y over the rows in that category (count when no y).
 */
export function chartData(groups: { label: string; points: { x: string; y: number | null }[] }[], summary: Summary): { labels: string[]; series: Series[] } {
  const labels: string[] = [];
  for (const g of groups) for (const p of g.points) if (!labels.includes(p.x)) labels.push(p.x);
  const sortable = labels.filter(l => l !== '(none)');
  if (sortable.every(l => /^\d{4}(-\d{2})?(-\d{2})?$/.test(l))) sortable.sort();
  else if (sortable.every(l => Number.isFinite(Number(l)))) sortable.sort((a, b) => Number(a) - Number(b));
  const ordered = labels.includes('(none)') ? [...sortable, '(none)'] : sortable;
  const series = groups.map(g => ({
    label: g.label,
    values: ordered.map(x => {
      const ys = g.points.filter(p => p.x === x);
      const nums = ys.map(p => p.y).filter((n): n is number => n !== null);
      switch (summary) {
        case 'count': return ys.length;
        case 'sum': return round(nums.reduce((a, b) => a + b, 0));
        case 'average': return nums.length ? round(nums.reduce((a, b) => a + b, 0) / nums.length) : 0;
        case 'min': return nums.length ? Math.min(...nums) : 0;
        case 'max': return nums.length ? Math.max(...nums) : 0;
        default: return ys.length;
      }
    }),
  }));
  return { labels: ordered, series };
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

// ---- Colours ------------------------------------------------------------------------------------

/** Colours that read on light and dark pages, picked by a value so it keeps its colour. */
export const PALETTE = ['#3b82f6', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#ea580c', '#4f46e5'];

export function colourFor(value: unknown): string {
  const s = String(Array.isArray(value) ? value[0] ?? '' : value ?? '').trim().toLowerCase();
  if (!s) return '';
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** A value as a colour key: "[[Sam]]" and "Sam" are the same person. */
export function colourKey(value: unknown): string {
  const s = String(Array.isArray(value) ? value[0] ?? '' : value ?? '').trim();
  return (linkNames(s)[0] || s).toLowerCase();
}

/**
 * Colours for the values a view shows (0.101.2): each value its own palette colour, in the order
 * the values sort, so ten or fewer never share one (a hash put Sam and Jo both in teal).
 */
export function colourScale(values: unknown[]): { index(value: unknown): number; colour(value: unknown): string; entries: { label: string; colour: string; index: number }[] } {
  const labels = new Map<string, string>();
  for (const v of values) {
    const key = colourKey(v);
    if (key && !labels.has(key)) {
      const raw = String(Array.isArray(v) ? v[0] ?? '' : v ?? '').trim();
      labels.set(key, linkNames(raw)[0] || raw);
    }
  }
  const keys = [...labels.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const at = new Map(keys.map((k, i) => [k, i % PALETTE.length]));
  const index = (value: unknown) => at.get(colourKey(value)) ?? -1;
  return {
    index,
    colour: value => { const i = index(value); return i >= 0 ? PALETTE[i] : ''; },
    entries: keys.map(k => ({ label: labels.get(k)!, colour: PALETTE[at.get(k)!], index: at.get(k)! })),
  };
}

/** The place of a value's colour in PALETTE (for a class such as color-3), or -1 for none. */
export function colourIndex(value: unknown): number {
  const c = colourFor(value);
  return c ? PALETTE.indexOf(c) : -1;
}

/** Text safe to put into HTML (libraries that take names as HTML). */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
