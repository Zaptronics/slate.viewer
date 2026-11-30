<script lang="ts">
  /**
   * A CSV or TSV file as a spreadsheet grid (0.58.0), shown in Preview in place of its text.
   * Tabulator (MIT) draws it, loaded only when a grid first opens: frozen header and row numbers,
   * columns that resize and sort, filters, and cell ranges you select and copy as in a spreadsheet.
   * The grid only reads: the text is changed in Edit or Source, as before.
   */
  import { onDestroy } from 'svelte';
  import { parseCsv, columnLetter, cellNumber, isNumberColumn, DELIMITER_NAMES, type ParsedTable } from './csv';

  let { text, fileName, onShowText }: { text: string; fileName: string; onShowText: () => void } = $props();

  const HEADER_KEY = 'slate-viewer.grid.header';
  const FILTERS_KEY = 'slate-viewer.grid.filters';
  const stored = (key: string, fallback: boolean) => { try { const v = localStorage.getItem(key); return v === null ? fallback : v === 'on'; } catch { return fallback; } };
  const store = (key: string, on: boolean) => { try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* private mode */ } };

  let header = $state(stored(HEADER_KEY, true));
  let filters = $state(stored(FILTERS_KEY, false));
  let problem = $state('');
  let loading = $state(true);
  let shown = $state(0);
  let container = $state<HTMLElement | null>(null);

  const table: ParsedTable = $derived(parseCsv(text, { fileName }));
  const dataRows = $derived(header && table.rows.length ? table.rows.length - 1 : table.rows.length);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let grid: any = null;
  let generation = 0;

  function destroyGrid() {
    try { grid?.destroy(); } catch { /* already gone */ }
    grid = null;
  }

  async function build(el: HTMLElement, t: ParsedTable, withHeader: boolean, withFilters: boolean) {
    const mine = ++generation;
    problem = '';
    try {
      const [{ TabulatorFull }] = await Promise.all([
        import('tabulator-tables'),
        import('tabulator-tables/dist/css/tabulator_simple.min.css'),
      ]);
      if (mine !== generation) return;
      const titles = withHeader && t.rows.length ? t.rows[0] : [];
      const body = withHeader ? t.rows.slice(1) : t.rows;
      const data = body.map((r, i) => {
        const o: Record<string, string | number> = { _n: i + 1 };
        for (let c = 0; c < t.columns; c++) o['c' + c] = r[c] ?? '';
        return o;
      });
      const sample = body.slice(0, 2000);
      const columns = Array.from({ length: t.columns }, (_, c) => {
        const letter = columnLetter(c);
        const title = (titles[c] ?? '').trim() || letter;
        const numeric = isNumberColumn(sample.map(r => r[c] ?? ''));
        return {
          title, field: 'c' + c,
          headerTooltip: title === letter ? letter : `${letter}: ${title}`,
          hozAlign: numeric ? 'right' : 'left',
          sorter: numeric
            ? (a: string, b: string) => {
              const x = cellNumber(a), y = cellNumber(b);
              return (Number.isNaN(x) ? -Infinity : x) - (Number.isNaN(y) ? -Infinity : y);
            }
            : 'alphanum',
          headerFilter: withFilters ? 'input' : undefined,
          headerFilterPlaceholder: 'Filter',
        };
      });
      destroyGrid();
      grid = new TabulatorFull(el, {
        data, columns,
        height: '100%',
        layout: 'fitData',
        renderHorizontal: 'virtual',
        placeholder: 'No rows',
        rowHeader: {
          formatter: (cell: { getData: () => { _n: number } }) => String(cell.getData()._n),
          headerSort: false, hozAlign: 'right', resizable: false, frozen: true, width: 56, cssClass: 'grid-rownum',
        },
        columnDefaults: { resizable: true, minWidth: 48, maxInitialWidth: 320, tooltip: true, headerSortTristate: true },
        selectableRange: 1,
        selectableRangeColumns: true,
        selectableRangeRows: true,
        selectableRangeClearCells: false,
        clipboard: 'copy',
        clipboardCopyStyled: false,
        clipboardCopyConfig: { rowHeaders: false, columnHeaders: false },
        clipboardCopyRowRange: 'range',
        headerFilterLiveFilterDelay: 200,
      });
      shown = data.length;
      grid.on('dataFiltered', (_filters: unknown, rows: unknown[]) => { shown = rows.length; });
    } catch (error) {
      if (mine === generation) problem = `The grid couldn't be shown: ${error instanceof Error ? error.message : error}`;
    } finally {
      if (mine === generation) loading = false;
    }
  }

  $effect(() => {
    if (container) void build(container, table, header, filters);
  });

  onDestroy(() => { generation++; destroyGrid(); });

  function toggleHeader() { header = !header; store(HEADER_KEY, header); }
  function toggleFilters() { filters = !filters; store(FILTERS_KEY, filters); }
</script>

