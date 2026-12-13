// Where the tools (the sidebar sections: Files, Pins, Search, Links, Tags, Document Nav, History,
// the Private space) sit, in what order, and which have an icon on a bar (0.94.0, Obsidian release
// G; Dave 2026-12-07 and 2026-12-11). A tool is docked left (the bar beside Files), right (a bar at
// the window's right edge) or bottom (a bar across the bottom, its panels side by side). A tool
// whose icon is hidden is still one click away under More tools. One setting for every window,
// kept on this computer, and on the website also with the account (0.96.0, Metatrash 0.139.0), so
// another browser signed in to it has the same layout.

import type { SectionId } from './prefs';

export type Dock = 'left' | 'right' | 'bottom';
export const DOCKS: Dock[] = ['left', 'right', 'bottom'];

export interface ToolLayout {
  /** Every tool, in the order its icon shows (within its bar). */
  order: SectionId[];
  dock: Record<SectionId, Dock>;
  /** Tools without an icon on a bar (still under More tools). */
  hidden: SectionId[];
}

export const TOOL_IDS: SectionId[] = ['files', 'private', 'pins', 'search', 'links', 'tags', 'graph', 'outline', 'history'];

const KEY = 'slate-viewer.tool-layout';

export function defaultLayout(): ToolLayout {
  return {
    order: [...TOOL_IDS],
    dock: Object.fromEntries(TOOL_IDS.map(id => [id, 'left'])) as Record<SectionId, Dock>,
    hidden: [],
  };
}

/** A stored layout made whole: unknown tools dropped, new tools added at the end, on the left. */
export function normaliseLayout(value: unknown): ToolLayout {
  const base = defaultLayout();
  if (!value || typeof value !== 'object') return base;
  const v = value as { order?: unknown; dock?: unknown; hidden?: unknown };
  const order = (Array.isArray(v.order) ? v.order : []).filter((id): id is SectionId => TOOL_IDS.includes(id as SectionId));
  const unique = [...new Set(order)];
  for (const id of TOOL_IDS) if (!unique.includes(id)) unique.push(id);
  const dock = { ...base.dock };
  if (v.dock && typeof v.dock === 'object') {
    for (const [id, d] of Object.entries(v.dock as Record<string, unknown>)) {
      if (TOOL_IDS.includes(id as SectionId) && DOCKS.includes(d as Dock)) dock[id as SectionId] = d as Dock;
    }
  }
  const hidden = [...new Set((Array.isArray(v.hidden) ? v.hidden : []).filter((id): id is SectionId => TOOL_IDS.includes(id as SectionId)))];
  const layout = { order: unique, dock, hidden };
  // Never every icon hidden: the first tool comes back.
  return hidden.length >= TOOL_IDS.length ? { ...layout, hidden: hidden.filter(id => id !== unique[0]) } : layout;
}

export function toolLayoutPref(): ToolLayout {
  try {
    return normaliseLayout(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return defaultLayout();
  }
}

export function setToolLayoutPref(layout: ToolLayout): void {
  try { localStorage.setItem(KEY, JSON.stringify(layout)); } catch { /* storage blocked */ }
}

/** The tools with an icon on `dock`'s bar, in order, out of those this window has (`available`). */
export function toolsOn(layout: ToolLayout, dock: Dock, available: SectionId[]): SectionId[] {
  return layout.order.filter(id => available.includes(id) && layout.dock[id] === dock && !layout.hidden.includes(id));
}

/** Puts `id` on `dock`'s bar before `before` (null: at the end of that bar), its icon shown. */
export function moveTool(layout: ToolLayout, id: SectionId, dock: Dock, before: SectionId | null): ToolLayout {
  const order = layout.order.filter(t => t !== id);
  let at = before && before !== id ? order.indexOf(before) : -1;
  if (at < 0) {
    // After the last tool already on that bar, so it lands at the end of the bar.
    const last = [...order].reverse().find(t => layout.dock[t] === dock);
    at = last ? order.indexOf(last) + 1 : order.length;
  }
  order.splice(at, 0, id);
  return { order, dock: { ...layout.dock, [id]: dock }, hidden: layout.hidden.filter(t => t !== id) };
}

/**
 * Shows or hides a tool's icon. Refused (the layout comes back unchanged) when it would leave no
 * icon on any bar among the tools this window has.
 */
export function setToolHidden(layout: ToolLayout, id: SectionId, hide: boolean, available: SectionId[]): ToolLayout {
  if (!hide) return { ...layout, hidden: layout.hidden.filter(t => t !== id) };
  if (layout.hidden.includes(id)) return layout;
  const hidden = [...layout.hidden, id];
  if (!available.some(t => !hidden.includes(t))) return layout;
  return { ...layout, hidden };
}

/** Whether hiding `id` is allowed (the last icon never goes). */
export function canHide(layout: ToolLayout, id: SectionId, available: SectionId[]): boolean {
  return setToolHidden(layout, id, true, available) !== layout || layout.hidden.includes(id);
}
