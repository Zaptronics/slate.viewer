<script lang="ts">
  /**
   * A CSV or TSV file as a spreadsheet grid (0.58.0), shown in Preview and Edit in place of its
   * text; Source shows the text. Tabulator (MIT) draws it, loaded only when a grid first opens:
   * frozen header and row numbers, columns that resize and sort, filters, and cell ranges you select
   * and copy as in a spreadsheet.
   *
   * 0.60.0 (Dave): the grid takes the app's colours (Tabulator is mounted on an inner element, so
   * the theme rules below reach it), the toolbar is icon buttons like the title bar's, Ctrl+A
   * selects the whole sheet, Ctrl+C copies the selection as Excel pastes it (with the titles when
   * the selection starts at the top), a selection's numbers show count, sum, average, min and max
   * in the status line, and in Edit (`editable`) cells change (double-click, F2 or Enter; Delete
   * clears), Ctrl+V pastes a block from Excel (adding rows and columns as needed), rows and columns
   * are added and deleted, and Ctrl+Z undoes. Every change goes back as the file's text through
   * `onChange`, which the app saves like any other edit.
   */
  import { onDestroy } from 'svelte';
  import { parseCsv, columnLetter, cellNumber, isNumberColumn, numberStats, toTsv, toCsv, DELIMITER_NAMES, type NumberStats, type ParsedTable } from './csv';

  let { text, fileName, editable = false, onChange }: { text: string; fileName: string; editable?: boolean; onChange?: (text: string) => void } = $props();

  const HEADER_KEY = 'slate-viewer.grid.header';
  const FILTERS_KEY = 'slate-viewer.grid.filters';
  const stored = (key: string, fallback: boolean) => { try { const v = localStorage.getItem(key); return v === null ? fallback : v === 'on'; } catch { return fallback; } };
  const store = (key: string, on: boolean) => { try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* private mode */ } };

  let header = $state(stored(HEADER_KEY, true));
  let filters = $state(stored(FILTERS_KEY, false));
  let problem = $state('');
  let loading = $state(true);
  let shown = $state(0);
  let stats = $state<NumberStats | null>(null);
  let selected = $state(0);
  let note = $state('');
  let container = $state<HTMLElement | null>(null);

  const table: ParsedTable = $derived(parseCsv(text, { fileName }));
  const dataRows = $derived(header && table.rows.length ? table.rows.length - 1 : table.rows.length);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Any = any;
  let grid: Any = null;
  let generation = 0;
  /** Read by each column's `editable`, so switching Edit on and off needs no rebuild. */
  let canEdit = false;
  $effect(() => { canEdit = editable; });

  // What the grid was built from, and what it last sent back, so its own changes don't rebuild it.
  let built = { text: '', header: true, filters: false };
  let emitted: string | null = null;
  /** The titles row as the file has it (by field), so an empty title stays empty though it shows A, B, C. */
  let rawTitles = new Map<string, string>();
  let titlesLength = 0;
  let nextColumn = 0;
  let delimiter: ParsedTable['delimiter'] = ',';
  let endsWithNewline = true;

  const isDataField = (f: unknown): f is string => typeof f === 'string' && /^c\d+$/.test(f);
  const flash = (message: string) => { note = message; setTimeout(() => { if (note === message) note = ''; }, 2500); };

  function destroyGrid() {
    try { grid?.destroy(); } catch { /* already gone */ }
    grid = null;
  }

  // ---- Selection: what it holds, its numbers, copying it, selecting everything ----------

  /** The selected range's data fields and rows, or null. */
  function selection(): { range: Any; fields: string[]; rows: Any[] } | null {
    const range = grid?.getRanges?.()?.[0];
    if (!range) return null;
    const fields = range.getColumns().map((c: Any) => c.getField()).filter(isDataField);
    return { range, fields, rows: range.getRows() };
  }

  /** At most this many cells are summed, so selecting a huge sheet stays quick. */
  const MAX_STATS_CELLS = 2_000_000;

  function updateStats() {
    const s = selection();
    if (!s || !s.fields.length) { stats = null; selected = 0; return; }
    selected = s.fields.length * s.rows.length;
    if (selected < 2 || selected > MAX_STATS_CELLS) { stats = null; return; }
    const values: string[] = [];
    for (const row of s.rows) {
      const data = row.getData();
      for (const f of s.fields) values.push(String(data[f] ?? ''));
    }
    stats = numberStats(values);
  }

  const titleOf = (field: string) => grid?.getColumn(field)?.getDefinition().title ?? '';

  async function copySelection() {
    const s = selection();
    if (!s || !s.fields.length) return;
    const rows: string[][] = s.rows.map((row: Any) => { const d = row.getData(); return s.fields.map(f => String(d[f] ?? '')); });
    // The titles go with it when the selection starts at the top, as when copying from Excel.
    const withTitles = header && s.range.getTopEdge() === 0;
    if (withTitles) rows.unshift(s.fields.map(f => rawTitles.get(f) ?? titleOf(f)));
    try {
      await navigator.clipboard.writeText(toTsv(rows));
      flash(`Copied ${rows.length.toLocaleString()} ${rows.length === 1 ? 'row' : 'rows'}${withTitles ? ' with titles' : ''}`);
    } catch {
      flash("Couldn't copy: the browser refused the clipboard");
    }
  }

  function dataFields(): string[] {
    return (grid?.getColumns() ?? []).map((c: Any) => c.getField()).filter(isDataField);
  }

  function selectAll() {
    const rows = grid?.getRows('active') ?? [];
    const fields = dataFields();
    if (!rows.length || !fields.length) return;
    const first = rows[0].getCell(fields[0]);
    const last = rows[rows.length - 1].getCell(fields[fields.length - 1]);
    const current = grid.getRanges()[0];
    if (current) current.setBounds(first, last);
    else void grid.addRange(first, last);
    updateStats();
  }

  // ---- Editing (Edit mode) ---------------------------------------------------------------

  /** The grid as the file's text: rows in the file's order, whatever the sort or filter shows. */
  function currentText(): string {
    const fields = dataFields();
    const trim = (cells: string[], length: number | undefined) => {
      // A row the file had shorter keeps its length when what was added past it is empty.
      if (length === undefined) return cells;
      let end = cells.length;
      while (end > length && cells[end - 1] === '') end--;
      return cells.slice(0, end);
    };
    const rows: string[][] = grid.getData().map((d: Any) => trim(fields.map(f => String(d[f] ?? '')), d._len));
    if (header) rows.unshift(trim(fields.map(f => rawTitles.get(f) ?? ''), titlesLength));
    const out = toCsv(rows, delimiter);
    return endsWithNewline ? out : out.slice(0, -1);
  }

  let emitTimer: ReturnType<typeof setTimeout> | undefined;
  function changed() {
    if (!canEdit || !onChange) return;
    clearTimeout(emitTimer);
    emitTimer = setTimeout(() => {
      if (!grid) return;
      emitted = currentText();
      onChange?.(emitted);
      updateStats();
    }, 120);
  }

  function columnDefinition(field: string, title: string, numeric: boolean, withFilters: boolean) {
    const letter = columnLetter(Number(field.slice(1)));
    return {
      title, field,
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
      editor: 'input',
      editable: () => canEdit,
    };
  }

  /** Index of a row among those shown (sorted and filtered), by its data. */
  function shownIndex(rows: Any[], row: Any): number {
    const data = row.getData();
    return rows.findIndex(r => r.getData() === data);
  }

  async function addColumns(count: number, after?: string): Promise<string[]> {
    const added: string[] = [];
    let anchor = after;
    for (let i = 0; i < count; i++) {
      const field = 'c' + nextColumn++;
      rawTitles.set(field, '');
      await grid.addColumn(columnDefinition(field, columnLetter(Number(field.slice(1))), false, filters), false, anchor);
      anchor = field;
      added.push(field);
    }
    return added;
  }

  async function insertRow() {
    if (!canEdit) return;
    const s = selection();
    const below = s?.rows[s.rows.length - 1];
    const row = await grid.addRow({}, false, below);
    changed();
    const first = dataFields()[0];
    if (first) row.getCell(first)?.edit?.(true);
  }

  function deleteRows() {
    if (!canEdit) return;
    const s = selection();
    if (!s?.rows.length) return;
    for (const row of s.rows) row.delete();
    changed();
  }

  async function insertColumn() {
    if (!canEdit) return;
    const s = selection();
    await addColumns(1, s?.fields[s.fields.length - 1]);
    changed();
  }

  function deleteColumns() {
    if (!canEdit) return;
    const s = selection();
    if (!s?.fields.length) return;
    if (s.fields.length >= dataFields().length) { flash('A sheet keeps at least one column'); return; }
    for (const f of s.fields) { grid.getColumn(f)?.delete(); rawTitles.delete(f); }
    changed();
  }

  /** Ctrl+V: a block from Excel (tab-separated) goes in from the selection's top-left cell, growing the sheet as needed. */
  async function paste(clip: string) {
    const s = selection();
    if (!s || !s.fields.length) { flash('Select the cell to paste into first'); return; }
    const block = parseCsv(clip, { delimiter: '\t' }).rows;
    if (!block.length) return;
    let fields = dataFields();
    const startCol = fields.indexOf(s.fields[0]);
    const wide = Math.max(...block.map(r => r.length));
    if (startCol + wide > fields.length) {
      await addColumns(startCol + wide - fields.length, fields[fields.length - 1]);
      fields = dataFields();
    }
    let rows = grid.getRows('active');
    const startRow = shownIndex(rows, s.rows[0]);
    for (let extra = startRow + block.length - rows.length; extra > 0; extra--) await grid.addRow({}, false);
    rows = grid.getRows('active');
    grid.blockRedraw();
    try {
      block.forEach((cells, i) => {
        const row = rows[startRow + i];
        if (!row) return;
        const update: Record<string, string> = {};
        cells.forEach((v, j) => { const f = fields[startCol + j]; if (f) update[f] = v; });
        row.updateData(update);
      });
    } finally {
      grid.restoreRedraw();
    }
    changed();
    flash(`Pasted ${block.length.toLocaleString()} ${block.length === 1 ? 'row' : 'rows'}`);
  }

  function clearSelection() {
    const s = selection();
    if (!s) return;
    s.range.clearValues();
    changed();
  }

  function editSelected() {
    const s = selection();
    const cell = s && s.fields.length ? s.rows[0]?.getCell(s.fields[0]) : null;
    cell?.edit?.(true);
  }

  const editingNow = () => !!container?.querySelector('.tabulator-editing');

  function onKeydown(event: KeyboardEvent) {
    if (!grid) return;
    // Typing in a filter box or a cell being edited keeps its own keys.
    if ((event.target as Element | null)?.closest?.('input, textarea, select') || editingNow()) return;
    const mod = (event.ctrlKey || event.metaKey) && !event.altKey;
    const key = event.key.toLowerCase();
    const take = () => { event.preventDefault(); event.stopPropagation(); };
    if (mod && key === 'a') { take(); selectAll(); }
    else if (mod && key === 'c') { take(); void copySelection(); }
    else if (!canEdit) return;
    else if (!mod && (event.key === 'Delete' || event.key === 'Backspace')) { take(); clearSelection(); }
    else if (!mod && (event.key === 'F2' || event.key === 'Enter')) { take(); editSelected(); }
    else if (mod && key === 'z') { take(); if (event.shiftKey) grid.redo(); else grid.undo(); changed(); }
    else if (mod && key === 'y') { take(); grid.redo(); changed(); }
  }

  function onPaste(event: ClipboardEvent) {
    if (!grid || (event.target as Element | null)?.closest?.('input, textarea') || editingNow()) return;
    event.preventDefault();
    event.stopPropagation();
    if (!canEdit) { flash('Switch to Edit to change the sheet'); return; }
    void paste(event.clipboardData?.getData('text/plain') ?? '');
  }

  // ---- Building the grid ---------------------------------------------------------------

  async function build(el: HTMLElement, source: string, withHeader: boolean, withFilters: boolean) {
    const mine = ++generation;
    problem = '';
    try {
      const [{ TabulatorFull }] = await Promise.all([
        import('tabulator-tables'),
        import('tabulator-tables/dist/css/tabulator_simple.min.css'),
      ]);
      if (mine !== generation) return;
      const t = parseCsv(source, { fileName });
      delimiter = t.delimiter;
      endsWithNewline = source === '' || source.endsWith('\n');
      const firstRow = withHeader && t.rows.length ? t.rows[0] : [];
      titlesLength = firstRow.length;
      const body = withHeader ? t.rows.slice(1) : t.rows;
      const columns = Math.max(t.columns, 1);
      nextColumn = columns;
      const data = body.map((r, i) => {
        const o: Record<string, string | number> = { _n: i + 1, _len: r.length };
        for (let c = 0; c < columns; c++) o['c' + c] = r[c] ?? '';
        return o;
      });
      const sample = body.slice(0, 2000);
      rawTitles = new Map();
      const definitions = Array.from({ length: columns }, (_, c) => {
        const field = 'c' + c;
        rawTitles.set(field, firstRow[c] ?? '');
        const title = (firstRow[c] ?? '').trim() || columnLetter(c);
        return columnDefinition(field, title, isNumberColumn(sample.map(r => r[c] ?? '')), withFilters);
      });
      destroyGrid();
      stats = null;
      selected = 0;
      grid = new TabulatorFull(el, {
        data, columns: definitions,
        height: '100%',
        layout: 'fitData',
        renderHorizontal: 'virtual',
        placeholder: 'No rows',
        rowHeader: {
          formatter: (cell: { getData: () => { _n?: number } }) => (cell.getData()._n ? String(cell.getData()._n) : ''),
          headerSort: false, hozAlign: 'right', resizable: false, frozen: true, width: 56, cssClass: 'grid-rownum',
        },
        columnDefaults: { resizable: true, minWidth: 48, maxInitialWidth: 320, tooltip: true, headerSortTristate: true },
        selectableRange: 1,
        selectableRangeColumns: true,
        selectableRangeRows: true,
        selectableRangeClearCells: false,
        selectableRangeClearCellsValue: '',
        editTriggerEvent: 'dblclick',
        history: true,
        // Ctrl+C and Ctrl+V are ours (copySelection, paste), so titles go with a copy and a paste grows the sheet.
        clipboard: false,
        headerFilterLiveFilterDelay: 200,
      });
      built = { text: source, header: withHeader, filters: withFilters };
      emitted = null;
      shown = data.length;
      grid.on('dataFiltered', (_filters: unknown, rows: unknown[]) => { shown = rows.length; });
      for (const event of ['rangeAdded', 'rangeChanged', 'rangeRemoved']) grid.on(event, updateStats);
      grid.on('cellEdited', changed);
      grid.on('rowDeleted', changed);
      grid.on('historyUndo', changed);
      grid.on('historyRedo', changed);
      grid.on('columnTitleChanged', (column: Any) => { const f = column.getField(); if (isDataField(f)) { rawTitles.set(f, column.getDefinition().title ?? ''); changed(); } });
    } catch (error) {
      if (mine === generation) problem = `The grid couldn't be shown: ${error instanceof Error ? error.message : error}`;
    } finally {
      if (mine === generation) loading = false;
    }
  }

  $effect(() => {
    const el = container, source = text, withHeader = header, withFilters = filters;
    if (!el) return;
    // The text this grid sent back, or the one it was built from: nothing to redraw.
    if (grid && (source === emitted || source === built.text) && withHeader === built.header && withFilters === built.filters) return;
    // A rebuild (titles, filters) keeps the edits: it starts from the grid's own latest text.
    void build(el, emitted !== null && source !== emitted && source === built.text ? emitted : source, withHeader, withFilters);
  });

  onDestroy(() => { generation++; clearTimeout(emitTimer); destroyGrid(); });

  function toggleHeader() { header = !header; store(HEADER_KEY, header); }
  function toggleFilters() { filters = !filters; store(FILTERS_KEY, filters); }

  const number = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 6 });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="grid-view" class:editable role="region" aria-label="Grid of {fileName.slice(fileName.lastIndexOf('/') + 1)}" onkeydowncapture={onKeydown} onpastecapture={onPaste}>
  <div class="grid-bar" role="toolbar" aria-label="Grid">
    <button type="button" class:on={header} aria-pressed={header} onclick={toggleHeader}
      title={header ? 'The first row is the column titles (click to show it as a row)' : 'Use the first row as the column titles'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect class="fill" x="4" y="5" width="16" height="4.5" rx="1" /><path d="M5 5h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 9.5h16M10 9.5V19" /></svg>
    </button>
    <button type="button" class:on={filters} aria-pressed={filters} onclick={toggleFilters} title={filters ? 'Hide the filter boxes' : 'A filter box under each column title'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 7.5V18l-4 2v-7.5z" /></svg>
    </button>
    <span class="sep" aria-hidden="true"></span>
    <button type="button" onclick={selectAll} title="Select the whole sheet (Ctrl+A)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h2M11 4h2M17 4h2M5 20h2M11 20h2M17 20h2M4 5v2M4 11v2M4 17v2M20 5v2M20 11v2M20 17v2" /></svg>
    </button>
    <button type="button" onclick={() => void copySelection()} disabled={!selected} title="Copy the selection, ready to paste into Excel (Ctrl+C)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h10a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM5 15H4.5A.5.5 0 0 1 4 14.5V5a1 1 0 0 1 1-1h9.5a.5.5 0 0 1 .5.5V5" /></svg>
    </button>
    {#if editable}
      <span class="sep" aria-hidden="true"></span>
      <button type="button" onclick={() => void insertRow()} title="Insert a row below the selection (or at the end)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM12 14v6M9 17h6" /></svg>
      </button>
      <button type="button" onclick={deleteRows} disabled={!selected} title="Delete the selected rows">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 17h6" /></svg>
      </button>
      <button type="button" onclick={() => void insertColumn()} title="Insert a column right of the selection (or at the end)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM17 9v6M14 12h6" /></svg>
      </button>
      <button type="button" onclick={deleteColumns} disabled={!selected} title="Delete the selected columns">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM14 12h6" /></svg>
      </button>
      <span class="hint">Double-click a cell to change it · Ctrl+V pastes from Excel · Ctrl+Z undoes</span>
    {/if}
  </div>
  {#if problem}
    <p class="grid-problem">{problem}</p>
  {:else if loading}
    <p class="grid-loading">Loading the grid…</p>
  {/if}
  <div class="grid-frame"><div class="grid-mount" bind:this={container}></div></div>
  <div class="grid-status" aria-live="polite">
    <span class="grid-count">
      {dataRows.toLocaleString()} {dataRows === 1 ? 'row' : 'rows'} × {table.columns} {table.columns === 1 ? 'column' : 'columns'}{#if filters && shown !== dataRows}, {shown.toLocaleString()} shown{/if}
      · {DELIMITER_NAMES[table.delimiter]}-separated{#if table.truncated} · first {table.rows.length.toLocaleString()} rows only{/if}
    </span>
    <span class="grid-stats">
      {#if note}{note}{:else if stats}Count {number(stats.count)} · Sum {number(stats.sum)} · Average {number(stats.average)} · Min {number(stats.min)} · Max {number(stats.max)}{:else if selected > 1}{selected.toLocaleString()} cells{/if}
    </span>
  </div>
</div>

<style>
  .grid-view {
    position: absolute; inset: 0; z-index: 4; display: flex; flex-direction: column;
    background: var(--side-bg); color: var(--side-fg); font: 13px/1.35 Inter, "Segoe UI", system-ui, sans-serif;
  }
  /* The title bar's look: quiet icon buttons, the accent's soft tint when on. */
  .grid-bar { flex: none; display: flex; align-items: center; gap: 2px; padding: 3px 8px; border-bottom: 1px solid var(--side-border); min-width: 0; }
  .grid-bar button {
    flex: none; display: grid; place-items: center; width: 30px; height: 30px; padding: 0;
    color: var(--side-muted); background: none; border: 0; border-radius: 6px; cursor: pointer;
  }
  .grid-bar button:hover:not(:disabled) { background: var(--side-hover); color: var(--side-fg); }
  .grid-bar button:disabled { opacity: .35; cursor: default; }
  .grid-bar button.on { background: var(--side-accent-soft); color: var(--side-accent); }
  .grid-bar svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .grid-bar svg .fill { fill: currentColor; stroke: none; opacity: .35; }
  .grid-bar .sep { flex: none; width: 1px; height: 18px; margin: 0 5px; background: var(--side-border); }
  .grid-bar .hint { margin-left: 8px; color: var(--side-muted); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .grid-problem, .grid-loading { margin: 10px 14px; color: var(--side-muted); }
  .grid-frame { flex: 1; min-height: 0; }
  .grid-mount { height: 100%; }
  .grid-status {
    flex: none; display: flex; gap: 12px; justify-content: space-between; padding: 3px 12px;
    border-top: 1px solid var(--side-border); color: var(--side-muted); font-size: 11px; white-space: nowrap; overflow: hidden;
    font-variant-numeric: tabular-nums;
  }
  .grid-count, .grid-stats { overflow: hidden; text-overflow: ellipsis; }

  /* Tabulator's simple theme, in the app's colours (light, paper and dark). */
  .grid-frame :global(.tabulator) {
    border: 0; background: var(--side-bg); color: var(--side-fg); font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  .grid-frame :global(.tabulator .tabulator-header),
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col),
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col .tabulator-col-content) {
    background: var(--side-bar); color: var(--side-fg); border-color: var(--side-border);
  }
  .grid-frame :global(.tabulator .tabulator-header) { border-bottom: 1px solid var(--side-border); font-weight: 600; }
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col) { border-right: 1px solid var(--side-border); }
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col.tabulator-sortable.tabulator-col-sorter-element:hover) { background: var(--side-hover); }
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col .tabulator-col-sorter .tabulator-arrow) { border-bottom-color: var(--side-muted); }
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col[aria-sort="ascending"] .tabulator-col-sorter .tabulator-arrow) { border-bottom-color: var(--side-accent); }
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col[aria-sort="descending"] .tabulator-col-sorter .tabulator-arrow) { border-top-color: var(--side-accent); }
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col .tabulator-header-filter input),
  .grid-frame :global(.tabulator .tabulator-header .tabulator-col .tabulator-col-content .tabulator-col-title .tabulator-title-editor) {
    width: 100%; box-sizing: border-box; font: inherit; font-weight: 400; color: var(--side-fg);
    background: var(--side-input); border: 1px solid var(--side-border); border-radius: 4px; padding: 2px 5px;
  }
  .grid-frame :global(.tabulator .tabulator-tableholder),
  .grid-frame :global(.tabulator .tabulator-tableholder .tabulator-table) { background: var(--side-bg); color: var(--side-fg); }
  .grid-frame :global(.tabulator-row),
  .grid-frame :global(.tabulator-row.tabulator-row-even) { background: var(--side-input); color: var(--side-fg); border-bottom: 1px solid var(--side-border); }
  .grid-frame :global(.tabulator-row.tabulator-row-even) { background: var(--side-bg); }
  .grid-frame :global(.tabulator-row .tabulator-cell) { border-right: 1px solid var(--side-border); padding: 3px 6px; }
  .grid-frame :global(.tabulator-row .tabulator-cell.tabulator-editing) { border: 1px solid var(--side-accent); padding: 0; }
  .grid-frame :global(.tabulator-row .tabulator-cell.tabulator-editing input) {
    font: inherit; color: var(--side-fg); background: var(--side-input); padding: 2px 5px !important;
  }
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