<div class="grid-view" role="region" aria-label="Grid of {fileName.slice(fileName.lastIndexOf('/') + 1)}">
  <div class="grid-bar">
    <span class="grid-count">
      {dataRows.toLocaleString()} {dataRows === 1 ? 'row' : 'rows'} × {table.columns} {table.columns === 1 ? 'column' : 'columns'}{#if filters && shown !== dataRows}, {shown.toLocaleString()} shown{/if}
      · {DELIMITER_NAMES[table.delimiter]}-separated{#if table.truncated} · first {table.rows.length.toLocaleString()} rows only{/if}
    </span>
    <span class="grid-actions">
      <label title="Use the first row as the column titles"><input type="checkbox" checked={header} onchange={toggleHeader} /> First row is titles</label>
      <button type="button" class:on={filters} aria-pressed={filters} onclick={toggleFilters} title="A filter box under each column title">Filters</button>
      <button type="button" onclick={onShowText} title="Show the file as text">Show as Text</button>
    </span>
  </div>
  {#if problem}
    <p class="grid-problem">{problem}</p>
  {:else if loading}
    <p class="grid-loading">Loading the grid…</p>
  {/if}
  <div class="grid-frame" bind:this={container}></div>
</div>

<style>
  .grid-view {
    position: absolute; inset: 0; z-index: 4; display: flex; flex-direction: column;
    background: var(--side-bg); color: var(--side-fg); font: 13px/1.35 Inter, "Segoe UI", system-ui, sans-serif;
  }
  .grid-bar {
    flex: none; display: flex; align-items: center; gap: 10px; padding: 6px 10px 6px 14px; min-width: 0;
    border-bottom: 1px solid var(--side-border); flex-wrap: wrap;
  }
  .grid-count { color: var(--side-muted); min-width: 0; }
  .grid-actions { margin-left: auto; display: flex; align-items: center; gap: 8px; flex: none; }
  .grid-actions label { display: flex; align-items: center; gap: 4px; color: var(--side-fg); cursor: pointer; }
  .grid-actions button {
    font: inherit; color: var(--side-fg); background: var(--side-input); border: 1px solid var(--side-border);
    border-radius: 6px; padding: 3px 9px; cursor: pointer;
  }
  .grid-actions button:hover { background: var(--side-hover); }
  .grid-actions button.on { background: var(--side-accent-soft); border-color: var(--side-accent); }
  .grid-problem, .grid-loading { margin: 10px 14px; color: var(--side-muted); }
  .grid-frame { flex: 1; min-height: 0; }

  /* Tabulator's simple theme, in the app's colours (light, paper and dark). */
  .grid-frame :global(.tabulator) {
    border: 0; background: var(--side-bg); color: var(--side-fg); font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  .grid-frame :global(.tabulator .tabulator-header),
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col),
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col.tabulator-sortable:hover) {
    background: var(--side-bar); color: var(--side-fg); border-color: var(--side-border);
  }
  .grid-frame :global(.tabulator .tabulator-header) { border-bottom: 1px solid var(--side-border); font-weight: 600; }
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col .tabulator-header-filter input) {
    width: 100%; box-sizing: border-box; font: inherit; font-weight: 400; color: var(--side-fg);
    background: var(--side-input); border: 1px solid var(--side-border); border-radius: 4px; padding: 2px 5px;
  }
  .grid-frame :global(.tabulator .tabulator-tableholder) { background: var(--side-bg); }
  .grid-frame :global(.tabulator-row),
  .grid-frame :global(.tabulator-row.tabulator-row-even) { background: var(--side-input); color: var(--side-fg); border-bottom: 1px solid var(--side-border); }
  .grid-frame :global(.tabulator-row.tabulator-row-even) { background: var(--side-bg); }
  .grid-frame :global(.tabulator-row .tabulator-cell) { border-right: 1px solid var(--side-border); padding: 3px 6px; }
  .grid-frame :global(.tabulator-row .tabulator-cell.tabulator-row-header),
  .grid-frame :global(.tabulator-row .tabulator-cell.grid-rownum) {
    background: var(--side-bar); color: var(--side-muted); border-right: 1px solid var(--side-border);
  }
  .grid-frame :global(.tabulator-row .tabulator-cell.tabulator-range-selected:not(.tabulator-range-only-cell-selected):not(.tabulator-range-row-header)) {
    background: var(--side-accent-soft);
  }
  .grid-frame :global(.tabulator .tabulator-cell.tabulator-range-only-cell-selected) {
    box-shadow: inset 0 0 0 2px var(--side-accent);
  }
  .grid-frame :global(.tabulator-row.tabulator-range-selected .tabulator-cell.tabulator-range-row-header),
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col.tabulator-range-selected),
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col.tabulator-range-highlight),
  .grid-frame :global(.tabulator-row.tabulator-range-highlight .tabulator-cell.tabulator-range-row-header) {
    background: var(--side-accent-soft); color: var(--side-fg);
  }
  .grid-frame :global(.tabulator .tabulator-placeholder .tabulator-placeholder-contents) { color: var(--side-muted); }
</style>
