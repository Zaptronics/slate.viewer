// A base's timeline view (0.101.0, Obsidian release L, roadmap phase 6): one row per note from its
// start to its end, in groups (the view's group, or a group key), with arrows to the notes it waits
// for. Drag a bar to move it, drag its ends to change them, double-click a row to open the note,
// click an empty place to add a note there. frappe-gantt/timeline (MIT).
//
// The view's keys in the base (all optional):
//   start: note.start    end: note.end    title: note.title    group: note.owner
//   dependsOn: note.blockedBy   progress: note.progress   colorBy: note.status
//   zoom: Day             Hour, Day, Week or Month

import { Timeline } from 'frappe-gantt/timeline';
import 'frappe-gantt/timeline.css';
import './views.css';
import { barDates, colourScale, escapeHtml, isDone, linkNames, pickProperty, progressOf, writableName } from './model';
import { anyHas, askNewNote, colourLegend, resumeAsking, dateOf, el, keep, placeOf, rowsOf, textOf, valueOf, writeNote, type Scope, type ViewContext } from './shared';

export interface BarKeys {
  start: string;
  end: string;
  title: string;
  group: string;
  dependsOn: string;
  progress: string;
  colorBy: string;
}

export function barKeys(ctx: ViewContext): BarKeys {
  const raw = ctx.view.raw || {};
  const has = (id: string) => anyHas(ctx, id);
  return {
    start: pickProperty(raw, 'start', ['note.start', 'note.scheduled', 'note.date', 'note.due'], has),
    end: pickProperty(raw, 'end', ['note.end', 'note.due'], id => has(id) && id !== pickProperty(raw, 'start', ['note.start', 'note.scheduled', 'note.date', 'note.due'], has)),
    title: pickProperty(raw, 'title', [], has),
    group: pickProperty(raw, 'group', [], has),
    dependsOn: pickProperty(raw, 'dependsOn', ['note.blockedBy', 'note.dependsOn', 'note.dependencies'], has),
    progress: pickProperty(raw, 'progress', ['note.progress'], has),
    colorBy: pickProperty(raw, 'colorBy', [], has),
  };
}

export interface Bar {
  id: string;
  name: string;
  start: string;
  end: string;
  progress: number;
  depends_on: string[];
  editable: boolean;
  resizable: boolean;
  done: boolean;
  tone: string;
  custom_class: string;
  scope: Scope;
  group: string;
  hadEnd: boolean;
}

/** The notes as bars (those with a start), ids by path, waits-for links by note name. */
export function barsOf(ctx: ViewContext, keys: BarKeys): Bar[] {
  const scopes = rowsOf(ctx);
  const byName = new Map<string, string>();
  for (const s of scopes) byName.set(s.file.basename.toLowerCase(), s.file.path);
  const canMove = ctx.editable && Boolean(writableName(keys.start));
  const bars: Bar[] = [];
  const scale = colourScale(scopes.map(scope => (keys.colorBy ? valueOf(ctx, keys.colorBy, scope) : null)));
  for (const scope of scopes) {
    const start = dateOf(ctx, keys.start, scope);
    if (!start) continue;
    const end = keys.end ? dateOf(ctx, keys.end, scope) : null;
    const dates = barDates(start, end);
    const colour = keys.colorBy ? scale.index(valueOf(ctx, keys.colorBy, scope)) : -1;
    const waits = keys.dependsOn ? linkNames(valueOf(ctx, keys.dependsOn, scope)).map(n => byName.get(n.toLowerCase())).filter((p): p is string => Boolean(p)) : [];
    bars.push({
      id: scope.file.path,
      name: keys.title ? textOf(valueOf(ctx, keys.title, scope)) || scope.file.basename : scope.file.basename,
      ...dates,
      progress: keys.progress ? progressOf(valueOf(ctx, keys.progress, scope)) : 0,
      depends_on: waits,
      editable: canMove,
      resizable: canMove && Boolean(writableName(keys.end)),
      done: isDone(scope.note.status),
      tone: 'blue',
      custom_class: colour >= 0 ? `color-${colour}` : '',
      scope,
      group: '',
      hadEnd: Boolean(end),
    });
  }
  return bars;
}

/** The key to the bars' colours, or null when the view colours nothing. */
export function barLegend(ctx: ViewContext, keys: BarKeys): HTMLElement | null {
  if (!keys.colorBy) return null;
  return colourLegend(ctx, keys.colorBy, colourScale(rowsOf(ctx).map(scope => valueOf(ctx, keys.colorBy, scope))).entries);
}

/** What a dragged bar writes: the dates that changed, to the start and end properties. */
export function barChange(keys: BarKeys, bar: { start: string; end: string; hadEnd: boolean }, dates: { start?: string; end?: string }): Record<string, string> {
  const set: Record<string, string> = {};
  const startName = writableName(keys.start);
  const endName = writableName(keys.end);
  if (dates.start && startName) set[startName] = dates.start.slice(0, 10);
  if (endName && (bar.hadEnd || (dates.end && dates.end.slice(0, 10) !== (dates.start || bar.start).slice(0, 10)))) {
    const end = (dates.end || (dates.start ? shift(bar.end, bar.start, dates.start) : bar.end)).slice(0, 10);
    if (end !== bar.end || !bar.hadEnd) set[endName] = end;
  }
  return set;
}

