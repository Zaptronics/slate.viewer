// The Backend for metatrash.com: the site API (/api/v1/site/, Metatrash 0.72.0) with the
// session cookie. A "folder" is a space, named by the path its website pages use
// (/spaces/owner/slug or /spaces/public), so the components keep joining paths as on the desktop.
// There is no mtsync here: the sync calls answer as if the open space were always in sync,
// which lets the space features (read-only spaces, history, policies, forms) light up.

import type { MenuEntry } from '../menu';
import type { HistoryEntry, HistoryPage } from '../history';
import type { AccountReceipt, AccountTodo, Receipt, SubmitRefusal, SubmitResult } from '../forms';
import type { Policies, ReaderReport } from '../policies';
import type { FolderDescription, SpaceRow, VirtualFile } from '../space';
import type { ActivityResult, ConvertStatus } from '../activity';
import { exportName } from '../pandoc';
import { isMarkdownName, isSettingsFile, settingsFolder, withOwnExtension, type SearchMatch } from '../types';
import type { CardQueryResult, NoticeStatus } from '../cards';
import { keptListing, type Listed, type ListQuery } from './listing';
import { historyHidden } from '../publicView';
import type { VaultImportPart } from '../vaultZip';
import type { VaultReport } from '../vaultReport';
import type { SlatePropertyInfo } from '../../../public/slate/slate-editor';
import type { Backend, BackendEvents, FileFilter, FolderListing, ListOnly, MessageOptions, Unlisten, WorkingFile, WorkingFiles, LiveFiles, LiveState, FoundFile, LinksInfo, TagCount, DeletedList, GraphInfo } from './types';
import { createPoller, retryAfterMilliseconds } from './polling';
import { brand } from '$edition';

const API = '/api/v1/site';
const SPACES = '/spaces/';
const POLL_MS = 5000;

interface SiteSession { signedIn: boolean; account?: string; email?: string; csrf?: string; needsUsername?: boolean; spaces: { space: string; name: string; owner: string; access: string; web?: boolean }[] }

let session: Promise<SiteSession> | null = null;
function siteSession(): Promise<SiteSession> {
  session ??= call<SiteSession>('GET', `${API}/session`).catch(error => { session = null; throw error; });
  return session;
}

/** The space and the path inside it for a full path such as /spaces/owner/slug/notes/a.md. */
function locate(path: string): { space: string; root: string; rel: string } {
  if (!path.startsWith(SPACES)) throw new Error(`${path} is not in a space.`);
  const parts = path.slice(SPACES.length).split('/');
  const owned = parts[0] !== 'public';
  const space = owned ? `${parts[0]}/${parts[1] ?? ''}` : 'public';
  const rest = parts.slice(owned ? 2 : 1).join('/');
  return { space, root: SPACES + space, rel: rest };
}

class SiteError extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly detail?: SubmitRefusal, readonly retryAfterMs = 0) { super(message); }
}

async function call<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== 'GET') {
    const { csrf } = await siteSession();
    if (csrf) headers['X-Metatrash-CSRF'] = csrf;
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin', signal });
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const error = (data as { error?: SubmitRefusal } | null)?.error;
    throw new SiteError(error?.message ?? `The site answered ${res.status}.`, res.status, error?.code ?? '', error,
      retryAfterMilliseconds(res.headers.get('Retry-After')));
  }
  return data as T;
}

/** An account-wide forms call (Metatrash 0.95.22): null signed out or from an older server. */
async function accountCall<T>(ask: () => Promise<T>): Promise<T | null> {
  // Signed out there is no account to ask about (Viewer 0.47.1): skip the
  // request, so a signed-out visit doesn't show a 401 in the console.
  try {
    if (!(await siteSession()).signedIn) return null;
  } catch {
    // The session can't be read just now: ask anyway, as before.
  }
  try {
    return await ask();
  } catch (error) {
    if (error instanceof SiteError && (error.status === 401 || error.status === 404)) return null;
    throw error;
  }
}

const spaceUrl = (space: string, resource: string, query: Record<string, string | number | undefined> = {}) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined) q.set(k, String(v));
  const s = q.toString();
  return `${API}/spaces/${space}/${resource}${s ? `?${s}` : ''}`;
};

// The space state each file was last read or written at, for ifInState: a save then
// fails only when that file changed on the server meanwhile.
const fileStates = new Map<string, string>();
const fileIds = new Map<string, string>();
/** Files whose links a move rewrote since they were read (0.68.1): their next move starts from the space as it is. */
const relinked = new Set<string>();

interface ReadResult { state: string; file: { id: string; path: string; text: string } }
interface ListedVirtual { sha256: string; size: number; type: string; textSha256?: string; source?: string; refresh?: string }
interface ListResult { state: string; files: { path: string; virtual?: ListedVirtual; sort?: string }[]; nextCursor: string | null; removed?: string[];
  /** false: a visitor of a space shared on the web, which keeps its History to its members (Metatrash 0.121.0). */
  history?: boolean }

/** Folders that chose their order (sort on their .metatrash.json, Metatrash 0.101.0), from the last full listing of each root. */
const listedSorts = new Map<string, FolderDescription[]>();

/** The virtual files (pictures, PDFs…) the last listing of each folder found, for `sync.virtual`
 *  (0.41.1): the space's list says which files they are, as `mtsync virtual` does on the desktop.
 *  Without them Files greyed out an uploaded picture and opened it as an empty note. */
const listedVirtual = new Map<string, VirtualFile[]>();
/** The record pointers the last listing of each folder found: path -> record ID (Collumii workflows, 0.54.0). */
const listedRecords = new Map<string, Record<string, string>>();
interface Mutation { newState: string; file: { id: string; path: string } }

async function readFile(path: string): Promise<ReadResult> {
  const { space, rel } = locate(path);
  const out = await call<ReadResult>('GET', spaceUrl(space, 'file', { path: rel }));
  fileStates.set(path, out.state);
  fileIds.set(path, out.file.id);
  relinked.delete(path);
  return out;
}

async function stateFor(path: string): Promise<string> {
  const known = fileStates.get(path);
  if (known) return known;
  const { space } = locate(path);
  return (await call<ListResult>('GET', spaceUrl(space, 'files', { limit: 1 }))).state;
}

/**
 * A new file whose name is taken (0.45.0): said plainly, not as a save conflict. `name` is
 * 'FileExists' so callers can tell; showError shows only the message.
 */
function fileExists(rel: string): Error {
  const slash = rel.lastIndexOf('/');
  const where = slash < 0 ? 'the top of this space' : `${rel.slice(0, slash)}/`;
  const error = new Error(`A file called ${rel.slice(slash + 1)} already exists in ${where}. Choose another name.`);
  error.name = 'FileExists';
  return error;
}

