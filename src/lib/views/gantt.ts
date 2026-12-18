// A base's Gantt view (0.101.0, Obsidian release L, roadmap phase 6): the notes as bars from start
// to end with their progress and arrows to the notes they wait for. Drag a bar to move it, its
// ends to change them, its progress handle to change progress; click a bar for its details and
// Open. Frappe Gantt (MIT).
//
// The view's keys are the timeline's (start, end, title, dependsOn, progress, colorBy) and
// zoom: Day, Week, Month or Year.

import Gantt from 'frappe-gantt';
// Frappe Gantt's stylesheet is not in its package exports: by path (also from a composing build).
import '../../../node_modules/frappe-gantt/dist/frappe-gantt.css';
import './views.css';
import { dayOf, escapeHtml, fromLocal, writableName } from './model';
import { barChange, barKeys, barLegend, barsOf, type Bar } from './timeline';
import { el, keep, placeOf, writeNote, type ViewContext } from './shared';

const ZOOMS = ['Day', 'Week', 'Month', 'Year'];

export function draw(body: HTMLElement, ctx: ViewContext): void {
  const keys = barKeys(ctx);
  const box = el('div', 'mt-view mt-gantt');
  body.append(box);
  if (!keys.start) {
    box.append(el('div', 'slate-card-message', 'This Gantt chart needs a date: add start: note.<date property> to the view, or give the notes a start or due property.'));
    return;
  }
  const bars = barsOf(ctx, keys);
  if (!bars.length) {
    box.append(el('div', 'slate-card-message', 'No notes with a date here yet.'));
    return;
  }
  const place = placeOf(ctx, 'gantt');
  const zoom = (place.zoom as string) || ZOOMS.find(z => z.toLowerCase() === String(ctx.view.raw?.zoom || '').toLowerCase()) || 'Week';
  // Frappe Gantt puts a name in as HTML and wants plain ids: give it both.
  const idOf = new Map(bars.map((b, i) => [b.id, `t${i}`]));
  const barOf = new Map(bars.map((b, i) => [`t${i}`, b]));
  const tasks = bars.map((b, i) => ({
    id: `t${i}`,
    name: escapeHtml(b.name),
    start: b.start,
    end: b.end,
    progress: b.progress,
    dependencies: b.depends_on.map(p => idOf.get(p)).filter(Boolean).join(', '),
    custom_class: [b.custom_class, b.done ? 'is-done' : ''].filter(Boolean).join(' '),
  }));
  const holder = el('div', 'mt-gantt-box');
  box.append(holder);
  const progressName = writableName(keys.progress);
  const canMove = ctx.editable && Boolean(writableName(keys.start));
  const gantt = new Gantt(holder, tasks, {
    view_mode: zoom,
    view_mode_select: true,
    today_button: true,
    readonly_dates: !canMove,
    readonly_progress: !(ctx.editable && progressName),
    readonly: !canMove && !(ctx.editable && progressName),
    container_height: tasks.length > 14 ? 640 : 'auto',
    scroll_to: bars.reduce((a, b) => (a.start < b.start ? a : b)).start,
    language: 'en',
    popup_on: 'click',
    popup: ({ task, set_title, set_subtitle, set_details, add_action }: { task: { id: string }; set_title(h: string): void; set_subtitle(h: string): void; set_details(h: string): void; add_action(h: string, f: () => void): void }) => {
      const bar = barOf.get(task.id);
      if (!bar) return false;
      set_title(escapeHtml(bar.name));
      set_subtitle(escapeHtml(bar.start === bar.end ? bar.start : `${bar.start} → ${bar.end}`));
      set_details(keys.progress ? `${bar.progress}% done` : '');
      add_action('Open', () => ctx.openFile(bar.scope.file.path));
      return undefined;
    },
    on_view_change: (mode: { name: string }) => { place.zoom = mode.name; },
    on_date_change: (task: { id: string }, start: Date, end: Date) => {
      const bar = barOf.get(task.id);
      if (!bar) return;
      const dates = { start: dayOf(fromLocal(start, true)), end: dayOf(fromLocal(end, true)) };
      const changed: { start?: string; end?: string } = {};
      if (dates.start !== bar.start) changed.start = dates.start;
      if (dates.end !== bar.end) changed.end = dates.end;
      const set = barChange(keys, bar as Bar, changed);
      if (Object.keys(set).length) window.setTimeout(() => void writeNote(ctx, bar.scope, set), 0);
    },
    on_progress_change: (task: { id: string }, progress: number) => {
      const bar = barOf.get(task.id);
      if (!bar || !progressName) return;
      window.setTimeout(() => void writeNote(ctx, bar.scope, { [progressName]: Math.round(progress) }), 0);
    },
  });
  const legend = barLegend(ctx, keys);
  if (legend) box.append(legend);
  keep(holder, () => holder.replaceChildren());
  void gantt;
}
