// Dashboard card queries answered in the browser (Viewer 0.72.0), for a guided tour's staged
// changes: while a tour has changed a card's source for this visitor only, the server can't see
// those changes, so the card is answered here from the same files, read through the overlay.
// A port of Metatrash's internal/service/dashboard_query.go (Core 0.99.0 to 0.122.0): where,
// group, measure, sort, limit and columns behave the same. Keep the two in step.

import type { CardQuery, CardQueryResult } from '../cards';

const MAX_LIMIT = 500;
const FIELD = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const FORM_FIELD = /^[A-Za-z][A-Za-z0-9_]*$/;

export interface QueryRow { file: string; line?: number; values: Record<string, string[]> }
export interface QuerySource { kind: 'folder' | 'csv' | 'files'; fields: string[]; rows: QueryRow[] }

/** Where a card's source is in the space (relative, no leading /) and what kind it is. */
export function resolveSource(dashboard: string, source: string): { path: string; kind: QuerySource['kind'] } {
  source = source.trim();
  if (!source) throw new Error('source is missing: name a folder (jobs/), a .csv file or a pattern (forms/*.md).');
  const pattern = /[*?]/.test(source);
  const folder = !pattern && source.endsWith('/');
  let p: string;
  if (source.startsWith('/')) p = source.slice(1);
  else {
    const dir = dashboard.includes('/') ? dashboard.slice(0, dashboard.lastIndexOf('/')) : '';
    p = dir ? `${dir}/${source}` : source;
  }
  p = clean(p);
  if (pattern) return { path: p, kind: 'files' };
  if (folder) return { path: p ? p + '/' : '', kind: 'folder' };
  if (!p.toLowerCase().endsWith('.csv')) throw new Error('source must be a folder (ending in /), a .csv file or a pattern such as forms/*.md.');
  return { path: p, kind: 'csv' };
}

function clean(p: string): string {
  const out: string[] = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

/** A path matches a pattern segment by segment, any case: * within a name, ? one character, ** any folders. */
export function matchPattern(pattern: string, p: string): boolean {
  const segs = (s: string) => s.toLowerCase().split('/');
  return matchSegments(segs(pattern), segs(p));
}

function matchSegments(pattern: string[], segments: string[]): boolean {
  if (!pattern.length) return !segments.length;
  if (pattern[0] === '**') {
    for (let i = 0; i < segments.length; i++) if (matchSegments(pattern.slice(1), segments.slice(i))) return true;
    return false;
  }
  if (!segments.length || !matchName(pattern[0], segments[0])) return false;
  return matchSegments(pattern.slice(1), segments.slice(1));
}

function matchName(pattern: string, name: string): boolean {
  const re = new RegExp('^' + [...pattern].map(c => (c === '*' ? '.*' : c === '?' ? '.' : c.replace(/[.+^${}()|[\]\\]/g, '\\$&'))).join('') + '$', 's');
  return re.test(name);
}

// ---- Rows ----------------------------------------------------------------------------

function unquote(v: string): string {
  if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') {
    try { return JSON.parse(v) as string; } catch { return v; }
  }
  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

/** The front matter's top-level keys, values unquoted (Metatrash's splitFrontMatter). */
export function frontMatterKeys(text: string): Record<string, string> | null {
  const lines = text.replace(/\r\n/g, '\n').replace(/^﻿/, '').split('\n');
  if (lines.length < 2 || lines[0].trimEnd() !== '---') return null;
  const keys: Record<string, string> = {};
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trimEnd();
    if (t === '---' || t === '...') return keys;
    if (!line || line[0] === ' ' || line[0] === '\t' || line[0] === '#') continue;
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    keys[line.slice(0, colon).trim()] = unquote(line.slice(colon + 1).trim());
  }
  return null;
}

function listOf(v: string): string[] {
  v = v.trim();
  if (v.length >= 2 && v[0] === '[' && v[v.length - 1] === ']') {
    return v.slice(1, -1).split(',').map(item => unquote(item.trim())).filter(Boolean);
  }
  return [v];
}