/** Saves, creating the file if need be; a file changed on the server meanwhile is refused. */
async function writeFile(path: string, text: string, createOnly = false): Promise<Mutation> {
  const { space, rel } = locate(path);
  const body: Record<string, unknown> = { text, ifInState: await stateFor(path), strict: false };
  if (createOnly) body.createOnly = true;
  try {
    const out = await call<Mutation>('PUT', spaceUrl(space, 'file', { path: rel }), body);
    fileStates.set(path, out.newState);
    fileIds.set(path, out.file.id);
    return out;
  } catch (error) {
    if (createOnly && error instanceof SiteError && error.code === 'destination_exists') throw fileExists(rel);
    if (error instanceof SiteError && error.status === 409) {
      // App.svelte asks what to do, with the server's version (read again, so the state is fresh).
      const conflict = new Error(`${rel} changed on the server while you were editing.`);
      conflict.name = 'SaveConflict';
      throw conflict;
    }
    throw error;
  }
}

// ---- Working files: unsaved changes kept on the server (Metatrash 0.119.0) ----------

interface WorkingRow { space: string; path: string; mode: 'autosave' | 'draft'; pending: boolean; conflict?: boolean; note?: string; updatedAt: string; unavailable?: boolean; baseState?: string; baseText?: string; text?: string; newState?: string }

function workingUnavailable(): Error {
  const error = new Error('Unsaved changes are not kept on this server.');
  error.name = 'WorkingUnavailable';
  return error;
}

/** Calls a working-files route; a server without them (404 on the route itself) is WorkingUnavailable. */
async function workingCall<T>(method: string, url: string, body?: unknown, keepalive = false): Promise<T> {
  try {
    if (keepalive) {
      // The page is going away: fetch with keepalive outlives it (a body up to 64 KB).
      const { csrf } = await siteSession();
      const res = await fetch(url, { method, keepalive: true, credentials: 'same-origin', body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-Metatrash-CSRF': csrf } : {}) } });
      if (!res.ok) throw new SiteError(`The site answered ${res.status}.`, res.status, '');
      return null as T;
    }
    return await call<T>(method, url, body);
  } catch (error) {
    // working_unavailable: the table isn't there yet. A server older than 0.119.0 has no route,
    // which list() (asked first) hears as any 404.
    if (error instanceof SiteError && error.status === 404 && (error.code === 'working_unavailable' || url.endsWith('/working'))) throw workingUnavailable();
    throw error;
  }
}

function workingFile(row: WorkingRow): WorkingFile {
  const path = SPACES + row.space + '/' + row.path;
  return { path, mode: row.mode, pending: row.pending, conflict: row.conflict, note: row.note, updatedAt: row.updatedAt,
    unavailable: row.unavailable, baseText: row.baseText, text: row.text };
}

const working: WorkingFiles = {
  list: async () => {
    // Nobody signed in (a public page, 0.84.0): nothing is kept, and asking only put a 401 in the
    // console. The session is the one the page already asked for; the caller hears a 401 as before.
    if (!(await siteSession().catch(() => null))?.signedIn) throw Object.assign(new Error('Not signed in.'), { status: 401 });
    return (await workingCall<{ files: WorkingRow[] }>('GET', `${API}/working`)).files.map(workingFile);
  },
  get: async path => {
    const { space, rel } = locate(path);
    const row = await workingCall<WorkingRow>('GET', spaceUrl(space, 'working', { path: rel }));
    if (!row.pending) return null;
    // Saving compares against what these changes are based on, not the file as it is now.
    if (row.baseState) fileStates.set(path, row.baseState);
    return workingFile(row);
  },
  put: async (path, text, mode, fresh) => {
    const { space, rel } = locate(path);
    const body = { text, mode, ifInState: await stateFor(path), fresh };
    const url = spaceUrl(space, 'working', { path: rel });
    // While the page is being left, a small save still goes out.
    if (leavingPage && text.length < 60_000) {
      await workingCall('PUT', url, body, true);
      return { path, mode, pending: true, updatedAt: new Date().toISOString() };
    }
    return workingFile(await workingCall<WorkingRow>('PUT', url, body));
  },
  commit: async path => {
    const { space, rel } = locate(path);
    try {
      const out = await workingCall<WorkingRow>('POST', spaceUrl(space, 'working', { path: rel }), { commit: true });
      if (out.newState) fileStates.set(path, out.newState);
    } catch (error) {
      if (error instanceof SiteError && error.status === 409) {
        const conflict = new Error(`${rel} changed on the server while you were editing.`);
        conflict.name = 'SaveConflict';
        throw conflict;
      }
      throw error;
    }
  },
  discard: async path => {
    const { space, rel } = locate(path);
    await workingCall('DELETE', `${API}/working?${new URLSearchParams({ space, path: rel })}`);
  },
};

// ---- Live editing: one shared copy per file (Metatrash 0.123.0) ------------------------

function namedError(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

async function liveCall<T>(method: string, url: string, body?: unknown, signal?: AbortSignal, keepalive = false): Promise<T> {
  try {
    if (keepalive) {
      const { csrf } = await siteSession();
      await fetch(url, { method, keepalive: true, credentials: 'same-origin', headers: csrf ? { 'X-Metatrash-CSRF': csrf } : {} });
      return null as T;
    }
    return await call<T>(method, url, body, signal);
  } catch (error) {
    if (error instanceof SiteError) {
      // A server older than 0.123.0 has no route; live_unavailable: the tables aren't there yet.
      if (error.status === 404 && (error.code === 'live_unavailable' || error.code === 'not_found' && !url.includes('version='))) throw namedError('LiveUnavailable', 'Live editing is not on for this server.');
      if (error.code === 'not_live') throw namedError('NotLive', error.message);
      if (error.code === 'version_mismatch') throw namedError('VersionMismatch', error.message);
      if (error.status === 410) throw namedError('Resync', error.message);
    }
    throw error;
  }
}

const liveUrl = (path: string, query: Record<string, string | number> = {}) => {
  const { space, rel } = locate(path);
  return spaceUrl(space, 'live', { path: rel, ...query });
};

const live: LiveFiles = {
  join: async path => {
    const out = await liveCall<LiveState>('GET', liveUrl(path));
    // A save after live editing compares with what the live text is based on.
    if (out.baseState) fileStates.set(path, out.baseState);
    return out;
  },
  pull: (path, client, version, seen, signal) => liveCall<LiveState>('GET', liveUrl(path, { client, version, seen }), undefined, signal),
  push: (path, client, version, changes, cursor) => liveCall<LiveState>('POST', liveUrl(path), { clientID: client, version, changes, ...(cursor ? { cursor } : {}) }),
  cursor: async (path, client, cursor) => { await liveCall('POST', liveUrl(path), { clientID: client, cursor }); },
  commit: async path => {
    const out = await liveCall<LiveState>('POST', liveUrl(path), { commit: true });
    if (out.baseState) fileStates.set(path, out.baseState);
    return out;
  },
  resolve: (path, choice) => liveCall<LiveState>('POST', liveUrl(path), { resolve: choice }),
  leave: async (path, client) => { await liveCall('DELETE', liveUrl(path, { client }), undefined, undefined, true); },
};

/** True once the page is being left (pagehide), so a last save uses fetch keepalive. */
let leavingPage = false;
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { leavingPage = true; });
  window.addEventListener('pageshow', () => { leavingPage = false; });
}

// ---- Watching: polls `files?since=` while the page is visible -----------------------

const listeners = new Map<keyof BackendEvents, Set<(payload: never) => void>>();
function emit<K extends keyof BackendEvents>(event: K, payload?: BackendEvents[K]) {
  for (const fn of listeners.get(event) ?? []) fn(payload as never);
}

let watchedRoot: string | null = null;
let watchedState: string | null = null;
let watchedDoc: string | null = null;
let watchGeneration = 0;
let watchListening = false;
// The server holds a list asked with after=<state> until the space moves or about 25 seconds
// pass (Metatrash 0.34.0, as Metatrash Sync does), so the site asks again almost at once and
// hears of a change as it happens, instead of asking every few seconds for nothing (0.56.1).
const WAIT_AGAIN_MS = 500;
/** The request may be held this long; past it the poller gives up on it and asks again. */
const WAIT_TIMEOUT_MS = 40_000;
const watcher = createPoller(poll, { intervalMs: WAIT_AGAIN_MS, timeoutMs: WAIT_TIMEOUT_MS });

function watchAvailable() {
  return !!watchedRoot && document.visibilityState === 'visible' && navigator.onLine !== false;
}

function updateWatchAvailability() {
  if (watchAvailable()) watcher.resume(); else watcher.pause();
}

function pauseWatch() { watcher.pause(); }

function watchLifecycle(listen: boolean) {
  if (listen === watchListening) return;
  watchListening = listen;
  const method = listen ? 'addEventListener' : 'removeEventListener';
  document[method]('visibilitychange', updateWatchAvailability);
  window[method]('online', updateWatchAvailability);
  window[method]('offline', updateWatchAvailability);
  window[method]('pagehide', pauseWatch);
  window[method]('pageshow', updateWatchAvailability);
}

async function poll(signal: AbortSignal) {
  if (!watchAvailable() || !watchedRoot) return;
  const root = watchedRoot;
  const generation = watchGeneration;
  const state = watchedState;
  const { space } = locate(root);
  const asked = performance.now();
  let out: ListResult & { retryAfterSeconds?: number };
  try {
    out = await call<ListResult & { retryAfterSeconds?: number }>('GET', spaceUrl(space, 'files', state ? { since: state, after: state } : { limit: 1 }), undefined, signal);
  } catch (error) {
    // The state this page knew is gone (0.91.0): the space's history was wiped or reset. Start
    // again from the space as it is now, and let the page read it again.
    if (state && error instanceof SiteError && error.status === 404 && root === watchedRoot && generation === watchGeneration && state === watchedState) {
      watchedState = null;
      fileStates.clear();
      emit('folder-changed');
      if (watchedDoc) emit('document-changed');
      return;
    }
    throw error;
  }
  if (signal.aborted || root !== watchedRoot || generation !== watchGeneration || state !== watchedState) return;
  // Nothing changed and the server didn't wait (it is holding as many as it may, or something on
  // the way doesn't hold requests): back off like a failure, to the old pace or slower.
  const unchanged = !!state && out.state === state && !out.files.length && !(out.removed ?? []).length;
  if (unchanged && (out.retryAfterSeconds || performance.now() - asked < 2000)) {
    throw new SiteError('The space was not watched this time.', 200, 'not_held', undefined, Math.max(POLL_MS, (out.retryAfterSeconds ?? 0) * 1000));
  }
  watchedState = out.state;
  if (!state) return; // Initial baseline; the normal file listing supplies UI data.
  const changed = [...out.files.map(f => f.path), ...(out.removed ?? [])];
  if (!changed.length) return;
  emit('folder-changed');
  if (watchedDoc && changed.some(p => `${root}/${p}` === watchedDoc)) emit('document-changed');
}

// ---- In-page dialogs (the site has no native ones) ---------------------------------

function dialog(text: string, options: MessageOptions = {}, input?: string): Promise<string | null> {
  return new Promise(resolve => {
    const back = document.createElement('div');
    back.className = 'web-dialog-backdrop';
    const box = document.createElement('div');
    box.className = `web-dialog ${options.kind ?? 'info'}`;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    if (options.title) {
      const h = document.createElement('h2');
      // The app's messages are titled with its name; here it is the site's.
      h.textContent = options.title === 'Slate Viewer' ? brand.name : options.title;
      box.append(h);
    }
    for (const para of text.split('\n\n')) {
      const p = document.createElement('p');
      p.textContent = para;
      box.append(p);
    }
    let field: HTMLInputElement | null = null;
    if (input !== undefined) {
      field = document.createElement('input');
      field.value = input;
      box.append(field);
    }
    const row = document.createElement('div');
    row.className = 'buttons';
    const b = options.buttons;
    const labels: [string, string | null][] = !b ? [['OK', 'OK']]
      : 'yes' in b ? [[b.yes, b.yes], [b.no, b.no], ...(b.other ? [[b.other, b.other] as [string, string]] : []), ...(b.cancel ? [[b.cancel, b.cancel] as [string, string]] : [])]
      : [[b.ok, b.ok], ...(b.cancel ? [[b.cancel, b.cancel] as [string, string]] : [])];
    if (input !== undefined && !b) labels.push(['Cancel', null]);
    const done = (value: string | null) => {
      back.remove();
      document.removeEventListener('keydown', onKey, true);
      resolve(value);
    };
    const cancelValue = labels.length > 1 ? labels[labels.length - 1][1] : labels[0][1];
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); done(input !== undefined ? null : cancelValue); }
      if (event.key === 'Enter' && field && document.activeElement === field) { event.preventDefault(); done(field.value); }
    };
    labels.forEach(([label, value], i) => {
      const button = document.createElement('button');
      button.textContent = label;
      if (i === 0) button.className = 'primary';
      button.onclick = () => done(value === null ? null : field && i === 0 ? field.value : value);
      row.append(button);
    });
    box.append(row);
    back.append(box);
    document.body.append(back);
    document.addEventListener('keydown', onKey, true);
    (field ?? row.querySelector('button'))?.focus();
  });
}

