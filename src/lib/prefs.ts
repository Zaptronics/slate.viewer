// Small per-machine preferences, shared by every window.

export type ThemePref = 'system' | 'light' | 'dark' | 'paper' | 'custom';

const THEME_KEY = 'slate-viewer.theme';
const ZOOM_KEY = 'slate-viewer.zoom';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
}

export function themePref(): ThemePref {
  const value = read(THEME_KEY);
  return value === 'light' || value === 'dark' || value === 'paper' || value === 'custom' && !!read(CUSTOM_THEME_KEY) ? value : 'system';
}

/** Whether this browser was ever given a theme (a new browser takes the account's own theme). */
export function themeChosen(): boolean {
  return read(THEME_KEY) !== null;
}

export function setThemePref(theme: ThemePref): void {
  write(THEME_KEY, theme);
}

// Your own theme (0.99.0, lib/theme.ts): its colours and fonts, as JSON. The boot scripts
// (public/theme-boot.js, Core web/app-start.js and web/theme.js) read its base too.
const CUSTOM_THEME_KEY = 'slate-viewer.custom-theme';

export function customThemePref(): unknown {
  try { return JSON.parse(read(CUSTOM_THEME_KEY) ?? 'null'); } catch { return null; }
}

export function setCustomThemePref(theme: unknown): void {
  try {
    if (theme) localStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify(theme));
    else localStorage.removeItem(CUSTOM_THEME_KEY);
  } catch { /* storage blocked */ }
}

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 3;

export function zoomPref(): number {
  const value = Number(read(ZOOM_KEY));
  return value >= ZOOM_MIN && value <= ZOOM_MAX ? value : 1;
}

export function setZoomPref(zoom: number): void {
  write(ZOOM_KEY, String(zoom));
}

const HIDDEN_KEY = 'slate-viewer.show-hidden';

/** View > Show Hidden Files: list files that aren't notes (AGENTS.md, settings, images) too. */
export function showHiddenPref(): boolean {
  return read(HIDDEN_KEY) === 'true';
}

export function setShowHiddenPref(show: boolean): void {
  write(HIDDEN_KEY, String(show));
}

const SEARCH_MODE_KEY = 'slate-viewer.search-mode';

/** Search: best matching notes by word ('best') or every line holding the exact text ('exact'). */
export type SearchMode = 'best' | 'exact';

export function searchModePref(): SearchMode {
  return read(SEARCH_MODE_KEY) === 'exact' ? 'exact' : 'best';
}

export function setSearchModePref(mode: SearchMode): void {
  write(SEARCH_MODE_KEY, mode);
}

const SIDEBAR_KEY = 'slate-viewer.sidebar-width';

export function sidebarWidthPref(): number {
  const value = Number(read(SIDEBAR_KEY));
  return value >= 160 && value <= 600 ? value : 250;
}

export function setSidebarWidthPref(width: number): void {
  write(SIDEBAR_KEY, String(Math.round(width)));
}

// ---- Sidebar sections --------------------------------------------------------

export type SectionId = 'files' | 'private' | 'pins' | 'search' | 'links' | 'tags' | 'graph' | 'outline' | 'history';
export type SectionState = Record<SectionId, boolean>;
/** 'private' is the person's Private space beside the open one (the website, 0.55.0). */
/** 'links' and 'tags' (0.86.0): the open note's links, and the folder's #tags. */
/** 'graph' (0.98.0): the graph around the open note. */
/** 'pins' (0.94.0): the person's pinned files, folders, headings and searches. */
export const SECTION_IDS: SectionId[] = ['files', 'private', 'pins', 'search', 'links', 'tags', 'graph', 'outline', 'history'];

const SECTIONS_KEY = 'slate-viewer.sections';
const WEIGHTS_KEY = 'slate-viewer.section-weights';
const LABELS_KEY = 'slate-viewer.activity-labels';

