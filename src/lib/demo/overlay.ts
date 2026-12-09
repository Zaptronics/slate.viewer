// A guided tour's staged changes (Viewer 0.73.0). While a tour runs, what the visitor does (a
// form they send, a button in a tour's bubble) and what the tour stages for them changes the space
// for this browser tab only: nothing is saved to the space. The Viewer reads through this overlay,
// so pages, the Files list and dashboard cards all show the staged state; a card whose source the
// overlay changed is answered in the browser (query.ts) instead of by the server.
//
// One tour session per tab, kept in sessionStorage, so a reload keeps the visitor's place and
// changes and closing the tab forgets them.

import type { Backend, LoadedDocument } from '../backend/types';
import type { Receipt, SubmitResult } from '../forms';
import type { CardQuery, CardQueryResult } from '../cards';
import { csvSource, frontMatterKeys, markdownSource, matchPattern, resolveSource, runQuery, type QuerySource } from './query';

export type StagedFile = { text: string } | { removed: true };

export interface DemoSession {
  /** The space's folder (a full path, as the backend names files). */
  root: string;
  /** The tour file, relative to root. */
  tour: string;
  step: number;
  /** Staged files by path relative to root. */
  files: Record<string, StagedFile>;
  /** The answers of the last form sent during the tour, for {{form.…}}. */
  form: Record<string, unknown>;
  /** Every form's answers by form id, for {{form.<id>.…}} (0.78.0): a later form doesn't hide an earlier one's. */
  forms?: Record<string, Record<string, unknown>>;
  /** The bubble is folded away (Explore Freely, or the browser's Back): kept across a reload (0.78.0). */
  folded?: boolean;
  startedAt: number;
}

const KEY = 'slate-viewer.tour';

let session: DemoSession | null = load();
const listeners = new Set<() => void>();

function load(): DemoSession | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DemoSession) : null;
  } catch { return null; }
}

function save() {
  try {
    if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
    else sessionStorage.removeItem(KEY);
  } catch { /* storage full or blocked: the changes last until the page reloads */ }
}

/** The tour session of this tab, or null. */
export function demoSession(): DemoSession | null { return session; }

export function startDemo(root: string, tour: string): DemoSession {
  session = { root: trimRoot(root), tour, step: 0, files: {}, form: {}, startedAt: Date.now() };
  save();
  return session;
}

/** Ends the tour and forgets every staged change. */
export function endDemo() {
  session = null;
  realFiles = null;
  save();
  changed();
}

export function setDemoStep(step: number) {
  if (!session) return;
  session.step = step;
  save();
}

export function setDemoForm(answers: Record<string, unknown>, formId = '') {
  if (!session) return;
  session.form = answers;
  if (formId) session.forms = { ...(session.forms ?? {}), [formId]: answers };
  save();
}

export function setDemoFolded(folded: boolean) {
  if (!session) return;
  session.folded = folded;
  save();
}

// ---- Addresses of pages only a tour had --------------------------------------------
// On the website each page has an address. A page that exists only in this tab isn't on the server,
// so reloading it, or coming back to it after the tour, gets the server's "page isn't here". The
// addresses are kept for the tab (0.83.0); Core's missing page sends them to the space's home page,
// where a tour still running opens its step again.
const PAGES_KEY = 'slate-viewer.tour-pages';

function tourPages(): string[] {
  try { return JSON.parse(sessionStorage.getItem(PAGES_KEY) ?? '[]') as string[]; } catch { return []; }
}

const samePath = (a: string, b: string) => {
  const d = (x: string) => { try { return decodeURIComponent(x); } catch { return x; } };
  return d(a) === d(b);
};

/** Notes that the page at this address (a location.pathname) existed only in the tour. */
export function rememberTourPage(pathname: string) {
  const pages = tourPages();
  if (pages.some(p => samePath(p, pathname))) return;
  try { sessionStorage.setItem(PAGES_KEY, JSON.stringify([...pages, pathname].slice(-50))); } catch { /* storage blocked */ }
}

