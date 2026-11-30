# Slate Viewer 0.58.0: CSV as a grid, links to data files, data files listed

Prepared 2026-11-30 by Claude (thread "You Code, I test.", Dave's three
file-viewer items). Tier: Core (public Viewer): every self-run instance
views files. No server change: works with Metatrash 0.109.0 (and older).
Company 0.96.89 carries it.

- **CSV/TSV grid** (`src/lib/CsvGrid.svelte`, `src/lib/csv.ts`): in Preview a
  .csv or .tsv file shows as a read-only grid over the editor (App
  `gridShown`; Edit and Source show the text as before, and "Show as Text"
  hides the grid for that file until another opens). Drawn by
  [Tabulator](https://tabulator.info) 6.7.1 (MIT, no dependencies), the new
  dependency `tabulator-tables`, imported dynamically with its
  `tabulator_simple` CSS, so it loads only when a grid first opens (its own
  chunk in `assets/`; no inline `<style>`, so the site's CSP is unchanged).
  Frozen header and row-number column, resizable and sortable columns
  (numbers sort as numbers when nine in ten filled cells are numbers),
  optional header filters, range selection of cells, rows and columns with
  Ctrl+C copy (tab-separated, pastes into Excel), horizontal and vertical
  virtual rendering. `csv.ts`: RFC 4180 parsing (quotes, `""`, line breaks in
  quotes, BOM), delimiter detection (comma, semicolon, tab, pipe; .tsv is
  tab), at most 200,000 rows read (the bar says so when there are more).
  "First row is titles" and "Filters" are remembered in localStorage.
- **Links to data files** (App `followLink`): on the website a link to a
  non-Markdown file of the open space goes through `openFromFolder`, as a
  click in Files does: a text file opens here, other virtual files (a PDF)
  in a new tab. A readable file outside the open space opens here too.
  Links to pictures keep going to `file?raw`, which serves them. Before, every such link went to `file?raw`, which
  the site serves only for pictures and virtual files, so a .csv or .json
  link answered 404. The desktop app still hands these links to their own
  apps, as before.
- **Data files listed** (`types.ts` `isHiddenFile`, `LISTED_DATA_EXTENSIONS`;
  `src-tauri/src/workspace.rs` `is_hidden_file`, `LISTED_DATA`): csv, tsv,
  txt, json, jsonc, jsonl, ndjson, yaml, yml, toml, xml, ini and log are no
  longer hidden files, so Files doesn't dim them (website) or leave them out
  without Show Hidden Files (desktop). Dot names and AGENTS.md stay hidden.
  The Rust listing test now has a .json file listed and a .bin hidden.

Checked: svelte-check 0 errors, 0 warnings. Written but not run (Dave runs
tests): `npm run test:csv` (new, `tests/csv.test.mjs`), and the Rust
`lists_markdown_and_skips_noise` test as changed. `npm ci`, `test:polling`,
`check`, `build` and `build:web` run in the Company release helper.

## Release

Released with Company 0.96.89 by its laptop helper, which commits these
files, tags **v0.58.0** and pushes:

```powershell
Set-Location 'C:\Claude\zt\metatrash.com'
.\scripts\release-laptop.ps1 -Version 0.96.89

```

After the tag's release run passes, Claude publishes
`docs/change-notes/changenotes_0.58.0.md` to the `dave-zap/metatrash-com`
space at `tools/slate-viewer/change-logs/changenotes_0.58.0.md` and reads it
back.

**Rollback**: the previous Company release (0.96.88) carries Viewer 0.57.0.
