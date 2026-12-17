# Slate Viewer 0.100.0: whole Obsidian bases and Kanban boards (Slate 0.41.0)

Prepared 2026-12-17 by Claude (thread "Build Obsidian releases J and K"). Tier: Core (one person seeing and
editing their own notes on their own instance). On top of 0.99.2 (8265a9a), for Company 0.96.133 with Core 0.144.0
and Slate 0.41.0. Previous guide: [release-0.99.2.md](released/release-0.99.2.md).

## What changes

- **Slate 0.41.0** in `public/slate/` (slate.js, slate.css, slate-editor.d.ts, CHANGELOG.md). Slate now draws every
  base itself: full Obsidian expression language (filters, formulas, functions, methods), table, cards, list and
  kanban views, view tabs and toolbar, cell editing, summaries, "+ New note". Kanban uses SortableJS 1.15.7 (MIT,
  bundled into slate.js with its licence).
- **Rows** come from the card host's `query` with `lists: true` (and `times: true` when a base uses `file.mtime` /
  `file.ctime`), up to 2000 notes; Core 0.144.0 answers those keys. An older Core refuses `lists`: bases then show
  the server's error, so Core 0.144.0 must be installed first.
- **Card host** (`src/lib/cards.ts`): `createNote(folder, name, properties)` (refused when read-only, when the note
  exists; writes front matter through Slate's property writer) and `pictureUrl(name)` (pictures from this space only,
  never outside addresses).
- **Saving bases**: `.base` files save through `renderInto({saveBase})` (marks the tab dirty; normal save);
  ```base blocks in notes save through Slate (Preview and Edit); embedded `![[x.base]]` through
  `wikiHost.writeBase`.
- **New Lens** (`src/lib/lens.ts` `lensText`) writes a ```base block with `file.inFolder(...)` instead of the old
  Collumii-only grid card. Existing grid-card lenses still work.
- vaultReport texts for bases and kanban updated.

## Files

`public/slate/*`, `src/App.svelte`, `src/lib/cards.ts`, `src/lib/lens.ts`, `src/lib/vaultReport.ts`,
`tests/lens.test.mjs`, `package.json`, `package-lock.json`, docs.

**Tested** (Linux): svelte-check 0 errors, all `npm run test:*` suites, `npm run build`, `npm run build:web`;
Slate's own bases-check (model + browser, real drag) passes. To check after installing: open a `.base` file, switch
views, sort/filter/group from the toolbar, edit a cell, add a Kanban view grouped by `status`, drag a card, press
"+ New" in a column.
