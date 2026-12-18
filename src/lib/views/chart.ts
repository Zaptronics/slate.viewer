// A base's chart view (0.101.0, Obsidian release L, roadmap phase 7, reporting): the notes counted
// or summed by a property, as a bar, line, pie or doughnut chart, with the numbers in a table under
// it. With the view grouped, each group is its own series (stacked bars with stacked: true).
// Chart.js (MIT), as Slate's ```chart blocks use.
//
// The view's keys in the base (all optional):
//   chart: bar            bar, line, pie or doughnut
//   x: note.status        what the notes are counted by (default: the view's group, else the first column)
//   y: note.hours         the number summed (default: none, the notes are counted)
//   summary: sum          count, sum, average, min or max (default: sum with y, else count)
//   by: month             for dates on x: day (default), month or year
//   stacked: true

import { Chart, registerables } from 'chart.js';
import './views.css';
import { PALETTE, categoryOf, chartData, linkNames, numberOf, propertyId, summaryOf, type Summary } from './model';
import { el, keep, rowsOf, valueOf, type Scope, type ViewContext } from './shared';

Chart.register(...registerables);

const TYPES = ['bar', 'line', 'pie', 'doughnut'];
const TYPE_LABELS: Record<string, string> = { bar: 'Bars', line: 'Line', pie: 'Pie', doughnut: 'Doughnut' };
const SUMMARIES: Summary[] = ['sum', 'average', 'min', 'max'];

/** A group's label as a name: "[[Alex]]" shows as Alex. */
const plain = (label: string) => (/^\[\[.*\]\]$/.test(label.trim()) ? linkNames(label)[0] || label : label);

/** The properties the notes hold (and the view's columns), for the pickers. */
function propertiesOf(ctx: ViewContext, rows: Scope[]): { all: string[]; numbers: string[] } {
  const all = new Set<string>(ctx.result.columns.filter(c => c !== 'file.name'));
  for (const scope of rows.slice(0, 300)) for (const k of Object.keys(scope.row.values || {})) if (!['file', 'folder', 'name'].includes(k)) all.add(`note.${k}`);
  all.add('file.folder');
  const numbers = [...all].filter(id => {
    let n = 0, other = 0;
    for (const scope of rows.slice(0, 300)) {
      const v = valueOf(ctx, id, scope);
      if (v === null || v === '') continue;
      if (numberOf(v) !== null) n++; else other++;
    }
    return n > 0 && n >= other;
  });
  return { all: [...all], numbers };
}

/**
 * The chart's own bar (0.101.2): what kind of chart, what the notes are counted by, and count or
 * sum of a number. A change is the view's (kept in the base when it can be, else until reload).
 */
function chartBar(ctx: ViewContext, keys: ReturnType<typeof chartKeys>): HTMLElement {
  const bar = el('div', 'mt-view-bar mt-chart-bar');
  const rows = rowsOf(ctx);
  const { all, numbers } = propertiesOf(ctx, rows);
  const pick = (label: string, options: [string, string][], value: string, change: (v: string) => void) => {
    const wrap = el('label', 'mt-view-pick');
    const s = el('select');
    for (const [v, t] of options) { const o = el('option', '', t); o.value = v; s.append(o); }
    s.value = value;
    s.addEventListener('change', () => change(s.value));
    wrap.append(el('span', '', label), s);
    return wrap;
  };
  const save = (change: (raw: Record<string, unknown>) => void) => void ctx.saveView(change);
  bar.append(
    pick('Chart', TYPES.map(t => [t, TYPE_LABELS[t]]), keys.type, v => save(raw => { raw.chart = v; })),
    pick('By', all.map(id => [id, ctx.label(id)]), keys.x, v => save(raw => { raw.x = v; })),
    pick('Show', [['count', 'Number of notes'], ...numbers.flatMap(id => SUMMARIES.map(sm => [`${sm}\u0000${id}`, `${sm[0].toUpperCase()}${sm.slice(1)} of ${ctx.label(id)}`] as [string, string]))],
      keys.summary === 'count' || !keys.y ? 'count' : `${keys.summary}\u0000${keys.y}`,
      v => save(raw => {
        if (v === 'count') { delete raw.y; delete raw.summary; return; }
        const [sm, id] = v.split('\u0000');
        raw.y = id;
        raw.summary = sm;
      })),
  );
  if (keys.type === 'bar' && ctx.view.groupBy?.property) {
    const wrap = el('label', 'mt-view-pick');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = keys.stacked;
    box.addEventListener('change', () => save(raw => { raw.stacked = box.checked; }));
    wrap.append(box, el('span', '', 'Stacked'));
    bar.append(wrap);
  }
  return bar;
}