/** Whether this address was a page only a tour had (and no running tour has it now). */
export function wasTourPage(pathname: string, rel: string | null): boolean {
  if (rel && staged(rel)) return false;
  return tourPages().some(p => samePath(p, pathname));
}

/** Called after staged files change, so the app reads again. */
export function onDemoChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function changed() { for (const l of listeners) l(); }

const trimRoot = (root: string) => root.replace(/\\/g, '/').replace(/\/+$/, '');

/** `path` relative to the tour's space, or null when no tour runs there. */
function relative(path: string): string | null {
  if (!session) return null;
  const p = path.replace(/\\/g, '/');
  const base = session.root + '/';
  return p.toLowerCase().startsWith(base.toLowerCase()) ? p.slice(base.length) : null;
}

const full = (rel: string) => `${session!.root}/${rel}`;

function staged(rel: string): StagedFile | undefined {
  if (!session) return undefined;
  const key = Object.keys(session.files).find(k => k.toLowerCase() === rel.toLowerCase());
  return key === undefined ? undefined : session.files[key];
}

/** Whether a tour runs in the space at `root`. */
export function demoActiveIn(root: string | null): boolean {
  return !!session && !!root && trimRoot(root).toLowerCase() === session.root.toLowerCase();
}

// ---- Staging -----------------------------------------------------------------------

let original: Backend | null = null;
/** The space's own files (lower case, relative), from its last listing: tells a staged-only file apart (0.81.0). */
let realFiles: Set<string> | null = null;

/** A file that exists only in this tab: staged by the tour, not in the space. Unknown (false) before a listing. */
function stagedOnly(rel: string): boolean {
  const s = staged(rel);
  return !!s && !('removed' in s) && !!realFiles && !realFiles.has(rel.toLowerCase());
}

/** Whether the open page `rel` exists only in this tab (Exit must leave it, not read it again). */
export function demoStagedOnly(rel: string | null): boolean { return !!rel && stagedOnly(rel); }

/** A folder that exists only in this tab: it holds staged files and none of the space's own. */
function stagedFolder(dir: string): boolean {
  if (!session || !realFiles) return false;
  const prefix = dir ? dir.toLowerCase() + '/' : '';
  if (!prefix) return false;
  for (const f of realFiles) if (f.startsWith(prefix)) return false;
  return Object.entries(session.files).some(([rel, s]) => !('removed' in s) && rel.toLowerCase().startsWith(prefix));
}

/** The file's text as the visitor sees it now (staged, or from the space). */
export async function demoRead(rel: string): Promise<string> {
  const s = staged(rel);
  if (s && 'removed' in s) throw new Error(`${rel} is not in this space.`);
  if (s) return s.text;
  return (await original!.files.read(full(rel))).text;
}

export function stageText(rel: string, text: string) {
  if (!session) return;
  session.files[rel] = { text };
  save();
}

export function stageRemove(rel: string) {
  if (!session) return;
  session.files[rel] = { removed: true };
  save();
}

/** Tells the app to read the staged files again. */
export function demoChanged() { changed(); }

// ---- The backend, read through the overlay -------------------------------------------

/**
 * Wraps `backend` in place so every read in a tour's space goes through the overlay. Outside a
 * tour, and in any other space, every call goes straight through.
 */