function refusal(error: unknown): SubmitRefusal {
  if (error instanceof SiteError && error.detail) return error.detail;
  return { code: '', message: String((error as Error).message) };
}

/** What a space keeps in one file (a virtual file), and the uploads that become ordinary text files. */
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const TEXT_UPLOAD = /\.(md|markdown|txt)$/i;

const notOnTheSite = (what: string) => Promise.reject(new Error(`${what} isn't available on the website.`));

/**
 * A narrow list (folder Properties): only files under `only.prefix`, at most `only.limit`, asked of
 * the server with prefix= so a large space isn't fetched 100 files at a time. It leaves the open
 * space's watch baseline and virtual-file list alone.
 */
/**
 * What a listing shows without View > Show Hidden Files: no name starting with a dot (.metatrash.json)
 * and no folder's AGENTS.md. `emptyFolders` are the folders left holding only hidden files, such as a
 * folder just made here, so they still show.
 */
function shownListing(files: string[], hidden: boolean): { files: string[]; emptyFolders: string[] } {
  if (hidden) return { files, emptyFolders: [] };
  const dotted = (f: string) => f.split('/').some(part => part.startsWith('.'));
  const isHidden = (f: string) => dotted(f) || f.slice(f.lastIndexOf('/') + 1).toLowerCase() === 'agents.md';
  const foldersOf = (f: string) => {
    const parts = f.split('/');
    return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join('/'));
  };
  const shown = files.filter(f => !isHidden(f));
  const withShown = new Set(shown.flatMap(foldersOf));
  const emptyFolders = [...new Set(files.flatMap(foldersOf))].filter(d => !withShown.has(d) && !dotted(d)).sort();
  return { files: shown, emptyFolders };
}

