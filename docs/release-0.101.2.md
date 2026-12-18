# Slate Viewer 0.101.2: fixes from Dave's Collumii 0.96.135 test (Slate 0.42.2)

Prepared 2026-12-18 by Claude (thread "Build Excalidraw, calendar, tasks, Gantt and reporting"). On top of 0.101.1.
Ships in Collumii 0.96.136 with Metatrash 0.145.1 (unchanged). Previous guide: [release-0.101.1.md](released/release-0.101.1.md).
Tier: Core (Dave's ten notes from testing 0.96.135 on testserver).

## What changes

- **Bases follow reading and editing** (Slate 0.42.2, `App.svelte`): while the website is reading, a base changes no
  notes, adds none and moves no cards; a sort or view change lasts until the page is opened again, with no red "Turn
  editing on" toast. Calendar, Gantt and timeline bars can't be dragged while reading. Bases repaint when Editing is
  switched on or off (`lib/views/register.ts` repaintBases).
- **A view change in a .base file is kept** when Reading is switched on before the autosave (`App.svelte`
  replaceText): with live editing only typing reaches the server, and `setMarkdown` was not typing. The changed part
  is now replaced as typing (`replaceRanges`); the grid uses the same.
- **Cell editing, Kanban, width** (Slate 0.42.2): the cell keeps its size and its value is selected; status-like
  values are picked from a list that opens at once with every value in use; a Kanban card stays where it is dropped;
  a wide view widens into the page margins and scrolls inside its box.
- **Colours** (`lib/views/model.ts` colourScale, `shared.ts` colourLegend): calendar, timeline and Gantt give each
  value of `colorBy` its own colour (a hash gave Sam and Jo the same teal), "[[Sam]]" and "Sam" alike, with a colour
  key under the view. Calendar bars can't have their text selected; a repeating note says to open it to change it.
- **Theme shading** (`views.css`): the timeline's own colour names and the rest of Frappe Gantt's (weekends, ticks,
  buttons, today) follow Slate's theme, so dark and paper no longer show white columns and label backgrounds.
- **Charts** (`chart.ts`): a bar above each chart picks the chart (bars, line, pie, doughnut), what notes are counted
  by, and the number of notes or the sum, average, minimum or maximum of a number; with a group, Stacked. Changes are
  the view's (saved when editing). One series of bars gets a colour per bar. `[[Mere Thompson]]` shows as Mere Thompson
  (`model.ts` categoryOf, group labels).
- **Drawings in notes** (`DrawingEmbed.svelte`): the drawing's buttons sit together bottom right: Full screen (⤢)
  shows it over the whole window with a ✕ Close button in the same place (Esc closes too); ↗ opens its own page.
  With Slate 0.42.2 the box is at least 500px high, so Excalidraw keeps its desktop layout (menu top left, zoom bottom
  left) instead of its phone layout's bottom bar.

## Tested

svelte-check (0 errors), every `npm run test:*` (views adds colours and chart names), `npm run build:web`; browser
checks on a scratch Metatrash 0.145.1: samples 22/22, release L 31/32 (the one left is the harness's fixed task dates,
written for 17 December: "Today" is now overdue). Probes: reading mode, status list, lens/base view change then
Reading, dark theme timeline/Gantt/chart, drawing full screen and Esc. The desktop build (Tauri) was not built here.

To check after installing: as a reader, click a base cell (nothing to edit) and sort (no red toast); in Editing, click
a status cell (the list opens); drop a card at the bottom of a column; change a .base view's type and switch Reading on
at once, reload (kept); a drawing's ⤢ then ✕ Close.

## Files

`src/App.svelte`, `src/lib/DrawingEmbed.svelte`, `src/lib/views/{model,shared,register,calendar,timeline,gantt,chart}.ts`,
`src/lib/views/views.css`, `tests/views.test.mjs`, `public/slate/*`, `package.json`, `package-lock.json`, `docs/`.
