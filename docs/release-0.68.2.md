# Slate Viewer 0.68.2: autosave held for the discard question, rename shows the new name at once, History without an error

Prepared 2026-12-06 by Claude (thread "Zap the next small bugs batch"), from Dave's tests of 0.96.108 and 0.96.109.
Tier: Core (public Viewer). Built on Viewer 0.68.1. Ships in Company 0.96.110 with Core 0.120.1; Slate 0.31.1 reused.

- `src/App.svelte` (`holdWorking`): the Unsaved files list's X ("Throw away the unsaved changes?") holds autosave
  while the question is open, also for a file that isn't open (its kept text is sent again as a private draft, which
  stops the server's timer); Cancel puts autosave back. The "save changes?" question uses the same hold.
- `src/App.svelte` (`relocate`): a rename or move shows the new name in Files as soon as the links question is
  answered, while the server moves it, and puts the old name back if the move fails.
- `src/lib/HistoryPanel.svelte`, `src/lib/backend/web.ts`: a file with no earlier versions (after a reset or a wiped
  history; Core 0.120.1 answers an empty history) says so instead of an error, and a file ID gone since the page read
  it (a reset) is read again once.

**Tested**: `npm run check` (0 errors). Browser steps are in the Company check script.