const FILED_COPY_KEYS = new Set(['form', 'template', 'templateRevision', 'templateBlob', 'submission', 'submittedBy', 'submittedVia', 'submittedAt', 'status', 'resends', 'resentAs', 'quiz', 'score', 'passMark']);

/** A Markdown file's front matter as a row; a filed form copy also gives its answers. */
export function markdownRowValues(text: string): Record<string, string[]> {
  const values: Record<string, string[]> = {};
  const keys = frontMatterKeys(text) ?? {};
  for (const [k, v] of Object.entries(keys)) if (!k.startsWith('-')) values[k] = listOf(v);
  const lines = text.replace(/\r\n/g, '\n').replace(/^﻿/, '').split('\n');
  if (lines.length < 2 || lines[0].trimEnd() !== '---') return values;
  let block = '';
  for (const line of lines.slice(1)) {
    const t0 = line.trimEnd();
    if (t0 === '---' || t0 === '...') break;
    if (!line) continue;
    if (line[0] !== ' ' && line[0] !== '\t') {
      block = '';
      const t = line.trim();
      if (t.endsWith(':')) block = t.slice(0, -1);
      continue;
    }
    if (!block) continue;
    const t = line.trim();
    if (t.startsWith('- ')) {
      const current = values[block];
      if (current && current.length === 1 && current[0] === '') values[block] = [];
      (values[block] ??= []).push(unquote(t.slice(2).trim()));
      continue;
    }
    if (block !== 'answers') continue;
    const colon = t.indexOf(':');
    if (colon < 0) continue;
    const name = t.slice(0, colon);
    if (!FORM_FIELD.test(name) || FILED_COPY_KEYS.has(name)) continue;
    const raw = t.slice(colon + 1).trim();
    let parsed: unknown = raw;
    try { parsed = JSON.parse(raw); } catch { parsed = raw; }
    if (typeof parsed === 'string') values[name] = [parsed];
    else if (Array.isArray(parsed)) values[name] = parsed.map(item => String(item));
    else if (parsed === null) values[name] = [''];
    else values[name] = [String(parsed)];
  }
  delete values.answers;
  return values;
}

/** Reads CSV text (RFC 4180 quotes, any line ends) into records. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let started = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"' && !field.trim()) { quoted = true; field = ''; started = true; continue; }
    if (c === ',') { row.push(field); field = ''; started = true; continue; }
    if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      records.push(row);
      row = []; field = ''; started = false;
      continue;
    }
    field += c;
    started = true;
  }
  if (started || field || row.length) { row.push(field); records.push(row); }
  return records;
}

export function csvSource(text: string, file: string): QuerySource {
  const records = parseCsv(text);
  if (!records.length) return { kind: 'csv', fields: [], rows: [] };
  const fields = records[0].map((name, i) => name.trim() || `column${i + 1}`);
  const rows: QueryRow[] = [];
  records.slice(1).forEach((rec, i) => {
    const values: Record<string, string[]> = {};
    let blank = true;
    fields.forEach((name, j) => {
      const v = (rec[j] ?? '').trim();
      if (v) blank = false;
      values[name] = [v];
    });
    if (!blank) rows.push({ file, line: i + 2, values });
  });
  return { kind: 'csv', fields, rows };
}

export function markdownSource(files: { path: string; text: string }[], kind: 'folder' | 'files'): QuerySource {
  const seen = new Set<string>(kind === 'files' ? ['folder'] : []);
  const rows: QueryRow[] = [];
  for (const { path, text } of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    const values = path.toLowerCase().endsWith('.md') ? markdownRowValues(text) : {};
    const base = path.slice(path.lastIndexOf('/') + 1);
    values.file = [path];
    if (!('name' in values)) values.name = [base.replace(/\.[^.]*$/, '')];
    if (kind === 'files' && !('folder' in values)) values.folder = [path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''];
    for (const k of Object.keys(values)) seen.add(k);
    rows.push({ file: path, values });
  }
  const rest = [...seen].filter(k => k !== 'file' && k !== 'name').sort();
  return { kind, fields: ['name', 'file', ...rest], rows };
}

// ---- The query ---------------------------------------------------------------------

interface Condition { field: string; op: string; values: string[] }

function parseWhere(text: string): Condition[] {
  const out: Condition[] = [];
  for (let part of text.split(';')) {
    part = part.trim();
    if (!part) continue;
    if (part.startsWith('!') && FIELD.test(part.slice(1).trim())) { out.push({ field: part.slice(1).trim(), op: '!', values: [] }); continue; }
    if (FIELD.test(part)) { out.push({ field: part, op: '', values: [] }); continue; }
    const i = part.search(/[=!<>]/);
    if (i <= 0) throw new Error(`where: cannot read "${part}"; write field=value, field!=value, field>value (also >=, <, <=), field or !field, separated by ;.`);
    const field = part.slice(0, i).trim();
    const rest = part.slice(i);
    const op = ['!=', '>=', '<=', '=', '>', '<'].find(o => rest.startsWith(o));
    if (!op || !FIELD.test(field)) throw new Error(`where: cannot read "${part}".`);
    const value = rest.slice(op.length).trim().replace(/^"+|"+$/g, '');
    if ((op !== '=' && op !== '!=') && !value) throw new Error(`where: "${part}" compares with nothing.`);
    out.push({ field, op, values: op === '=' || op === '!=' ? value.split('|') : [value] });
  }
  return out;
}

function isDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
}

/** A number, a YYYY-MM-DD date or an HH:MM time as a value that orders the same way. */
export function queryNumber(s: string): number | null {
  s = s.trim();
  if (!s) return null;
  const plain = s.replace(/,/g, '');
  if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(plain)) {
    const f = Number(plain);
    if (Number.isFinite(f)) return f;
  }
  if (isDate(s)) return Date.parse(s + 'T00:00:00Z') / 86400000;
  const time = /^(\d{2}):(\d{2})$/.exec(s);
  if (time && +time[1] < 24 && +time[2] < 60) return +time[1] * 60 + +time[2];
  return null;
}