export function chartKeys(ctx: ViewContext): { type: string; x: string; y: string; summary: Summary; by: '' | 'month' | 'year'; stacked: boolean } {
  const raw = ctx.view.raw || {};
  const type = TYPES.includes(String(raw.chart || '').toLowerCase()) ? String(raw.chart).toLowerCase() : 'bar';
  const groupBy = ctx.view.groupBy?.property || '';
  let x = propertyId(raw.x);
  if (!x) x = groupBy || ctx.result.columns.find(c => c !== 'file.name') || 'file.folder';
  const y = propertyId(raw.y);
  const by = String(raw.by || '').toLowerCase();
  return {
    type,
    x,
    y,
    summary: summaryOf(raw.summary) || (y ? 'sum' : 'count'),
    by: by === 'month' || by === 'year' ? by : '',
    stacked: raw.stacked === true || String(raw.stacked) === 'true',
  };
}

export function draw(body: HTMLElement, ctx: ViewContext): void {
  const keys = chartKeys(ctx);
  const box = el('div', 'mt-view mt-chart');
  body.append(box);
  box.append(chartBar(ctx, keys));
  const grouped = Boolean(ctx.view.groupBy?.property) && ctx.view.groupBy?.property !== keys.x && keys.type !== 'pie' && keys.type !== 'doughnut';
  const groups = (grouped ? ctx.result.groups.map(g => ({ label: plain(g.label || '(none)'), rows: g.rows })) : [{ label: keys.y ? ctx.label(keys.y) : 'Notes', rows: rowsOf(ctx) }])
    .map(g => ({ label: g.label, points: g.rows.map(scope => ({ x: categoryOf(valueOf(ctx, keys.x, scope), keys.by), y: keys.y ? numberOf(valueOf(ctx, keys.y, scope)) : null })) }));
  const data = chartData(groups, keys.summary);
  if (!data.labels.length) {
    box.append(el('div', 'slate-card-message', 'No notes to chart.'));
    return;
  }
  const what = `${keys.summary === 'count' ? 'Notes' : `${keys.summary[0].toUpperCase()}${keys.summary.slice(1)} of ${ctx.label(keys.y)}`} by ${ctx.label(keys.x)}`;
  const figure = el('figure', 'mt-chart-figure');
  const canvasBox = el('div', 'mt-chart-canvas');
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', what);
  canvasBox.append(canvas);
  figure.append(el('figcaption', 'mt-chart-caption', what), canvasBox);
  box.append(figure);

  const style = getComputedStyle(body);
  const text = style.getPropertyValue('--text').trim() || '#444';
  const grid = style.getPropertyValue('--border').trim() || 'rgba(0,0,0,.1)';
  const round = keys.type === 'pie' || keys.type === 'doughnut';
  const chart = new Chart(canvas, {
    type: keys.type as 'bar',
    data: {
      labels: data.labels,
      datasets: data.series.map((s, i) => ({
        label: s.label,
        data: s.values,
        // One series of bars: each bar its own colour (0.101.2), as a pie's slices are.
        backgroundColor: round || (keys.type === 'bar' && data.series.length === 1) ? data.labels.map((_, j) => PALETTE[j % PALETTE.length]) : PALETTE[i % PALETTE.length],
        borderColor: round ? 'transparent' : keys.type === 'bar' && data.series.length === 1 ? data.labels.map((_, j) => PALETTE[j % PALETTE.length]) : PALETTE[i % PALETTE.length],
        borderWidth: round ? 0 : 2,
        tension: 0.25,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      color: text,
      plugins: { legend: { display: round || data.series.length > 1, labels: { color: text } } },
      scales: round ? {} : {
        x: { stacked: keys.stacked, ticks: { color: text }, grid: { color: grid } },
        y: { stacked: keys.stacked, beginAtZero: true, ticks: { color: text }, grid: { color: grid } },
      },
    },
  });
  keep(canvas, () => chart.destroy());

  // The numbers, as a table (read by screen readers, copied into reports).
  const table = el('table', 'mt-chart-table');
  const head = el('tr');
  head.append(el('th', '', ctx.label(keys.x)));
  for (const s of data.series) head.append(el('th', '', s.label));
  if (data.series.length > 1) head.append(el('th', '', 'Total'));
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  data.labels.forEach((label, i) => {
    const tr = el('tr');
    tr.append(el('td', '', label));
    let total = 0;
    for (const s of data.series) {
      tr.append(el('td', 'is-number', String(s.values[i])));
      total += s.values[i];
    }
    if (data.series.length > 1) tr.append(el('td', 'is-number', String(Math.round(total * 1e6) / 1e6)));
    tbody.append(tr);
  });
  table.append(thead, tbody);
  const details = el('details', 'mt-chart-numbers');
  details.append(el('summary', '', 'Numbers'), table);
  box.append(details);
}