/** `end` moved by as many days as start moved to `to`. */
function shift(end: string, from: string, to: string): string {
  const days = (Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86400000;
  return new Date(Date.parse(end) + days * 86400000).toISOString().slice(0, 10);
}

export function draw(body: HTMLElement, ctx: ViewContext): void {
  const keys = barKeys(ctx);
  const box = el('div', 'mt-view mt-timeline');
  body.append(box);
  if (!keys.start) {
    box.append(el('div', 'slate-card-message', 'This timeline needs a date: add start: note.<date property> to the view, or give the notes a start or due property.'));
    return;
  }
  const bars = barsOf(ctx, keys);
  const place = placeOf(ctx, 'timeline');
  // Groups: the view's group, else a group key.
  const groupOf = new Map<string, string>();
  const groupLabels: string[] = [];
  if (ctx.view.groupBy?.property) {
    for (const g of ctx.result.groups) {
      groupLabels.push(g.label || '(none)');
      for (const r of g.rows) groupOf.set(r.file.path, g.label || '(none)');
    }
  } else if (keys.group) {
    for (const bar of bars) {
      const label = textOf(valueOf(ctx, keys.group, bar.scope)).replace(/\[+|\]+/g, '') || '(none)';
      groupOf.set(bar.id, label);
      if (!groupLabels.includes(label)) groupLabels.push(label);
    }
  }
  for (const bar of bars) bar.group = groupOf.get(bar.id) || '';
  const closed = (place.closed as string[] | undefined) || [];
  place.closed = closed;
  const zooms = ['Day', 'Week', 'Month'];
  const zoom = (place.zoom as string) || (zooms.find(z => z.toLowerCase() === String(ctx.view.raw?.zoom || '').toLowerCase())) || 'Day';

  const bar = el('div', 'mt-view-bar');
  const zoomSelect = el('select');
  zoomSelect.setAttribute('aria-label', 'Zoom');
  for (const z of zooms) {
    const o = el('option', '', z);
    o.value = z;
    zoomSelect.append(o);
  }
  zoomSelect.value = zoom;
  bar.append(el('span', 'mt-view-bar-label', `${bars.length} ${bars.length === 1 ? 'bar' : 'bars'}`), zoomSelect);
  box.append(bar);
  const holder = el('div', 'mt-timeline-box');
  const rowCount = bars.length + groupLabels.length;
  holder.style.height = `${Math.min(640, Math.max(220, 60 + rowCount * 40))}px`;
  box.append(holder);
  if (!bars.length) {
    holder.remove();
    box.append(el('div', 'slate-card-message', 'No notes with a date here yet.'));
    return;
  }
  const timeline: { render(o?: unknown): void; set_zoom(z: string): void; set_selected(id: string): void; destroy(): void } = new Timeline({
    parent: holder,
    tasks: bars,
    zoom,
    column_label: 'Note',
    show_links: true,
    week_start: 1,
    get_rows: groupLabels.length ? () => {
      const rows: unknown[] = [];
      for (const label of groupLabels) {
        const inGroup = bars.filter(b => b.group === label);
        const open = !closed.includes(label);
        rows.push({ type: 'group', key: label, open, count: inGroup.length, label_html: escapeHtml(label) });
        if (open) for (const task of inGroup) rows.push({ type: 'task', task, group: label });
      }
      return rows;
    } : undefined,
    on_toggle_group: (key: string) => {
      const i = closed.indexOf(key);
      if (i >= 0) closed.splice(i, 1); else closed.push(key);
      timeline.render({ keep_scroll: true });
    },
    on_select: (task: Bar) => timeline.set_selected(task.id),
    on_open: (task: Bar) => ctx.openFile(task.scope.file.path),
    on_add: ctx.createNote && writableName(keys.start) ? (date: string) => {
      askNewNote(ctx, box, `New note on ${date.slice(0, 10)}:`, { [writableName(keys.start)]: date.slice(0, 10) }, place);
    } : undefined,
    on_change: (task: Bar, dates: { start?: string; end?: string }) => {
      const set = barChange(keys, task, dates);
      if (!Object.keys(set).length) { timeline.render({ keep_scroll: true }); return; }
      window.setTimeout(() => void writeNote(ctx, task.scope, set), 0);
    },
  });
  zoomSelect.addEventListener('change', () => {
    place.zoom = zoomSelect.value;
    timeline.set_zoom(zoomSelect.value);
  });
  const first = bars.reduce((a, b) => (a.start < b.start ? a : b));
  timeline.render(place.zoom ? { keep_scroll: true } : { show: { date: first.start } });
  const legend = barLegend(ctx, keys);
  if (legend) box.append(legend);
  keep(holder, () => timeline.destroy());
  resumeAsking(ctx, box, place);
}
