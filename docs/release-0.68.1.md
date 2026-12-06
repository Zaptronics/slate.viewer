# Slate Viewer 0.68.1: small bugs (autosave timing, Update Links, folder delete, Document Nav)

Prepared 2026-12-06 by Claude (thread "Zap the next small bugs batch"). Tier: Core (public Viewer). Built on
Viewer 0.68.0. Ships in the Company release after 0.96.108 with Core 0.119.2 and Slate 0.31.1 (vendored in
`public/slate/`).

- `src/App.svelte`, autosave (item 36): as the tab hides, a change still waiting for its 1-second timer is sent
  at once (a hidden tab's timers run late); when the tab shows again the unsaved-files list and the open file are
  checked, so the server's autosave commit is noticed without typing again.
- `src/App.svelte`, the "save changes?" question (item 37): with autosave on, the open file's changes are held as a
  private draft while the question is up, so the server's 10-second timer can't save them in the meantime. Save
  saves, Don't Save throws them away, Cancel puts autosave back on. The same for the X in the Unsaved files list
  ("Throw away the unsaved changes?"), also for a file that isn't open (`holdWorking`; Dave, testing 0.96.108).
- `src/App.svelte`, rename and move (item 30): "Checking for links to ..." shows at once (after 0.2 s, with Cancel)
  while the space is asked which files link there, and the Files list shows the new name as soon as the question
  is answered, while the server moves it (back to the old name if the move fails).
- `src/lib/backend/web.ts` (item 31): files whose links a move rewrote are remembered, and their next move goes from
  the space as it is now (it was refused as stale). A move refused because the file changed says so in words, not
  "re-read it before retrying", and the next try works.
- `src/App.svelte` (item 32): deleting a folder counts its files, not "notes".
- `src/App.svelte`, Document Nav (item 38): on a document with one heading or none it folds away by itself, pinned or
  in the sidebar, and comes back on a document with headings. The person's own open/closed choice is kept apart;
  the strip (or the sidebar button) shows it anyway on that document.
- `src/lib/HistoryPanel.svelte`, `web.ts` (Dave, 2026-12-06): a file with no earlier versions (after a reset or a
  wiped history) says so instead of an error; with Core 0.120.0 the server answers an empty history for it, and a
  file ID gone since the page read it (a reset) is read again once.
- `public/slate/`: Slate 0.31.1 (`slate.css`, `slate.js`).
- Item 22 (search box focus) was already done in 0.65.0.

**Tested**: `npm run check` (0 errors), `test:polling`, `test:listing`, `test:dropped`, `test:spaces`,
`npm run build` and `npm run build:web` (Linux, Node 22). Browser steps are in the Company check script.
