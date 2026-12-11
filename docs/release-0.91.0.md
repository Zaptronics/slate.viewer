# Slate Viewer 0.91.0: converted notes, PDF search and page links, deleted files, Storage & history (Obsidian parity release E)

Prepared 2026-12-11 by Claude (thread "Build Obsidian releases F and E"). Tier: Core (public Viewer). Built on Viewer 0.90.0
(rename release 2, branch `obsidian-e`). Goes with Core 0.134.0, in Company 0.96.122.

- `src/lib/converted.ts` (new): a converted note's front matter (`original:`, `converter:`, `converted:`, `hash:`),
  reading it back (and the old "Open original" line), whether it was edited, the note of an original, `#page=N` links.
  `tests/converted.test.mjs` runs the fixture shared with Metatrash (`tests/fixtures/converted-pages.json`).
- `src/lib/ConvertedBar.svelte` (new): above a converted note, "Converted from the PDF X", the Converted / Original
  switch and Convert Again (website). Convert Again converts the original afresh, then POST `reconvert`; a note changed
  since it was converted asks first.
- `src/App.svelte` Convert to Markdown writes the front matter in place of the link line.
- `src/lib/PdfView.svelte`: Search (Ctrl+F; Enter / Shift+Enter, marks the words), opens at `#page=N` from a link
  (`[x](report.pdf#page=3)` or `[[report.pdf#page=3]]`), Copy Page Link, and Converted when the PDF has a note.
- `src/lib/FilesSection.svelte`: Show Deleted Files (the bin button in Files, right-click Files, View menu,
  Ctrl+Shift+P): deleted files in red, struck through, each with Restore (website; Metatrash 0.134.0 `deleted`,
  `restore`).
- `src/lib/StorageHistoryPanel.svelte` (new), Settings > a space > Storage & history: files now / history / databases,
  and Wipe history before a date (owners and those who manage the space for its owner).
- `src/lib/backend` (web): `reconvert`, `deleted`, `restore`; the space watcher starts again from the space as it is when the state it knew is gone (a wiped or reset history), instead of asking for it again and again. `src/lib/siteAccount.ts`: `spaceHistory`.

**Tested**: svelte-check (0 errors, 0 warnings); `npm run test:*` (all pass); web and desktop builds; browser check e-check.mjs 25/25 on a scratch Core 0.134.0 (converted bar and switch, PDF search, page links, deleted files and Restore, Storage & history and the owner's wipe).