/** The AGENTS.md a folder made on the website starts with (the server adds its .metatrash.json). */
const FOLDER_AGENTS_STARTER = '# Agent instructions\n\nNothing written here yet. Agents may describe what this folder holds and how to work in it.\n';

async function listOnly(root: string, hidden: boolean, only: ListOnly): Promise<FolderListing> {
  const { space } = locate(root);
  const limit = only.limit ?? Infinity;
  const files: string[] = [];
  let cursor: string | undefined;
  let truncated = false;
  for (let page = 0; ; page++) {
    const out = await call<ListResult>('GET', spaceUrl(space, 'files', { prefix: only.prefix || undefined, limit: Math.min(100, Math.max(1, limit - files.length)), cursor }));
    files.push(...out.files.map(f => f.path));
    if (!out.nextCursor) break;
    if (files.length >= limit || page >= 99) { truncated = true; break; }
    cursor = out.nextCursor;
  }
  return { ...shownListing(files, hidden), truncated };
}

// ---- The open space's file list, kept between refreshes (0.52.0; see listing.ts) ----

const listed = new Map<string, Listed>();
const askList = (space: string) => async (query: ListQuery) => {
  const out = await call<ListResult>('GET', spaceUrl(space, 'files', query));
  // The open space says whether its History is offered; the Private space listed beside it never hides it.
  if (!space.endsWith('/private')) historyHidden.set(out.history === false);
  return out;
};
const listTooLong = (error: unknown) => error instanceof SiteError && error.status === 400 && /limit/i.test(error.message);
const listPages = { size: 1000 };

/** A Private space's root: /spaces/<username>/private (Metatrash 0.108.0 keeps that name for it). */
const isPrivateRoot = (root: string) => /^\/spaces\/[^/]+\/private$/.test(root);

async function listedFiles(root: string): Promise<Listed> {
  const { space } = locate(root);
  const listing = await keptListing(askList(space), listed.get(root), listPages, listTooLong);
  // Keep only the open space's list (or this one, before its watch starts), and the Private
  // space's (username/private), listed beside it (0.55.0).
  for (const other of listed.keys()) if (other !== root && other !== watchedRoot && !isPrivateRoot(other)) listed.delete(other);
  listed.set(root, listing);
  return listing;
}

/**
 * The state to delete `path` as a folder from, or null when it is a file (or nothing). The open
 * space's kept list says, when it has the path; otherwise one small list asks the server.
 */
async function folderAt(path: string): Promise<string | null> {
  const { space, root, rel } = locate(path);
  if (!rel) return null;
  const kept = listed.get(root);
  if (kept) {
    if (kept.files.has(rel)) return null;
    for (const p of kept.files.keys()) if (p.startsWith(rel + '/')) return kept.state;
  }
  const out = await call<ListResult>('GET', spaceUrl(space, 'files', { prefix: rel + '/', limit: 1 }));
  return out.files.length ? out.state : null;
}