export function installDemoOverlay(backend: Backend) {
  if (original) return;
  original = { ...backend, files: { ...backend.files }, sync: { ...backend.sync } } as Backend;
  const files = original.files;
  const sync = original.sync;

  backend.files.read = async (path: string): Promise<LoadedDocument> => {
    const rel = relative(path);
    const s = rel === null ? undefined : staged(rel);
    // A folder made by the tour has no settings of its own: don't ask the server (0.81.0).
    if (!s && rel !== null && /(^|\/)\.metatrash\.json$/i.test(rel) && stagedFolder(rel.replace(/\/?[^/]*$/, ''))) {
      throw Object.assign(new Error(`${rel} is not in this space.`), { status: 404 });
    }
    if (!s) return files.read(path);
    if ('removed' in s) throw Object.assign(new Error(`${rel} is not in this space.`), { status: 404 });
    return { path, text: s.text, hasBom: false };
  };

  backend.files.write = async (path: string, text: string, hasBom: boolean) => {
    const rel = relative(path);
    // In a tour nothing is saved to the space: an edit to a staged file stays staged.
    if (rel !== null && staged(rel)) { stageText(rel, text); return; }
    return files.write(path, text, hasBom);
  };

  backend.files.list = async (root, hidden, only) => {
    const listing = await files.list(root, hidden, only);
    if (!session || trimRoot(root).toLowerCase() !== session.root.toLowerCase()) return listing;
    const prefix = only?.prefix ?? '';
    if (!prefix) realFiles = new Set(listing.files.map(f => f.replace(/\\/g, '/').toLowerCase()));
    const names = new Map(listing.files.map(f => [f.toLowerCase(), f]));
    for (const [rel, s] of Object.entries(session.files)) {
      if (prefix && !rel.toLowerCase().startsWith(prefix.toLowerCase())) continue;
      // Listings name files relative to the folder they list.
      if ('removed' in s) names.delete(rel.toLowerCase());
      else if (!names.has(rel.toLowerCase())) names.set(rel.toLowerCase(), rel);
    }
    return { ...listing, files: [...names.values()].sort((a, b) => a.localeCompare(b)) };
  };

  if (sync.query) {
    const query = sync.query;
    backend.sync.query = async (dashboard: string, q: CardQuery): Promise<CardQueryResult> => {
      const rel = relative(dashboard);
      if (rel === null || q.sql || !q.source || !session || !Object.keys(session.files).length) return query(dashboard, q);
      const source = resolveSource(rel, q.source);
      // A card on a page that exists only in this tab is answered here too: the server doesn't know the page (0.81.0).
      const touched = stagedOnly(rel) || Object.keys(session.files).some(f => touches(source, f));
      if (!touched) return query(dashboard, q);
      return runQuery(await readSource(source), q, '');
    };
  }

  // A page that exists only in this tab has no saved versions: don't ask the server (0.81.0).
  // A staged change to one of the space's files keeps its real history.
  backend.sync.history = async (file: string, limit: number, offset: number) => {
    const rel = relative(file);
    if (rel !== null && stagedOnly(rel)) return { space: '', folder: '', id: '', entries: [], nextOffset: null };
    return sync.history(file, limit, offset);
  };

  backend.sync.submit = async (file, answers, version, resends): Promise<SubmitResult> => {
    const rel = relative(file);
    if (rel === null) return sync.submit(file, answers, version, resends);
    return { ok: true, receipt: await fileStagedCopy(rel, answers as Record<string, unknown>) };
  };
}

function touches(source: { path: string; kind: QuerySource['kind'] }, rel: string): boolean {
  const f = rel.toLowerCase();
  const p = source.path.toLowerCase();
  if (source.kind === 'csv') return f === p;
  if (source.kind === 'files') return matchPattern(source.path, rel);
  return f.startsWith(p) && !f.slice(p.length).includes('/');
}

// The cards of one page often read the same folder: one listing serves them for a few seconds (0.81.0).
const listings = new Map<string, { at: number; files: Promise<{ files: string[] }> }>();
function listFolder(root: string, prefix: string): Promise<{ files: string[] }> {
  const key = `${root}\u0000${prefix}`.toLowerCase();
  const hit = listings.get(key);
  if (hit && Date.now() - hit.at < 4000) return hit.files;
  const files = original!.files.list(root, true, { prefix, limit: 5000 });
  listings.set(key, { at: Date.now(), files });
  files.catch(() => listings.delete(key));
  return files;
}

