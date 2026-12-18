// What the views in this folder share (0.101.0): the base view context Slate hands a view, reading
// a row's values, writing several properties of a note at once, keeping a view's place between
// redraws, and taking away a library's chart when its box leaves the page.

import { toDate, type DateValue } from './model';

/** A note in a base view (Slate's scope). */
export interface Scope {
  note: Record<string, unknown>;
  file: { name: string; basename: string; path: string; folder: string; ext: string; tags?: string[] };
  row: { values: Record<string, string>; lists?: Record<string, string[]>; [key: string]: unknown };
}

/** What Slate draws a base view with (Slate 0.41.0 base-view.js viewContext). */
export interface ViewContext {
  base: { views: unknown[]; [key: string]: unknown };
  view: { type: string; drawAs: string; name: string; raw: Record<string, unknown>; groupBy?: { property: string; direction?: string } | null; [key: string]: unknown };
  result: { columns: string[]; groups: { key: unknown; label: string; rows: Scope[] }[]; shown: number; total: number; truncated: boolean; context: unknown };
  host: { setProperties?: (file: string, set: Record<string, unknown>, remove?: string[]) => Promise<unknown>; [key: string]: unknown } | null;
  editable: boolean;
  canSave: boolean;
  types: Record<string, string>;
  choices(id: string): string[];
  label(id: string): string;
  cell(id: string, scope: Scope): { value?: unknown; error?: string };
  openFile(path: string): void;
  toast(text: string, isError?: boolean): void;
  setProperty(scope: Scope, id: string, value: unknown): Promise<boolean>;
  createNote: ((name: string, properties: Record<string, unknown>) => Promise<string | null>) | null;
  saveView(change: (raw: Record<string, unknown>) => void): Promise<void>;
  redraw(): void;
  refresh(): void;
  /** Slate 0.42.2: widens the view's box into the page's margins when the view is wider than the text. */
  fitWidth?(): void;
}

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

export function button(text: string, className: string, onClick: (event: MouseEvent) => void, title = ''): HTMLButtonElement {
  const b = el('button', className, text);
  b.type = 'button';
  if (title) { b.title = title; b.setAttribute('aria-label', title); }
  b.addEventListener('click', event => { event.preventDefault(); onClick(event); });
  return b;
}

/** Every row the view shows, in its order. */
export function rowsOf(ctx: ViewContext): Scope[] {
  return ctx.result.groups.flatMap(g => g.rows);
}

/** A row's value for a property id (note.x, file.x, formula.x), or null when it has none or fails. */
export function valueOf(ctx: ViewContext, id: string, scope: Scope): unknown {
  if (!id) return null;
  const cell = ctx.cell(id, scope);
  if ('error' in cell && cell.error) return null;
  const v = cell.value;
  return v === undefined ? null : v;
}

export function dateOf(ctx: ViewContext, id: string, scope: Scope): DateValue | null {
  return toDate(valueOf(ctx, id, scope));
}

export function textOf(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(', ');
  if (typeof value === 'object' && typeof (value as { toString?: unknown }).toString === 'function') return String(value);
  return String(value);
}

/** Whether some row has a value for the property. */
export function anyHas(ctx: ViewContext, id: string): boolean {
  return rowsOf(ctx).some(scope => {
    const v = valueOf(ctx, id, scope);
    return v !== null && v !== '' && !(Array.isArray(v) && !v.length);
  });
}

/**
 * Writes several properties of one note at once (dates moved together): shown at once, saved
 * after; a refusal puts the old values back. `set` holds names (no note. in front).
 */
