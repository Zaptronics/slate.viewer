// Pins (0.94.0, Obsidian release G; Dave 2026-12-07: pinned files = bookmarks, one feature): a
// person pins a file, a folder, a heading or a search, and it waits in the Pins tool, in their
// order. Kept on this computer for each folder or space, like the recent files, and on the website with
// the account too (0.97.1), so they come back after signing out and in, and in another browser.

export type PinKind = 'file' | 'folder' | 'heading' | 'search';

export interface Pin {
  kind: PinKind;
  /** The file or folder, relative to the open folder or space ('' for its top). Not for a search. */
  path?: string;
  /** A heading's text (kind 'heading'). */
  heading?: string;
  /** A search's words (kind 'search'). */
  query?: string;
  /** A search for the exact text rather than best matches (0.97.1). */
  exact?: boolean;
}

const PREFIX = 'slate-viewer.pins:';
export const MAX_PINS = 200;

/** One pin's identity: the same file, folder, heading or search is pinned once. */
export function pinKey(pin: Pin): string {
  const path = (pin.path ?? '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  if (pin.kind === 'search') return `search:${(pin.query ?? '').trim().toLowerCase()}${pin.exact ? '\u0000exact' : ''}`;
  if (pin.kind === 'heading') return `heading:${path}#${(pin.heading ?? '').trim().toLowerCase()}`;
  return `${pin.kind}:${path}`;
}

/** What a pin says in the list. */
export function pinLabel(pin: Pin): string {
  const path = (pin.path ?? '').replace(/\/+$/, '');
  const base = path.slice(path.lastIndexOf('/') + 1);
  if (pin.kind === 'search') return pin.query ?? '';
  if (pin.kind === 'heading') return pin.heading ?? '';
  if (pin.kind === 'folder') return base || 'Top of the folder';
  return base.replace(/\.md$/i, '');
}

/** Where a pin is, for the second line: a file's folder, a heading's note. */
export function pinDetail(pin: Pin): string {
  const path = (pin.path ?? '').replace(/\/+$/, '');
  if (pin.kind === 'search') return pin.exact ? 'Exact search' : 'Search';
  if (pin.kind === 'heading') return path.replace(/\.md$/i, '');
  const at = path.lastIndexOf('/');
  return at > 0 ? path.slice(0, at) : '';
}

function valid(value: unknown): value is Pin {
  if (!value || typeof value !== 'object') return false;
  const p = value as Pin;
  if (!['file', 'folder', 'heading', 'search'].includes(p.kind)) return false;
  if (p.kind === 'search') return typeof p.query === 'string' && !!p.query.trim();
  if (typeof p.path !== 'string') return false;
  return p.kind !== 'heading' || (typeof p.heading === 'string' && !!p.heading.trim());
}

/** Only the fields a pin has, so what is kept stays small. */
function tidy(pin: Pin): Pin {
  const out: Pin = { kind: pin.kind };
  if (pin.path !== undefined && pin.kind !== 'search') out.path = pin.path;
  if (pin.kind === 'heading') out.heading = pin.heading;
  if (pin.kind === 'search') { out.query = pin.query; if (pin.exact) out.exact = true; }
  return out;
}

export function cleanPins(list: unknown): Pin[] {
  return Array.isArray(list) ? list.filter(valid).map(tidy).slice(0, MAX_PINS) : [];
}

/**
 * The account's pins (0.97.1): one account setting, `pins`, holding each folder or space's list with when it
 * last changed. The server keeps at most 16 KiB a setting, so the places changed longest ago go first, and a
 * single list too long for it keeps its first pins.
 */
export interface AccountPins { [place: string]: { at: number; pins: Pin[] } }
export const ACCOUNT_PINS_LIMIT = 15_000;

export function readAccountPins(value: unknown): AccountPins {
  const out: AccountPins = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [place, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as { at?: unknown; pins?: unknown };
    out[place] = { at: typeof e.at === 'number' ? e.at : 0, pins: cleanPins(e.pins) };
  }
  return out;
}

/** The account's pins with this place's list put in (empty: taken out), trimmed to fit. */
export function withPlacePins(all: AccountPins, place: string, pins: Pin[], now = Date.now()): AccountPins {
  const next: AccountPins = { ...all };
  if (pins.length) next[place] = { at: now, pins: pins.map(tidy) };
  else delete next[place];
  const size = () => new TextEncoder().encode(JSON.stringify(next)).length;
  const others = Object.keys(next).filter(p => p !== place).sort((a, b) => next[a].at - next[b].at);
  while (size() > ACCOUNT_PINS_LIMIT && others.length) delete next[others.shift()!];
  while (size() > ACCOUNT_PINS_LIMIT && next[place]?.pins.length) next[place] = { at: now, pins: next[place].pins.slice(0, -1) };
  return next;
}

export function readPins(place: string): Pin[] {
  try {
    const list = JSON.parse(localStorage.getItem(PREFIX + place) ?? '[]');
    return cleanPins(list);
  } catch {
    return [];
  }
}

export function writePins(place: string, pins: Pin[]): void {
  try {
    if (pins.length) localStorage.setItem(PREFIX + place, JSON.stringify(pins.slice(0, MAX_PINS)));
    else localStorage.removeItem(PREFIX + place);
  } catch { /* storage blocked */ }
}

export function isPinned(pins: Pin[], pin: Pin): boolean {
  const key = pinKey(pin);
  return pins.some(p => pinKey(p) === key);
}

/** Pins it (at the end) or, already pinned, unpins it. */
export function togglePin(pins: Pin[], pin: Pin): Pin[] {
  const key = pinKey(pin);
  return pins.some(p => pinKey(p) === key) ? pins.filter(p => pinKey(p) !== key) : [...pins, pin].slice(0, MAX_PINS);
}

/** Pins these (dragged from Files, 0.96.1) before the pin now at `at`; ones already pinned stay where they are. */
export function addPinsAt(pins: Pin[], added: Pin[], at: number): Pin[] {
  const have = new Set(pins.map(pinKey));
  const fresh: Pin[] = [];
  for (const pin of added) {
    const key = pinKey(pin);
    if (have.has(key)) continue;
    have.add(key);
    fresh.push(pin);
  }
  // Never pushes an older pin out: past the limit, the rest of what was dropped isn't pinned.
  fresh.splice(Math.max(0, MAX_PINS - pins.length));
  if (!fresh.length) return pins;
  const i = Math.max(0, Math.min(at, pins.length));
  return [...pins.slice(0, i), ...fresh, ...pins.slice(i)];
}

/** Moves the pin at `from` to sit before the one now at `to` (to = length: the end). */
export function movePin(pins: Pin[], from: number, to: number): Pin[] {
  if (from < 0 || from >= pins.length) return pins;
  const next = [...pins];
  const [pin] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to > from ? to - 1 : to, next.length)), 0, pin);
  return next;
}

const lower = (s: string) => s.replace(/\\/g, '/').toLowerCase();

/** After a rename or move: pins of `from` (a file, or a folder and everything in it) follow it to `to`. */
export function movePinned(pins: Pin[], from: string, to: string): Pin[] {
  const f = lower(from).replace(/\/+$/, '');
  return pins.map(p => {
    if (p.kind === 'search' || p.path === undefined) return p;
    const path = p.path.replace(/\/+$/, '');
    const l = lower(path);
    if (l === f) return { ...p, path: to };
    if (l.startsWith(f + '/')) return { ...p, path: to.replace(/\/+$/, '') + path.slice(f.length) };
    return p;
  });
}

/** After a delete: pins of `gone` (and, for a folder, inside it) go. */
export function dropPinned(pins: Pin[], gone: string): Pin[] {
  const g = lower(gone).replace(/\/+$/, '');
  return pins.filter(p => {
    if (p.kind === 'search' || p.path === undefined) return true;
    const l = lower(p.path).replace(/\/+$/, '');
    return l !== g && !l.startsWith(g + '/');
  });
}