const spaceTexts = new Map<string, { at: number; text: Promise<string> }>();
/** A source file's text: staged, or the space's (kept for two minutes). */
function sourceText(rel: string): Promise<string> {
  if (staged(rel)) return demoRead(rel);
  const key = `${session!.root}/${rel}`.toLowerCase();
  const hit = spaceTexts.get(key);
  if (hit && Date.now() - hit.at < 120_000) return hit.text;
  const text = demoRead(rel);
  spaceTexts.set(key, { at: Date.now(), text });
  text.catch(() => spaceTexts.delete(key));
  return text;
}

async function readSource(source: { path: string; kind: QuerySource['kind'] }): Promise<QuerySource> {
  if (source.kind === 'csv') return csvSource(await demoRead(source.path), source.path);
  const root = session!.root;
  const prefix = source.kind === 'folder' ? source.path : source.path.slice(0, Math.max(0, source.path.search(/[^/]*[*?]/)));
  const listing = await listFolder(root, prefix);
  const rels = new Set<string>();
  for (const f of listing.files) rels.add(f.replace(/\\/g, '/'));
  for (const [rel, s] of Object.entries(session!.files)) {
    if ('removed' in s) for (const r of [...rels]) { if (r.toLowerCase() === rel.toLowerCase()) rels.delete(r); }
    else rels.add(rel);
  }
  const chosen = [...rels].filter(r => {
    const name = r.slice(r.lastIndexOf('/') + 1);
    if (source.kind === 'files') return matchPattern(source.path, r) && name.toLowerCase() !== 'agents.md' && !r.split('/').some(s => s.startsWith('.'));
    return touches(source, r) && name.toLowerCase().endsWith('.md') && name.toLowerCase() !== 'agents.md' && !name.startsWith('.');
  });
  // Four reads at a time, and the space's own files remembered for two minutes: a card answered in the
  // browser read every file of its folder on every page, which the site's rate limit refused (0.81.0).
  const texts: ({ path: string; text: string } | null)[] = new Array(chosen.length).fill(null);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, chosen.length) }, async () => {
    while (next < chosen.length) {
      const i = next++;
      try { texts[i] = { path: chosen[i], text: await sourceText(chosen[i]) }; } catch { texts[i] = null; }
    }
  }));
  return markdownSource(texts.filter((t): t is { path: string; text: string } => !!t), source.kind);
}

/** A form sent during a tour: its copy is filed in the overlay where the form files it. */
async function fileStagedCopy(rel: string, answers: Record<string, unknown>): Promise<Receipt> {
  const template = await demoRead(rel);
  const keys = frontMatterKeys(template) ?? {};
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 13) + 'Z';
  const formId = keys.form || 'form';
  const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
  let target = (keys.submitTo || '').trim();
  target = clean(target.startsWith('/') ? target.slice(1) : (dir ? `${dir}/${target}` : target));
  const name = `${formId}-tour-${stamp}.md`;
  const path = target ? `${target}/${name}` : name;
  const id = Math.random().toString(16).slice(2, 10);
  const lines = ['---', `form: ${formId}`, `title: ${JSON.stringify(keys.title || formId)}`, `template: ${JSON.stringify(rel)}`, `submission: ${id}`,
    'submittedBy: "tour"', `submittedAt: ${now.toISOString().slice(0, 19)}Z`, 'status: complete', 'answers:'];
  for (const [k, v] of Object.entries(answers)) lines.push(`  ${k}: ${JSON.stringify(Array.isArray(v) ? v : String(v ?? ''))}`);
  lines.push('---');
  for (const [k, v] of Object.entries(answers)) lines.push('', `${k}: **${Array.isArray(v) ? v.join(', ') : String(v ?? '')}**`);
  const text = lines.join('\n') + '\n';
  stageText(path, text);
  setDemoForm(answers, formId);
  return { id, form: formId, title: keys.title || formId, template: rel, revision: '', target: path, submittedAt: now.toISOString(), status: 'submitted', text, answers: answers as Receipt['answers'] };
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
