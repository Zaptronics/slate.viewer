// Guided tours (Viewer 0.73.0). A tour is a Markdown file in a space's tours/ folder whose front
// matter lists steps: who speaks, what they say, which page opens, what the bubble points at,
// what the visitor does (send a form, press a button in the bubble) and what that changes for
// them (stage). The format is described for people in the space's tours/README.md; this is the
// one place the Viewer reads it. Staged changes live in overlay.ts, for this tab only.

import { frontMatterYaml, type YamlValue } from './yaml';
import { demoRead, demoChanged, demoSession, stageRemove, stageText } from './overlay';
import { csvSource, frontMatterKeys, parseCsv } from './query';

export interface TourLink { label: string; path: string }
export interface TourOp {
  write?: string; from?: string;
  set?: string; fields?: Record<string, string>;
  'set-row'?: string; where?: string;
  append?: string; text?: string;
  remove?: string;
  'remove-rows'?: string;
}
export interface TourStep {
  id: string;
  who: string;
  say: string;
  cameo?: { who: string; say: string };
  open?: string;
  panel?: string;
  point?: string;
  prefill?: Record<string, string | string[]>;
  action?: string;
  wait?: string;
  stage: TourOp[];
  thenOpen?: string;
  /** Skip goes on to this step (0.107.0): past the name box after a New file the visitor skipped. */
  skipTo?: string;
  done: boolean;
  links: TourLink[];
}
export interface Tour {
  id: string;
  /** The tour file, relative to the space. */
  file: string;
  title: string;
  summary: string;
  cast: string[];
  start?: string;
  /** The tour offered when this one ends (0.78.0): `next: { tour: <id>, title: <shown> }`. */
  next?: { tour: string; title: string };
  /** The page Finish opens (0.78.0); without it Finish leaves the visitor where they are. */
  finish?: string;
  /**
   * Each step shows its page for reading (the default). `reading: false` (0.103.0) leaves the
   * editing switch alone, for a tour that has the visitor make notes and folders themselves.
   */
  reading: boolean;
  /**
   * The steps are said by the cast (the default): the edition's characters stand beside the bubble
   * and each line starts with who says it. `characters: false` (0.103.0) shows the words alone.
   */
  characters: boolean;
  setup: TourOp[];
  steps: TourStep[];
}

export const TOURS_FOLDER = 'tours/';

const str = (v: YamlValue | undefined): string => (typeof v === 'string' ? v : typeof v === 'boolean' ? String(v) : '');
const obj = (v: YamlValue | undefined): Record<string, YamlValue> => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = (v: YamlValue | undefined): YamlValue[] => (Array.isArray(v) ? v : []);

function ops(v: YamlValue | undefined): TourOp[] {
  return arr(v).map(item => {
    const o = obj(item);
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(o)) {
      if (k === 'fields') out.fields = Object.fromEntries(Object.entries(obj(val)).map(([fk, fv]) => [fk, str(fv)]));
      else out[k] = str(val);
    }
    return out as TourOp;
  });
}

