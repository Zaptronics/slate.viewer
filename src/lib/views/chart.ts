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
import { PALETTE, categoryOf, chartData, numberOf, propertyId, summaryOf, type Summary } from './model';
import { el, keep, rowsOf, valueOf, type ViewContext } from './shared';

Chart.register(...registerables);

const TYPES = ['bar', 'line', 'pie', 'doughnut'];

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
  const grouped = Boolean(ctx.view.groupBy?.property) && ctx.view.groupBy?.property !== keys.x && keys.type !== 'pie' && keys.type !== 'doughnut';
  const groups = (grouped ? ctx.result.groups.map(g => ({ label: g.label || '(none)', rows: g.rows })) : [{ label: keys.y ? ctx.label(keys.y) : 'Notes', rows: rowsOf(ctx) }])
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
        backgroundColor: round ? data.labels.map((_, j) => PALETTE[j % PALETTE.length]) : PALETTE[i % PALETTE.length],
        borderColor: round ? 'transparent' : PALETTE[i % PALETTE.length],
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
