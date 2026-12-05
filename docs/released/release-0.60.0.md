# Slate Viewer 0.60.0: the CSV grid in Edit, copy with titles, totals

Prepared 2026-12-01 by Claude (thread "You Code, I test.", Dave refining the
CSV grid after 0.96.90). Tier: Core (public Viewer). Company 0.96.91 carries
it, with Core 0.110.0 and Slate 0.28.0 reused.

- **Modes** (App `gridShown`, `gridEditable`, `onGridChange`): a .csv/.tsv
  shows the grid in Preview (read-only) and Edit (editable when the file may
  be changed: not `readOnly`, no `lockReason`); Source shows the text. A grid
  change becomes the document's text (`editor.setMarkdown`) and sets `dirty`,
  so saving, the unsaved mark and the conflict check are the usual ones.
- **Editing** (`CsvGrid.svelte`): Tabulator `editor: 'input'` with
  `editable: () => canEdit` (switching modes needs no rebuild), double-click,
  F2 or Enter; Delete/Backspace clears the selection; Ctrl+V pastes a
  tab-separated block (parsed with `parseCsv`, so quoted cells and line
  breaks survive) from the selection's top-left cell, adding rows and
  columns as needed; toolbar insert/delete row and column; Ctrl+Z / Ctrl+Y
  (Tabulator history). The text written back (`currentText`, `csv.ts`
  `toCsv`) keeps the file's row order whatever the sort or filter, the
  file's delimiter, its last line break, a blank title as blank, and a short
  row short unless something was typed past its end; cells are quoted only
  when they need it, so a file that quoted every cell is rewritten without
  the needless quotes on its first save. Line ends follow the file (the
  editor's format).
- **Copy** (`copySelection`, `toTsv`): Ctrl+C is the grid's own (Tabulator's
  clipboard is off): tab-separated, quoted as Excel expects, with the titles
  row when the selection starts at the top row. Ctrl+A selects every shown
  row and column.
- **Totals** (`numberStats`): a selection of two or more cells shows count,
  sum, average, min and max of its numbers in the status line (up to two
  million cells).
- **Theme**: Tabulator was mounted on `.grid-frame` itself, which it gives
  the class `tabulator`, so none of the `.grid-frame .tabulator …` colour
  rules matched (the white title row). It now mounts on an inner
  `.grid-mount`. The toolbar is icon buttons in the title bar's style; the
  counts moved to a status line at the bottom.
- **Missing pictures** (small bugs item 18): on the website a link to a
  picture the open space's listing doesn't have shows the missing-file
  message instead of opening `?raw` and a 404.

Checked: svelte-check 0 errors, 0 warnings. Written, not run (yours):
`npm run test:csv` (new cases for `numberStats`, `toTsv`, `toCsv`).

## Release

```powershell
Set-Location 'C:\Claude\zt\metatrash.com'
.\scripts\release-laptop.ps1 -Version 0.96.91
```

Then Claude publishes the change notes 0.58.0 to 0.60.0 to the
`dave-zap/metatrash-com` space at `tools/slate-viewer/change-logs/` and reads
them back.