/** Reads a tour file; throws with the reason when it can't. */
export function parseTour(file: string, text: string): Tour {
  const front = frontMatterYaml(text);
  if (!front) throw new Error(`${file} has no front matter, so it is not a tour.`);
  const steps = arr(front.steps).map((raw, i): TourStep => {
    const s = obj(raw);
    const cameo = obj(s.cameo);
    const prefill = obj(s.prefill);
    return {
      id: str(s.id) || String(i + 1),
      who: str(s.who) || 'agent',
      say: str(s.say),
      ...(str(cameo.say) ? { cameo: { who: str(cameo.who) || 'agent', say: str(cameo.say) } } : {}),
      ...(str(s.open) ? { open: str(s.open) } : {}),
      ...(str(s.panel) ? { panel: str(s.panel) } : {}),
      ...(str(s.point) ? { point: str(s.point) } : {}),
      ...(Object.keys(prefill).length ? { prefill: Object.fromEntries(Object.entries(prefill).map(([k, v]) => [k, Array.isArray(v) ? v.map(str) : str(v)])) } : {}),
      ...(str(s.action) ? { action: str(s.action) } : {}),
      ...(str(s.wait) ? { wait: str(s.wait) } : {}),
      stage: ops(s.stage),
      ...(str(s['then-open']) ? { thenOpen: str(s['then-open']) } : {}),
      ...(str(s['skip-to']) ? { skipTo: str(s['skip-to']) } : {}),
      done: s.done === true,
      links: arr(s.links).map(l => {
        const pair = arr(l);
        return { label: str(pair[0]), path: str(pair[1]) };
      }).filter(l => l.label && l.path),
    };
  });
  if (!steps.length) throw new Error(`${file} has no steps.`);
  return {
    id: str(front.tour) || file.replace(/^.*\//, '').replace(/\.md$/i, ''),
    file,
    title: str(front.title) || 'Guided tour',
    summary: str(front.summary),
    cast: arr(front.cast).map(str).filter(Boolean),
    ...(str(front.start) ? { start: str(front.start) } : {}),
    ...(str(obj(front.next).tour) ? { next: { tour: str(obj(front.next).tour), title: str(obj(front.next).title) || str(obj(front.next).tour) } } : {}),
    ...(str(front.finish) ? { finish: str(front.finish) } : {}),
    reading: front.reading !== false,
    characters: front.characters !== false,
    setup: ops(front.setup),
    steps,
  };
}

/** The tour files of a space's file list (relative paths). */
export function tourFiles(files: string[]): string[] {
  return files.filter(f => f.toLowerCase().startsWith(TOURS_FOLDER) && !f.slice(TOURS_FOLDER.length).includes('/')
    && f.toLowerCase().endsWith('.md') && !/^tours\/(readme|agents)\.md$/i.test(f));
}

// ---- {{placeholders}} ----------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Fills {{today}}, {{today+N}}, {{friday}}, {{month}}, {{form.field|fallback}} (the last form sent) and
 * {{form.<form id>.field|fallback}} (that form's answers, 0.78.0).
 */
export function fill(text: string, now = new Date()): string {
  const form = demoSession()?.form ?? {};
  const forms = demoSession()?.forms ?? {};
  return text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (whole, expr: string) => {
    const [name, fallback] = expr.split('|');
    const key = name.trim();
    const days = /^today\s*([+-])\s*(\d+)$/.exec(key);
    if (key === 'today') return ymd(now);
    if (days) {
      const d = new Date(now);
      d.setDate(d.getDate() + (days[1] === '+' ? 1 : -1) * Number(days[2]));
      return ymd(d);
    }
    if (key === 'friday') {
      const d = new Date(now);
      d.setDate(d.getDate() + (((5 - d.getDay() + 7) % 7) || 7));
      return ymd(d);
    }
    if (key === 'month') return ymd(now).slice(0, 7);
    if (key.startsWith('form.')) {
      const rest = key.slice(5);
      const dot = rest.lastIndexOf('.');
      const named = dot > 0 ? forms[rest.slice(0, dot)] : undefined;
      const v = named ? named[rest.slice(dot + 1)] : dot > 0 && !(rest in form) ? undefined : form[rest];
      const s = Array.isArray(v) ? v.join(', ') : v === undefined || v === null ? '' : String(v);
      return s.trim() ? s : (fallback ?? '').trim();
    }
    return whole;
  });
}

// ---- Stage operations ---------------------------------------------------------------

/** Sets front matter keys on a Markdown text, adding the ones it lacks before the closing ---. */
export function setFrontMatter(text: string, fields: Record<string, string>): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines[0]?.trimEnd() !== '---') {
    return ['---', ...Object.entries(fields).map(([k, v]) => `${k}: ${yamlValue(v)}`), '---', ...lines].join('\n');
  }
  const end = lines.findIndex((l, i) => i > 0 && (l.trimEnd() === '---' || l.trimEnd() === '...'));
  if (end < 0) return text;
  const left = { ...fields };
  for (let i = 1; i < end; i++) {
    const m = /^([^\s:#][^:]*):/.exec(lines[i]);
    if (!m) continue;
    const key = m[1].trim();
    if (key in left) { lines[i] = `${key}: ${yamlValue(left[key])}`; delete left[key]; }
  }
  lines.splice(end, 0, ...Object.entries(left).map(([k, v]) => `${k}: ${yamlValue(v)}`));
  return lines.join('\n');
}

const yamlValue = (v: string) => (/^[\w./@+-][\w ./@+-]*$/.test(v) && !/^(true|false|null)$/i.test(v) ? v : JSON.stringify(v));

function csvCell(v: string): string {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

function rowsWhere(text: string, where: string): { fields: string[]; records: string[][]; match: (rec: string[]) => boolean } {
  const records = parseCsv(text);
  const fields = (records[0] ?? []).map(f => f.trim());
  const [col, value] = where.split('=').map(s => s.trim());
  const i = fields.indexOf(col);
  return { fields, records, match: rec => i >= 0 && (rec[i] ?? '').trim().toLowerCase() === (value ?? '').toLowerCase() };
}

const toCsv = (records: string[][]) => records.map(r => r.map(csvCell).join(',')).join('\n') + '\n';

/** Runs one tour's stage operations against the overlay, then tells the app to read again. */
export async function runStage(list: TourOp[]): Promise<void> {
  if (!demoSession() || !list.length) return;
  for (const op of list) {
    if (op.write) {
      const from = op.from ? await demoRead(fill(op.from)) : (op.text ?? '');
      stageText(fill(op.write), fill(from));
    } else if (op.set && op.fields) {
      const path = fill(op.set);
      const fields = Object.fromEntries(Object.entries(op.fields).map(([k, v]) => [k, fill(v)]));
      stageText(path, setFrontMatter(await demoRead(path), fields));
    } else if (op['set-row'] && op.where && op.fields) {
      const path = fill(op['set-row']);
      const { fields, records, match } = rowsWhere(await demoRead(path), fill(op.where));
      for (const rec of records.slice(1)) {
        if (!match(rec)) continue;
        for (const [k, v] of Object.entries(op.fields)) {
          const i = fields.indexOf(k);
          if (i >= 0) rec[i] = fill(v);
        }
      }
      stageText(path, toCsv(records));
    } else if (op.append && op.text !== undefined) {
      const path = fill(op.append);
      let current = '';
      try { current = await demoRead(path); } catch { current = ''; }
      stageText(path, (current && !current.endsWith('\n') ? current + '\n' : current) + fill(op.text) + '\n');
    } else if (op['remove-rows'] && op.where) {
      const path = fill(op['remove-rows']);
      const { records, match } = rowsWhere(await demoRead(path), fill(op.where));
      stageText(path, toCsv([records[0] ?? [], ...records.slice(1).filter(r => !match(r))]));
    } else if (op.remove) {
      stageRemove(fill(op.remove));
    }
  }
  demoChanged();
}

// Re-exported for tests.
export { csvSource, frontMatterKeys };