export async function writeNote(ctx: ViewContext, scope: Scope, set: Record<string, unknown>, remove: string[] = []): Promise<boolean> {
  if (!ctx.editable || typeof ctx.host?.setProperties !== 'function') {
    ctx.toast('Notes can’t be changed here.', true);
    return false;
  }
  const beforeValues = { ...scope.row.values };
  const beforeLists = scope.row.lists ? { ...scope.row.lists } : undefined;
  for (const [name, value] of Object.entries(set)) {
    if (Array.isArray(value)) {
      scope.row.lists = { ...(scope.row.lists || {}), [name]: value.map(v => String(v)) };
      scope.row.values[name] = value.map(v => String(v)).join(', ');
    } else {
      scope.row.values[name] = value === null || value === undefined ? '' : String(value);
      if (scope.row.lists) delete scope.row.lists[name];
    }
  }
  for (const name of remove) {
    scope.row.values[name] = '';
    if (scope.row.lists) delete scope.row.lists[name];
  }
  ctx.redraw();
  try {
    await ctx.host.setProperties(scope.file.path, set, remove);
    return true;
  } catch (error) {
    scope.row.values = beforeValues;
    scope.row.lists = beforeLists;
    ctx.toast(error instanceof Error ? error.message : String(error), true);
    ctx.redraw();
    return false;
  }
}

// ---- A view's place -----------------------------------------------------------------------------

const places = new Map<string, Record<string, unknown>>();

/** What a person chose while looking (the month shown, the zoom), kept per view while the page lives. */
export function placeOf(ctx: ViewContext, kind: string): Record<string, unknown> {
  const key = `${kind}\u0000${ctx.view.name}\u0000${JSON.stringify(ctx.view.raw)}`;
  if (!places.has(key)) {
    if (places.size > 200) places.delete(places.keys().next().value as string);
    places.set(key, {});
  }
  return places.get(key)!;
}

// ---- Taking charts away -------------------------------------------------------------------------

const living = new Set<{ element: HTMLElement; destroy: () => void }>();

/** Keeps `destroy` for a chart drawn in `element`; charts whose box left the page are taken away now. */
export function keep(element: HTMLElement, destroy: () => void): void {
  sweep();
  living.add({ element, destroy });
}

export function sweep(): void {
  for (const item of [...living]) {
    if (item.element.isConnected) continue;
    living.delete(item);
    try { item.destroy(); } catch { /* already gone */ }
  }
}

// ---- A new note ---------------------------------------------------------------------------------

const asking = new WeakMap<object, { label: string; properties: Record<string, unknown>; value: string }>();

/**
 * A small form at the top of a view to name a new note with `properties` (a calendar day, a task):
 * Enter adds, Escape closes. Only when the base can make notes. With `place` (placeOf), the form
 * and what was typed come back when the view is drawn again (the notes changed meanwhile).
 */
export function askNewNote(ctx: ViewContext, body: HTMLElement, label: string, properties: Record<string, unknown>, place?: object, value = ''): void {
  if (!ctx.createNote) return;
  body.querySelector('.mt-view-new')?.remove();
  const form = el('form', 'mt-view-new');
  const text = el('span', 'mt-view-new-label', label);
  const input = el('input');
  input.type = 'text';
  input.placeholder = 'Name';
  input.value = value;
  input.setAttribute('aria-label', label);
  const add = el('button', '', 'Add');
  add.type = 'submit';
  const close = () => { if (place) asking.delete(place); form.remove(); };
  const cancel = button('Cancel', '', close);
  form.append(text, input, add, cancel);
  if (place) asking.set(place, { label, properties, value });
  input.addEventListener('input', () => { const a = place && asking.get(place); if (a) a.value = input.value; });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    close();
    await ctx.createNote?.(name, properties);
  });
  input.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  body.prepend(form);
  input.focus();
}

/** Shows again a new-note form that a redraw took away. */
export function resumeAsking(ctx: ViewContext, body: HTMLElement, place: object): void {
  const a = asking.get(place);
  if (a) askNewNote(ctx, body, a.label, a.properties, place, a.value);
}

/** A key to a view's colours: "Colour by assignee: ■ Alex ■ Jo ■ Sam" (0.101.2). */
export function colourLegend(ctx: ViewContext, id: string, entries: { label: string; colour: string }[]): HTMLElement | null {
  if (!id || !entries.length) return null;
  const legend = el('div', 'mt-view-legend');
  legend.append(el('span', 'mt-view-legend-label', `Colour by ${ctx.label(id)}:`));
  for (const e of entries.slice(0, 20)) {
    const item = el('span', 'mt-view-legend-item');
    const swatch = el('span', 'mt-view-swatch');
    swatch.style.background = e.colour;
    item.append(swatch, document.createTextNode(e.label));
    legend.append(item);
  }
  return legend;
}