function readJson(key: string): Record<string, unknown> {
  try {
    const value = JSON.parse(read(key) ?? '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** Which sections are switched on. Files and Document Nav start on, Search and History off. */
export function sectionsPref(): SectionState {
  const stored = readJson(SECTIONS_KEY);
  const pick = (id: SectionId, fallback: boolean) => (typeof stored[id] === 'boolean' ? (stored[id] as boolean) : fallback);
  return { files: pick('files', true), private: pick('private', false), pins: pick('pins', false), search: pick('search', false), links: pick('links', false), tags: pick('tags', false), graph: pick('graph', false), outline: pick('outline', true), history: pick('history', false) };
}

export function setSectionsPref(sections: SectionState): void {
  write(SECTIONS_KEY, JSON.stringify(sections));
}

/** How much of the panel's height each section gets, relative to the others. */
export function sectionWeightsPref(): Record<SectionId, number> {
  const stored = readJson(WEIGHTS_KEY);
  const pick = (id: SectionId) => {
    const value = Number(stored[id]);
    return value > 0.05 && value < 20 ? value : 1;
  };
  return { files: pick('files'), private: pick('private'), pins: pick('pins'), search: pick('search'), links: pick('links'), tags: pick('tags'), graph: pick('graph'), outline: pick('outline'), history: pick('history') };
}

export function setSectionWeightsPref(weights: Record<SectionId, number>): void {
  write(WEIGHTS_KEY, JSON.stringify(weights));
}

export function activityLabelsPref(): boolean {
  return read(LABELS_KEY) === 'true';
}

export function setActivityLabelsPref(expanded: boolean): void {
  write(LABELS_KEY, String(expanded));
}

// ---- Pinned Document Nav --------------------------------------------------------

const OUTLINE_PINNED_KEY = 'slate-viewer.outline-pinned';
const PINNED_WIDTH_KEY = 'slate-viewer.pinned-outline-width';

/** Document Nav pinned in its own column left of the document, instead of in the sidebar's stack. */
export function outlinePinnedPref(): boolean {
  return read(OUTLINE_PINNED_KEY) === 'true';
}

export function setOutlinePinnedPref(pinned: boolean): void {
  write(OUTLINE_PINNED_KEY, String(pinned));
}

export function pinnedOutlineWidthPref(): number {
  const value = Number(read(PINNED_WIDTH_KEY));
  return value >= 140 && value <= 500 ? value : 220;
}

export function setPinnedOutlineWidthPref(width: number): void {
  write(PINNED_WIDTH_KEY, String(Math.round(width)));
}

// ---- First visit ------------------------------------------------------------------

const VISITED_KEY = 'slate-viewer.visited';

/**
 * True the first time this browser opens the app: nothing of the app's is saved yet. Records the
 * visit, so it is true once. Storage that is blocked counts as a return visit (nothing changes).
 */
export function firstVisit(): boolean {
  try {
    if (localStorage.getItem(VISITED_KEY) !== null) return false;
    let seen = false;
    for (let i = 0; i < localStorage.length; i++) {
      if (localStorage.key(i)?.startsWith('slate-viewer.')) { seen = true; break; }
    }
    localStorage.setItem(VISITED_KEY, '1');
    return !seen;
  } catch {
    return false;
  }
}

/**
 * The website's first-visit layout (0.38.0): the page reads like a landing page, with the sidebar
 * sections closed and Document Nav pinned beside the document. Saved like any other choice, so the
 * person's own changes win from then on.
 */
export function useLandingLayout(): void {
  write(SECTIONS_KEY, JSON.stringify({ files: false, search: false, outline: true, history: false }));
  write(OUTLINE_PINNED_KEY, 'true');
}

// ---- Each document's own place ----------------------------------------------------

const POSITIONS_KEY = 'slate-viewer.remember-positions';

/** Whether each document reopens where it was left (on unless turned off). */
export function rememberPositionsPref(): boolean {
  return read(POSITIONS_KEY) !== 'false';
}

export function setRememberPositionsPref(on: boolean): void {
  write(POSITIONS_KEY, String(on));
}

const AUTOSAVE_KEY = 'slate-viewer.autosave';

/**
 * The website (Metatrash 0.119.0): changes are committed on their own a few seconds after typing
 * stops (on, the default), or kept as a private draft until Save (off). Either way the server
 * keeps them, so leaving a file or closing the tab loses nothing.
 */
export function autosavePref(): boolean {
  return read(AUTOSAVE_KEY) !== 'false';
}

export function setAutosavePref(on: boolean): void {
  write(AUTOSAVE_KEY, String(on));
}

// ---- Files order (0.94.0) ---------------------------------------------------------

const FILES_SORT_KEY = 'slate-viewer.files-sort';

/** Files in each folder by name (the folder's own A to Z or Z to A), or by when they last changed. */
export type FilesSort = 'name' | 'newest' | 'oldest';

export function filesSortPref(): FilesSort {
  const value = read(FILES_SORT_KEY);
  return value === 'newest' || value === 'oldest' ? value : 'name';
}

export function setFilesSortPref(sort: FilesSort): void {
  write(FILES_SORT_KEY, sort);
}