function holds(c: Condition, values: string[] | undefined, me: string, today: string): boolean {
  const vs = values ?? [];
  const answered = vs.some(v => v.trim() !== '');
  const resolve = (v: string) => {
    const l = v.toLowerCase();
    return l === '@me' ? me : l === 'today' || l === '@today' ? today : v;
  };
  switch (c.op) {
    case '': return answered;
    case '!': return !answered;
    case '=': case '!=': {
      let match = false;
      for (let want of c.values) {
        want = resolve(want);
        for (const v of vs) if (v.trim().toLowerCase() === want.trim().toLowerCase() && (want !== '' || !answered)) match = true;
        if (want === '' && !answered) match = true;
      }
      return c.op === '=' ? match : !match;
    }
    default: {
      const want = queryNumber(resolve(c.values[0]));
      if (want === null) return false;
      for (const v of vs) {
        const got = queryNumber(v);
        if (got === null) continue;
        if ((c.op === '>' && got > want) || (c.op === '>=' && got >= want) || (c.op === '<' && got < want) || (c.op === '<=' && got <= want)) return true;
      }
      return false;
    }
  }
}

class Measure {
  count = 0; n = 0; sum = 0; min = 0; max = 0; has = false;
  readonly kind: string;
  readonly field: string;
  constructor(kind: string, field: string) { this.kind = kind; this.field = field; }
  add(row: QueryRow) {
    this.count++;
    if (this.kind === 'count') return;
    for (const v of row.values[this.field] ?? []) {
      const f = queryNumber(v);
      if (f === null) continue;
      this.n++;
      this.sum += f;
      if (!this.has || f < this.min) this.min = f;
      if (!this.has || f > this.max) this.max = f;
      this.has = true;
    }
  }
  value(): number {
    switch (this.kind) {
      case 'sum': return this.sum;
      case 'avg': return this.n ? this.sum / this.n : 0;
      case 'min': return this.min;
      case 'max': return this.max;
    }
    return this.count;
  }
}

function parseMeasure(text: string): { kind: string; field: string } {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { kind: 'count', field: '' };
  const kind = parts[0].toLowerCase();
  if (kind === 'count' && parts.length === 1) return { kind, field: '' };
  if (['sum', 'avg', 'min', 'max'].includes(kind) && parts.length === 2 && FIELD.test(parts[1])) return { kind, field: parts[1] };
  throw new Error('measure is count, or sum, avg, min or max followed by a field, such as sum amount.');
}

