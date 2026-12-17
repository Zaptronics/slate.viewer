# Slate Viewer 0.101.0: drawings, calendar, tasks, timeline, Gantt and charts (Slate 0.42.0)

Prepared 2026-12-17 by Claude (thread "Build Excalidraw, calendar, tasks, Gantt and reporting", Dave's roadmap
phases 3 to 8). Tier: Core (one person drawing, planning and reporting over their own notes), except the business
templates' content (Company). On top of 0.100.0, for Company 0.96.134 with Core 0.145.0 and Slate 0.42.0.
Previous guide: [release-0.100.0.md](released/release-0.100.0.md).

## What changes

- **Excalidraw drawings** (`src/lib/excalidraw.ts`, `excalidrawHost.ts`, `excalidrawAssets.ts`, `DrawingView.svelte`,
  `DrawingEmbed.svelte`): `.excalidraw` and Obsidian's `.excalidraw.md` (compressed JSON, Text Elements, Embedded
  Files kept) open as drawings, editable in Edit; `![[x.excalidraw]]` embeds draw in notes (Slate 0.42.0 embed kind
  `drawing`); File > Insert Drawing and the /drawing slash command make a companion drawing beside the note (in a
  synced Obsidian vault, in its attachment folder). Pasted pictures are saved as files and linked. Excalidraw 0.18.1
  (MIT, React 19) loads as a lazy chunk; its fonts are copied into `assets/excalidraw/fonts/` (Xiaolai left out) and
  its esm.sh fallback is pointed at them (`vite-plugins.mjs`), so nothing is fetched from another site.
- **Base views** (`src/lib/views/`, registered from `main.ts` with Slate's `bases.registerView`, each a lazy chunk):
  `calendar` (FullCalendar 7.2.0 standard plugins, MIT; month, week, day, year, agenda; drag to move or stretch,
  click a day for a new note; repeats from an RRULE with rrule 2.8.1, BSD-3), `tasks` (TaskNotes property names;
  buckets; tick off, repeating tasks move on; due and priority edited in place; Add a task), `timeline`
  (frappe-gantt 1.4.0 `/timeline`, MIT; groups, waits-for arrows, drag), `gantt` (Frappe Gantt; progress drag,
  zoom), `chart` (Chart.js 4.5.1, MIT; count, sum, average, min, max by a property; grouped series; numbers table).
  View keys are in Core's `file_formats` base guide.
- **New from Business Template…** (File menu; `src/lib/businessTemplates.ts`, `editionTypes.ts` `BusinessTemplate`,
  `edition.ts` `businessTemplates`): an edition's ready-made setups, each written as a folder (AGENTS.md, a base,
  templates, settings merged into the folder's own, examples dated from today). The public edition has none, so the
  item is hidden.
- `vite-plugins.mjs`: build plugins a composing build (Collumii's `viewer/vite.config.ts`) must load too.
- **New Lens on a folder's right-click** (`src/lib/FilesSection.svelte`, `App.svelte` `newLens(clicked?)`; Dave testing
  0.96.133, it was only in the File menu): "New Lens on <folder>…", or "on the Whole Space…" on empty space in Files.
- Slate 0.42.0 in `public/slate/`.

## Files

`public/slate/*`, `src/App.svelte`, `src/main.ts`, `src/lib/views/*`, `src/lib/excalidraw*.ts`,
`src/lib/Drawing*.svelte`, `src/lib/businessTemplates.ts`, `src/lib/edition.ts`, `src/lib/editionTypes.ts`,
`src/lib/types.ts`, `src/lib/vaultReport.ts`, `src/lib/FilesSection.svelte`, `src-tauri/src/workspace.rs`, `vite.config.ts`, `vite-plugins.mjs`,
`tests/excalidraw.test.mjs`, `tests/views.test.mjs`, `package.json`, `package-lock.json`.

**Licences**: @excalidraw/excalidraw, react, react-dom, lz-string, fullcalendar (premium plugins not used),
frappe-gantt, chart.js: MIT; rrule: BSD-3-Clause; Excalidraw's fonts: OFL-1.1 (Comic Shanns MIT). Full review:
project file obsidian-l/licence-review.md.

**Tested** (Linux): svelte-check 0 errors, `npm run test:excalidraw` (8) and `test:views` (8), `npm run build:web`;
browser check on a scratch Metatrash 0.145.0 (drawing 16/16, views 17/17, business templates 8/8 with a test
edition). The desktop build (Tauri) was not built here.

To check after installing: open an .excalidraw.md, draw a box, reopen it; in a base add a Calendar view and drag a
note to another day; tick a task in a Tasks view; drag a Gantt bar; in Collumii, File > New from Business Template >
Jobs and work orders.