export const backend: Backend = {
  capabilities: { kind: 'web', windows: false, menuBar: false, updates: false, syncService: false, fileManager: false },

  files: {
    read: async path => {
      const out = await readFile(path);
      return { path, text: out.file.text, hasBom: false };
    },
    write: async (path, text) => { await writeFile(path, text); },
    list: async (root, hidden, only) => {
      if (only) return listOnly(root, hidden, only);
      const generation = watchGeneration;
      const baseline = watchedState;
      const listing = await listedFiles(root);
      // A file-list refresh supplies the initial baseline only. Advancing an
      // established watch here could hide document edits from its next since=.
      if (root === watchedRoot && generation === watchGeneration && baseline === null && watchedState === null) watchedState = listing.state;
      const files: string[] = [];
      const virtual: VirtualFile[] = [];
      const sorts: FolderDescription[] = [];
      const records: Record<string, string> = {};
      for (const f of listing.files.values()) {
        files.push(f.path);
        if (f.record?.record) records[f.path] = f.record.record;
        if (f.sort && isSettingsFile(f.path)) {
          sorts.push({ folder: settingsFolder(f.path), purpose: null, children: {}, github: false, readOnly: {}, sort: f.sort });
        }
        if (!f.virtual) continue;
        const v = f.virtual;
        virtual.push({ path: f.path, file: `${root}/${f.path}`, type: v.type, size: v.size, sha256: v.sha256, text: !!v.textSha256, source: v.source || undefined, refresh: v.refresh || undefined });
      }
      const shown = shownListing(files, hidden);
      const visible = new Set(shown.files);
      listedVirtual.set(root, hidden ? virtual : virtual.filter(v => visible.has(v.path)));
      listedSorts.set(root, sorts);
      listedRecords.set(root, records);
      return { ...shown, truncated: listing.truncated };
    },
    // Files newest first (0.94.0, Metatrash 0.138.0): when what is directly in a folder last changed.
    times: async (root, folder) => {
      const { space } = locate(`${root}/x`);
      try {
        const answer = await call<{ times: Record<string, string> }>('GET', spaceUrl(space, 'times', { folder }));
        const out: Record<string, number> = {};
        for (const [p, when] of Object.entries(answer.times ?? {})) {
          const ms = Date.parse(when);
          if (!Number.isNaN(ms)) out[p] = ms;
        }
        return out;
      } catch (error) {
        if (error instanceof SiteError && (error.status === 404 || error.status === 405)) throw new Error('Sorting by date needs Metatrash 0.138.0 or later on this server.');
        throw error;
      }
    },
    search: async (root, query, _hidden, rank) => {
      const { space } = locate(root);
      if (rank) {
        // Best matches (Metatrash 0.97.0): files best first, each with its best lines.
        const out = await call<{ files: { path: string; lines: { line: number; text: string }[] }[]; truncated: boolean }>('GET',
          spaceUrl(space, 'search', { query, rank: 'true', limit: 50 }));
        const matches: SearchMatch[] = [];
        for (const f of out.files) {
          if (f.lines.length === 0) matches.push({ path: f.path, line: 0, text: '' });
          for (const { line, text } of f.lines) matches.push({ path: f.path, line, text });
        }
        return { matches, truncated: out.truncated };
      }
      const out = await call<{ matches: { path: string; line: number; text: string }[]; nextCursor?: string | null }>('GET',
        spaceUrl(space, 'search', { query, ignoreCase: 'true', limit: 200 }));
      return { matches: out.matches.map(({ path, line, text }) => ({ path, line, text })), truncated: out.matches.length >= 200 };
    },
    // A name with its own extension (.csv, .txt, any) or a leading dot keeps it as typed, and a
    // file that isn't Markdown starts empty (0.44.1); otherwise .md is added.
    createNote: async (folder, name, title) => {
      const path = `${folder}/${withOwnExtension(name)}`;
      await writeFile(path, isMarkdownName(path) ? `# ${title}\n` : '', true);
      return path;
    },
    createFromTemplate: async (folder, template, name, clock) => {
      const { space, root, rel } = locate(`${folder}/x`);
      const dir = rel.slice(0, -1);
      const body: Record<string, unknown> = { folder: dir, ifInState: await stateFor(`${folder}/x`), ...clock };
      if (template) body.template = locate(template).rel;
      if (name) body.name = name;
      try {
        const out = await call<Mutation>('POST', spaceUrl(space, 'from-template'), body);
        const path = `${root}/${out.file.path}`;
        fileStates.set(path, out.newState);
        fileIds.set(path, out.file.id);
        return path;
      } catch (error) {
        if (error instanceof SiteError && error.code === 'destination_exists') throw fileExists(dir + withOwnExtension(name));
        throw error;
      }
    },
    openToday: async (spaceRoot, folder, clock) => {
      const { space, root } = locate(`${spaceRoot}/x`);
      const out = await call<{ path: string; created: boolean; carried: number; newState?: string }>('POST', spaceUrl(space, 'today'), { folder, ...clock });
      const path = `${root}/${out.path}`;
      if (out.newState) fileStates.set(path, out.newState);
      return { path, created: out.created, carried: out.carried };
    },
    importVault: async (spaceRoot, folder, zip, progress) => {
      const { space } = locate(`${spaceRoot}/x`);
      const { csrf } = await siteSession();
      const url = spaceUrl(space, 'import', { folder });
      const { status, text } = await new Promise<{ status: number; text: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Content-Type', 'application/zip');
        if (csrf) xhr.setRequestHeader('X-Metatrash-CSRF', csrf);
        xhr.upload.onprogress = event => progress?.(event.loaded, event.lengthComputable ? event.total : zip.size);
        xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
        xhr.onerror = () => reject(new Error('The import was cut off. Check your connection and import the zip again: what already came in is kept and skipped.'));
        xhr.onabort = () => reject(new Error('The import was stopped.'));
        xhr.send(zip);
      });
      let data: (VaultImportPart & { error?: SubmitRefusal }) | null = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
      if (status === 404 || status === 405) throw new Error("This server can't import vaults: it needs Metatrash 0.131.0 or later.");
      if (status < 200 || status >= 300 || !data) throw new SiteError(data?.error?.message ?? `The site answered ${status}.`, status, data?.error?.code ?? '', data?.error ?? undefined);
      return data;
    },
    vaultReport: async (root, folder) => {
      const { space } = locate(`${root}/x`);
      try {
        return await call<VaultReport>('GET', spaceUrl(space, 'vault-report', { folder }));
      } catch (error) {
        if (error instanceof SiteError && error.status === 405) throw new Error("This server can't check vaults: it needs Metatrash 0.131.0 or later.");
        throw error;
      }
    },
    // A space has no empty folders: a new folder starts with its AGENTS.md (and the server adds
    // its .metatrash.json), both hidden, so the listing shows it as an empty folder.
    createFolder: async (parent, name) => {
      const path = `${parent}/${name}`;
      try {
        await writeFile(`${path}/AGENTS.md`, FOLDER_AGENTS_STARTER, true);
      } catch (error) {
        // Its AGENTS.md is there already: the folder exists.
        if (error instanceof Error && error.name === 'FileExists') {
          const { rel } = locate(path);
          const slash = rel.lastIndexOf('/');
          const named = new Error(`A folder called ${rel.slice(slash + 1)} already exists in ${slash < 0 ? 'the top of this space' : `${rel.slice(0, slash)}/`}. Choose another name.`);
          named.name = 'FileExists';
          throw named;
        }
        throw error;
      }
      return path;
    },
    // A folder moves as a whole (0.54.0, Metatrash 0.108.0): the same move, with its path.
    rename: async (from, to, updateLinks) => {
      const a = locate(from), b = locate(to);
      let out: Mutation & { folder?: { path: string }; links?: { updated?: string[] } };
      const spaceState = async () => (await call<ListResult>('GET', spaceUrl(a.space, 'files', { limit: 1 }))).state;
      const move = (state: string) => call<Mutation & { folder?: { path: string }; links?: { updated?: string[] } }>('POST', spaceUrl(a.space, 'move'),
        { from: a.rel, to: b.rel, ifInState: state, strict: false, ...(updateLinks ? { updateLinks: true } : {}) });
      try {
        try {
          out = await move(relinked.has(from) ? await spaceState() : await stateFor(from));
        } catch (error) {
          // A move keeps the file's text whatever it is, so a file that changed since this page read it
          // moves as it is now (0.96.0). Mostly the change was this person's own: autosave and live editing
          // write the open note to the space as they type, after the state this page holds for it, and
          // moving a note just edited was refused as "changed in the space".
          if (!(error instanceof SiteError && error.code === 'state_mismatch')) throw error;
          out = await move(await spaceState());
        }
      } catch (error) {
        if (error instanceof SiteError && error.status === 404 && await folderAt(from)) throw new Error('This server can\'t rename or move folders yet. Move the files in it instead.');
        if (error instanceof SiteError && error.code === 'state_mismatch') {
          // Changed in the space since this page read it (0.68.1): the server's "re-read it" means
          // nothing to a person, so say what happened; the next try goes from the space as it is.
          fileStates.delete(from);
          relinked.delete(from);
          const name = from.slice(from.lastIndexOf('/') + 1);
          throw new Error(`${name} changed in the space while this page had it open, so it was not moved. Try again to move it as it is now.`);
        }
        throw error;
      }
      fileStates.delete(from);
      for (const known of [...fileStates.keys()]) if (known.startsWith(from + '/')) fileStates.delete(known);
      if (!out.folder) fileStates.set(to, out.newState);
      // The files whose links the move rewrote changed in it too, after the state they were read
      // at, so moving one next was refused as stale (0.68.1). A move keeps their text, so the next
      // move of one goes from the space as it is now; a save still asks, as their text changed.
      relinked.delete(from);
      const prefix = from.slice(0, from.length - a.rel.length);
      for (const rel of out.links?.updated ?? []) if (prefix + rel !== to) relinked.add(prefix + rel);
    },
    // The links index (Metatrash 0.116.0): an older server answers 404, and the move just goes ahead.
    linkedFrom: async path => {
      const { space, rel } = locate(path);
      try {
        const out = await call<{ linkedFrom: { path: string }[] }>('GET', spaceUrl(space, 'links', { path: rel }));
        return out.linkedFrom.map(l => l.path);
      } catch {
        return null;
      }
    },
    // Finding (Metatrash 0.129.0): an older server answers 404 (unknown resource), which reads as null.
    find: async (root, query, near, hidden) => {
      const { space } = locate(`${root}/x`);
      const params: Record<string, string | number> = { query, limit: 30 };
      if (near) params.path = near;
      if (hidden) params.hidden = 'true';
      try {
        const out = await call<{ names: FoundFile[]; text: FoundFile[] }>('GET', spaceUrl(space, 'find', params));
        return { names: out.names ?? [], text: out.text ?? [] };
      } catch (error) {
        if (error instanceof SiteError && error.status === 404) return null;
        throw error;
      }
    },
    links: async (_root, path, unlinked) => {
      const { space, rel } = locate(path);
      try {
        const out = await call<LinksInfo>('GET', spaceUrl(space, 'links', unlinked ? { path: rel, unlinked: 'true' } : { path: rel }));
        return { linkedFrom: out.linkedFrom ?? [], outgoing: out.outgoing ?? [], unlinked: out.unlinked };
      } catch {
        return null;
      }
    },
    tags: async (root, hidden) => {
      const { space } = locate(`${root}/x`);
      try {
        const out = await call<{ tags: TagCount[] }>('GET', spaceUrl(space, 'tags', hidden ? { hidden: 'true' } : {}));
        return out.tags ?? [];
      } catch (error) {
        if (error instanceof SiteError && error.status === 404) return null;
        throw error;
      }
    },
    exportNote: async (_root, path, format, markdown) => {
      const { space, rel } = locate(path);
      const { csrf } = await siteSession();
      const res = await fetch(spaceUrl(space, 'export-note'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-Metatrash-CSRF': csrf } : {}) },
        body: JSON.stringify({ path: rel, format, markdown }),
      });
      if (!res.ok) {
        let error: SubmitRefusal | undefined;
        try { error = (await res.json())?.error; } catch { /* not JSON */ }
        if (res.status === 404 && error?.code === 'not_found') throw new SiteError('This server is too old to export notes. It needs Metatrash 0.143.0.', 404, 'export_unavailable');
        throw new SiteError(error?.message ?? `The site answered ${res.status}.`, res.status, error?.code ?? '', error);
      }
      const blob = await res.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = exportName(rel.split('/').pop() ?? 'Note', format);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      return 'saved';
    },
    graph: async (root, prefix, hidden) => {
      const { space, rel } = locate(`${root}/x`);
      const base = rel.slice(0, -1);
      const query: Record<string, string> = {};
      const folder = `${base}${prefix}`.replace(/^\/+|\/+$/g, '');
      if (folder) query.prefix = folder;
      if (hidden) query.hidden = 'true';
      try {
        const out = await call<GraphInfo>('GET', spaceUrl(space, 'graph', query));
        // Paths come back relative to the space; the Viewer's are relative to root.
        const strip = (p: string) => (base && p.startsWith(base) ? p.slice(base.length) : p);
        return {
          nodes: (out.nodes ?? []).map(n => (n.path ? { ...n, id: strip(n.id), path: strip(n.path) } : n)),
          edges: (out.edges ?? []).map(e => ({ ...e, from: e.from.startsWith('?') ? e.from : strip(e.from), to: e.to.startsWith('?') ? e.to : strip(e.to) })),
          truncated: out.truncated,
        };
      } catch (error) {
        if (error instanceof SiteError && error.status === 404) return null;
        throw error;
      }
    },
    duplicate: async path => {
      const { text } = (await readFile(path)).file;
      const dot = path.lastIndexOf('.');
      const base = dot > path.lastIndexOf('/') ? path.slice(0, dot) : path;
      const ext = dot > path.lastIndexOf('/') ? path.slice(dot) : '';
      for (let n = 1; n < 100; n++) {
        const copy = `${base}-copy${n > 1 ? `-${n}` : ''}${ext}`;
        try { await writeFile(copy, text, true); return copy; } catch (error) {
          const taken = (error instanceof Error && error.name === 'FileExists') || (error instanceof SiteError && error.status === 409);
          if (!taken) throw error;
        }
      }
      throw new Error('Could not find a free name for the copy.');
    },
    trash: async path => {
      const { space, rel } = locate(path);
      const folderState = await folderAt(path);
      if (folderState) {
        // A folder (0.53.0): all of it in one change (Metatrash 0.107.0). Before, the site asked
        // to delete a file of the folder's name and the server answered "File or revision not found".
        try {
          await call('DELETE', spaceUrl(space, 'folder', { path: rel }), { ifInState: folderState, strict: false });
        } catch (error) {
          // It has files (folderAt saw them), so a plain "not found" is a server older than 0.107.0.
          if (error instanceof SiteError && error.status === 404 && !error.message.startsWith('There is no folder')) throw new Error('This server can\'t delete folders yet. Delete the files in it instead.');
          throw error;
        }
        for (const known of [...fileStates.keys()]) if (known.startsWith(path + '/')) fileStates.delete(known);
        return;
      }
      await call('DELETE', spaceUrl(space, 'file', { path: rel }), { ifInState: await stateFor(path), strict: false });
      fileStates.delete(path);
    },
    // A conflict copy is an ordinary file in the space: deleting it on the site is a delete (0.51.0),
    // allowed only for a name Metatrash Sync gives its copies.
    deleteConflictCopy: async path => {
      if (!/\.conflict-\d{8}-\d{6}(\.[^./]+)?$/.test(path)) throw new Error(`${path.slice(path.lastIndexOf('/') + 1)} isn't a conflict copy.`);
      const { space, rel } = locate(path);
      await call('DELETE', spaceUrl(space, 'file', { path: rel }), { ifInState: await stateFor(path), strict: false });
      fileStates.delete(path);
    },
    saveAttachment: () => notOnTheSite('Adding pictures'),
    upload: async (path, file, progress) => {
      if (file.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name} is over 100 MB, the most a space keeps in one file.`);
      // A small Markdown or text file becomes an ordinary file, as if it was written here.
      if (TEXT_UPLOAD.test(path) && file.size <= 1 << 20) {
        const text = await file.text().then(t => (t.includes('\uFFFD') ? null : t));
        if (text !== null) {
          await writeFile(path, text.replace(/^\uFEFF/, ''), true);
          progress?.(file.size, file.size);
          return;
        }
      }
      const { space, rel } = locate(path);
      const { csrf } = await siteSession();
      const url = spaceUrl(space, 'content', { path: rel, ifInState: await stateFor(path) });
      // XMLHttpRequest, not fetch: only it reports how much of the body has gone.
      const { status, text } = await new Promise<{ status: number; text: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', url);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        if (csrf) xhr.setRequestHeader('X-Metatrash-CSRF', csrf);
        xhr.upload.onprogress = event => progress?.(event.loaded, event.lengthComputable ? event.total : file.size);
        xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
        xhr.onerror = () => reject(new Error('The upload was cut off. Check your connection and try again.'));
        xhr.onabort = () => reject(new Error('The upload was stopped.'));
        xhr.send(file);
      });
      let data: { newState?: string; error?: SubmitRefusal } | null = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
      if (status < 200 || status >= 300) throw new SiteError(data?.error?.message ?? `The site answered ${status}.`, status, data?.error?.code ?? '', data?.error ?? undefined);
      if (data?.newState) fileStates.set(path, data.newState);
    },
    // The site keeps no settings files locally; only each folder's chosen order comes with the listing.
    folderDescriptions: async root => listedSorts.get(root) ?? [],
    watchDocument: async path => { watchedDoc = path; },
    watchFolder: async root => {
      if (root) locate(root); // Validate before replacing the current watcher.
      watchGeneration++;
      watchedRoot = root;
      watchedState = null;
      watchLifecycle(!!root);
      watcher.restart(watchAvailable());
      await watcher.refresh();
    },
    url: path => {
      const { root, rel } = locate(path);
      return `${root}/${rel.split('/').map(encodeURIComponent).join('/')}?raw`;
    },
    homeDir: async () => '',
  },

  sync: {
    info: async () => ({ path: 'metatrash.com', version: null, supported: true, minVersion: '', installHint: '' }),
    setup: () => notOnTheSite('Setting up sync'),
    spaces: async (): Promise<SpaceRow[]> => {
      const rows: SpaceRow[] = (await siteSession()).spaces.map(s => ({
        space: s.space, name: s.name, access: s.access === 'read_write' ? 'read and write' : 'read only',
        web: s.web === true || !s.owner, member: !!s.owner, data: s.access === 'read_data',
      }));
      // An open space the person isn't a member of is one readable on the web (the docs, say).
      const open = watchedRoot ? locate(watchedRoot).space : null;
      if (open && !rows.some(r => r.space === open)) rows.push({ space: open, name: open, access: 'read only', web: true, member: false });
      return rows;
    },
    // The open space is the only "registration", always in sync.
    list: async () => watchedRoot ? [{ folder: watchedRoot, space: locate(watchedRoot).space, state: 'in sync', server: location.origin }] : [],
    whoami: async () => {
      const s = await siteSession();
      return JSON.stringify({ server: location.origin, signedIn: s.signedIn, account: s.account ?? '', email: s.email ?? '', ...(s.needsUsername ? { needsUsername: true } : {}) });
    },
    add: () => notOnTheSite('Adding a space'),
    start: async () => {},
    log: async () => '',
    syncNow: async () => { await watcher.refresh(); },
    virtual: async folder => listedVirtual.get(folder) ?? [],
    records: folder => listedRecords.get(folder) ?? {},
    activity: async (folder, viewing) => {
      const { space } = locate(folder);
      // Only owned spaces have activity; the public space answers nothing.
      if (space === 'public') return null;
      return call<ActivityResult>('GET', spaceUrl(space, 'activity', { viewing }));
    },
    text: async file => (await readFile(file)).file.text,
    convertAgain: async file => {
      const { space, rel } = locate(file);
      return call<ConvertStatus>('POST', spaceUrl(space, 'convert', { path: rel }));
    },
    convertStatus: async file => {
      const { space, rel } = locate(file);
      return call<ConvertStatus>('GET', spaceUrl(space, 'convert', { path: rel }));
    },
    reconvert: async (page, replace) => {
      const { space, rel } = locate(page);
      try {
        const out = await call<{ newState: string }>('POST', spaceUrl(space, 'reconvert'), { path: rel, ifInState: await stateFor(page), ...(replace ? { replace: true } : {}) });
        fileStates.set(page, out.newState);
      } catch (error) {
        if (error instanceof SiteError && error.status === 405) throw new Error('Convert Again needs Metatrash 0.134.0 or later on this server.');
        throw error;
      }
    },
    deleted: async (root, folder) => {
      const { space } = locate(`${root}/x`);
      return call<DeletedList>('GET', spaceUrl(space, 'deleted', folder ? { folder } : {}));
    },
    restore: async (root, relative, revision) => {
      const { space } = locate(`${root}/x`);
      const { state } = await call<ListResult>('GET', spaceUrl(space, 'files', { limit: 1 }));
      await call('POST', spaceUrl(space, 'restore'), { path: relative, revision, ifInState: state });
    },
    login: async () => { location.href = '/login'; },
    cancelLogin: async () => {},
    history: async (file, limit, offset): Promise<HistoryPage> => {
      const { space, root } = locate(file);
      type Page = { space: string; entries: HistoryEntry[]; nextCursor: string | null };
      let id = fileIds.get(file) ?? (await readFile(file)).file.id;
      let out: Page;
      try {
        out = await call<Page>('GET', spaceUrl(space, 'history', { id, limit, offset }));
      } catch (error) {
        // The file's ID this page knew can be gone (the space was reset since): read it again once (0.68.1).
        if (!(error instanceof SiteError && error.status === 404) || offset) throw error;
        id = (await readFile(file)).file.id;
        out = await call<Page>('GET', spaceUrl(space, 'history', { id, limit, offset }));
      }
      const entries = out.entries.map(e => ({ ...e, file: `${root}/${e.path}` }));
      return { space: out.space, folder: root, id, entries, nextOffset: out.nextCursor ? offset + entries.length : null };
    },
    show: async (file, revision) => {
      const { space, rel } = locate(file);
      return (await call<ReadResult>('GET', spaceUrl(space, 'file', { path: rel, revision }))).file.text;
    },
    submit: async (file, answers, version, resends): Promise<SubmitResult> => {
      const { space, rel } = locate(file);
      try {
        // The person's own date and time, for date limits and @today/@now defaults left to the server.
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const receipt = await call<Receipt>('POST', spaceUrl(space, 'submissions'), { path: rel, answers, today, now: `${pad(now.getHours())}:${pad(now.getMinutes())}`, ...(version ? { version } : {}), ...(resends ? { resends } : {}) });
        return { ok: true, receipt };
      } catch (error) {
        return { ok: false, error: refusal(error) };
      }
    },
    review: async (file, review): Promise<SubmitResult> => {
      const { space, rel } = locate(file);
      try {
        const receipt = await call<Receipt>('POST', spaceUrl(space, 'reviews'), { path: rel, ...(review as object) });
        return { ok: true, receipt };
      } catch (error) {
        return { ok: false, error: refusal(error) };
      }
    },
    submissions: async folder => (await call<{ submissions?: Receipt[] }>('GET', spaceUrl(locate(folder).space, 'submissions'))).submissions ?? [],
    submission: async (folder, id) => call<Receipt>('GET', spaceUrl(locate(folder).space, 'submissions', { id })),
    accountSubmissions: () => accountCall(async () => (await call<{ submissions?: AccountReceipt[] }>('GET', `${API}/submissions`)).submissions ?? []),
    accountSubmission: id => accountCall(() => call<AccountReceipt>('GET', `${API}/submissions?id=${encodeURIComponent(id)}`)),
    todo: () => accountCall(() => call<AccountTodo>('GET', `${API}/todo`)),
    policies: async folder => {
      const { space } = locate(folder);
      // The public space keeps no read records, and signed out there is nobody to keep them for.
      if (space === 'public' || !(await siteSession()).signedIn) return { space, folders: [], outstanding: 0, toReview: [], toFix: [], approved: [] };
      return call<Policies>('GET', spaceUrl(space, 'acknowledgements'));
    },
    acknowledge: async (file, version) => {
      const { space, rel } = locate(file);
      await call('POST', spaceUrl(space, 'acknowledgements'), { path: rel, version });
    },
    readers: async folder => call<ReaderReport>('GET', spaceUrl(locate(folder).space, 'acknowledgements', { report: 'true' })),
    emailAddress: async (root, folder, name) => (await call<{ address: string }>('GET', spaceUrl(locate(root).space, 'email', { folder, name: name || undefined }))).address,
    query: async (dashboard, query) => {
      const { space, rel } = locate(dashboard);
      if (query.sql) {
        // A sql card (Slate 0.29.0, Metatrash 0.112.0): execute_sql, read only; Slate turns the rows into
        // a chart's groups or a count's number.
        // A grid's page (Slate 0.30.0, Metatrash 0.114.0) goes with it: Metatrash pages, sorts and filters.
        const body: Record<string, unknown> = { sql: query.sql, read: true };
        if (query.page) body.page = query.page;
        const answer = await call<{ columns: { name: string }[]; rows: unknown[][]; truncated?: boolean; total?: number }>('POST', spaceUrl(space, 'sql'), body);
        const fields = answer.columns.map(c => c.name);
        const rows = answer.rows.map(row => ({ values: Object.fromEntries(fields.map((f, i) => [f, row[i] === null || row[i] === undefined ? '' : String(row[i])])) }));
        return { kind: 'rows', fields, rows, count: rows.length, value: rows.length, measure: 'count', truncated: answer.truncated, total: answer.total };
      }
      return call<CardQueryResult>('POST', spaceUrl(space, 'query'), { ...query, base: rel });
    },
    changeData: async change => {
      const where = 'note' in change ? change.note : `${change.folder.replace(/[\\/]+$/, '')}/x`;
      const { space, rel } = locate(where);
      const body = 'note' in change
        ? { action: 'properties', path: rel, set: change.set, remove: change.remove }
        : { action: 'create', folder: rel.slice(0, -1), name: change.name, properties: change.properties };
      try {
        return await call<{ path: string; changed: boolean; created?: boolean }>('POST', spaceUrl(space, 'data'), body);
      } catch (error) {
        if (error instanceof SiteError && (error.status === 404 || error.status === 405)) {
          const missing = new Error('This server has no data route (Metatrash 0.148.0).');
          missing.name = 'DataRouteMissing';
          throw missing;
        }
        throw error;
      }
    },
    properties: async folder => {
      const { space, rel } = locate(`${folder.replace(/[\\/]+$/, '')}/x`);
      try {
        return await call<SlatePropertyInfo>('GET', spaceUrl(space, 'properties', { folder: rel.slice(0, -1) }));
      } catch (error) {
        if (error instanceof SiteError && (error.status === 404 || error.status === 405)) throw new Error('Property types need Metatrash 0.132.0 or later on this server.');
        throw error;
      }
    },
    notices: async files => {
      if (!files.length) return [];
      const { space } = locate(files[0]);
      const rels = files.map(f => {
        const at = locate(f);
        if (at.space !== space) throw new Error('A dashboard shows notices from its own space only.');
        return at.rel;
      });
      // The public space (Metatrash 0.118.1) answers every notice and form as not done yet and records nothing;
      // anywhere else, signed out there is nobody to keep them for.
      if (space !== 'public' && !(await siteSession()).signedIn) throw new Error('Sign in to see and acknowledge notices.');
      return (await call<{ notices: NoticeStatus[] }>('GET', spaceUrl(space, 'notices', { paths: rels.join(',') }))).notices;
    },
    notice: async (file, blob) => {
      const { space, rel } = locate(file);
      await call('POST', spaceUrl(space, 'notices'), { path: rel, blob });
    },
  },

  app: {
    version: async () => import.meta.env.VITE_APP_VERSION ?? '',
    logFault: async (kind, message) => { console.error(`[${kind}]`, message); },
    openWindow: async path => {
      if (!path) return;
      const { root, rel } = locate(path);
      window.open(`${root}/${rel.split('/').map(encodeURIComponent).join('/')}`, '_blank', 'noopener');
    },
    openDefaultAppsSettings: () => notOnTheSite('Default apps'),
    openLogFolder: () => notOnTheSite('The log folder'),
    toggleDevtools: async () => {},
    setAttentionBadge: async () => {},
    changeNotes: async () => [],
    changeNote: () => notOnTheSite('Change notes'),
    checkForUpdates: () => notOnTheSite('Updates'),
    skipUpdate: async () => {},
    installUpdate: () => notOnTheSite('Updates'),
  },

  window: {
    setTitle: async title => { document.title = title.replace(/ - Slate Viewer$/, ' — ' + brand.name); },
    setTheme: async () => {},
    show: async () => {},
    close: async () => {},
    destroy: async () => {},
    minimize: async () => {},
    toggleMaximize: async () => {},
    isMaximized: async () => false,
    onResized: async handler => {
      addEventListener('resize', handler);
      return () => removeEventListener('resize', handler);
    },
    onCloseRequested: async handler => {
      // A browser only lets a page ask "Leave site?", so this asks whenever the handler would keep it open.
      const onBefore = (event: BeforeUnloadEvent) => {
        let kept = false;
        void handler({ preventDefault: () => { kept = true; } });
        if (kept) event.preventDefault();
      };
      addEventListener('beforeunload', onBefore);
      return () => removeEventListener('beforeunload', onBefore);
    },
    setZoom: async zoom => { document.documentElement.style.setProperty('zoom', String(zoom)); },
    setMenu: async (_entries: MenuEntry[]) => {},
  },

  dialogs: {
    message: async (text, options) => (await dialog(text, options)) ?? '',
    openFiles: async (_filters: FileFilter[]) => { await dialog('Open files from the Files list on the left.'); return []; },
    openFolder: async () => { await dialog('Change Space is on your account page.'); return null; },
    saveFile: async options => {
      const root = watchedRoot;
      if (!root) { await dialog('Open a space first.'); return null; }
      const suggested = options.defaultPath?.startsWith(root + '/') ? options.defaultPath.slice(root.length + 1) : (options.defaultPath ?? 'Untitled.md').split('/').pop()!;
      const name = await dialog('Name in this space (folders with /):', { title: options.title ?? 'Save As' }, suggested);
      return name ? `${root}/${name.replace(/^\/+/, '')}` : null;
    },
  },

  opener: {
    url: async url => { window.open(url, '_blank', 'noopener'); },
    path: async path => { window.open(backend.files.url(path), '_blank', 'noopener'); },
    reveal: async () => {},
  },

  working,
  // Settings kept with the account (Metatrash 0.139.0): an older server, or one without the table, answers 404.
  accountSettings: {
    get: async () => {
      try {
        return (await call<{ settings: Record<string, unknown> }>('GET', `${API}/settings`)).settings ?? {};
      } catch (error) {
        if (error instanceof SiteError && (error.status === 404 || error.status === 401)) return null;
        throw error;
      }
    },
    put: async (name, value) => { await call('PUT', `${API}/settings`, { name, value }); },
  },

  live,

  on: async (event, handler): Promise<Unlisten> => {
    const set = listeners.get(event) ?? new Set();
    listeners.set(event, set);
    set.add(handler as (payload: never) => void);
    return () => set.delete(handler as (payload: never) => void);
  },
};