function compareValues(a: string, b: string): number {
  const fa = queryNumber(a);
  const fb = queryNumber(b);
  if (fa !== null && fb !== null) return fa < fb ? -1 : fa > fb ? 1 : 0;
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  return la < lb ? -1 : la > lb ? 1 : 0;
}

/** Answers a card's query over `source`, as Metatrash would. `me` is the viewer's username. */
export function runQuery(source: QuerySource, query: CardQuery, me: string): CardQueryResult {
  const limit = query.limit || 50;
  if (limit < 1 || limit > MAX_LIMIT) throw new Error(`limit must be 1..${MAX_LIMIT}.`);
  const conditions = parseWhere(query.where ?? '');
  const { kind, field: measureField } = parseMeasure(query.measure ?? '');
  const group = (query.group ?? '').trim();
  if (group && !FIELD.test(group)) throw new Error('group is one field name.');
  const columns = (query.columns ?? '').split(',').map(c => c.trim()).filter(Boolean);
  let sortField = (query.sort ?? '').trim();
  let desc = false;
  if (sortField.startsWith('-')) { sortField = sortField.slice(1).trim(); desc = true; }
  const today = query.today && isDate(query.today) ? query.today : new Date().toISOString().slice(0, 10);

  const matched = source.rows.filter(row => conditions.every(c => holds(c, row.values[c.field], me, today)));
  const total = new Measure(kind, measureField);
  for (const row of matched) total.add(row);
  const result: CardQueryResult = {
    kind: group ? 'groups' : 'rows',
    fields: source.fields,
    count: matched.length,
    value: total.value(),
    measure: measureField ? `${kind} ${measureField}` : kind,
  };
  // Metatrash names the kind after the source; Slate reads groups/rows from what is present.
  (result as { kind: string }).kind = source.kind === 'csv' ? 'csv' : source.kind;

  if (group) {
    const accs = new Map<string, Measure>();
    for (const row of matched) {
      let keys = row.values[group] ?? [];
      if (!keys.length || (keys.length === 1 && !keys[0].trim())) keys = ['(none)'];
      for (let k of keys) {
        k = k.trim();
        let a = accs.get(k);
        if (!a) { a = new Measure(kind, measureField); accs.set(k, a); }
        a.add(row);
      }
    }
    let groups = [...accs.entries()].map(([g, a]) => ({ group: g, count: a.count, value: a.value() }));
    const byName = sortField === 'group';
    const descending = sortField === 'value' || sortField === 'group' ? desc : true;
    groups = groups.map((g, i) => ({ g, i })).sort((x, y) => {
      const a = x.g, b = y.g;
      let c: number;
      if (byName) c = descending ? compareValues(b.group, a.group) : compareValues(a.group, b.group);
      else if (a.value !== b.value) c = descending ? b.value - a.value : a.value - b.value;
      else c = compareValues(a.group, b.group);
      return c || x.i - y.i;
    }).map(x => x.g);
    if (groups.length > limit) { groups = groups.slice(0, limit); result.truncated = true; }
    result.groups = groups;
    return result;
  }

  let rows = matched;
  if (sortField) {
    const first = (r: QueryRow) => (r.values[sortField]?.[0] ?? '').trim();
    rows = rows.map((r, i) => ({ r, i })).sort((x, y) => {
      const a = first(x.r), b = first(y.r);
      if ((a === '') !== (b === '')) return a === '' ? 1 : -1;
      const c = compareValues(a, b);
      return (desc ? -c : c) || x.i - y.i;
    }).map(x => x.r);
  }
  if (rows.length > limit) { rows = rows.slice(0, limit); result.truncated = true; }
  const names = columns.length ? columns : source.fields;
  result.rows = rows.map(row => {
    const values: Record<string, string> = {};
    for (const name of names) if (name in row.values) values[name] = row.values[name].join(', ');
    return { file: row.file, ...(row.line ? { line: row.line } : {}), values };
  });
  return result;
}
