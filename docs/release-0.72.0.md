# Slate Viewer 0.72.0: live editing on the website

Prepared 2026-12-07 by Claude (thread "Build Collumii autosave and live editing", step 3 of the design in the Company
repo's docs/collumii-autosave-live-editing.md). Tier: Core (public Viewer). Built on Viewer 0.71.0. Needs Metatrash
Core 0.123.0 (live documents) and Slate 0.32.0 (in `public/slate/`); against an older server it autosaves as 0.71.0.

- `public/slate/`: Slate 0.32.0 (`slate.js`, `slate.css`, `slate-editor.d.ts`, `CHANGELOG.md`).
- `src/lib/live.ts` (new): `LiveLink` carries the open document's changes: a long fetch for the others' changes
  (Slate applies them and moves its own unsent ones over them), sends on the version it has (sent again after the
  others' when the server says others came first), its cursor once a second, backing off up to 30 s while the server
  can't be reached. `flush`, `commit` (Ctrl+S), `resolve`, `stop`.
- `src/lib/backend/types.ts`, `web.ts`: `LiveFiles` on the website backend (`join`, `pull`, `push`, `cursor`,
  `commit`, `resolve`, `leave`; `LiveUnavailable`, `NotLive`, `VersionMismatch`, `Resync`).
- `src/App.svelte`: with autosave on, an opened file joins its live copy (its text may hold others' changes) unless
  it has changes kept from before (those go the step 1 way first). Changes go out at once, so nothing waits to be
  saved here (`dirty` stays false; the title dot shows the server has changes not yet committed). A new version on the
  server is news for History only. A clash asks Keep Mine / Take Theirs / Decide Later. A move ends the copy and follows
  the file; a delete keeps the text as unsaved. Fallen too far behind: joins again and offers unsent changes in
  Compare. Turning autosave off commits and leaves; turning it on joins.
- `src/lib/TitleBar.svelte`: a green "live" badge with the others' names; the dot's tooltip says what live means.

**Tested**: svelte-check (0 errors, 0 warnings). `LiveLink` against a fake of Core's live document and real
CodeMirror collab (two editors typing 30 times at once, two dropped sends, refused sends resent): both converge on the
server's text, 10 runs out of 10 (in the cloud; the test needs CodeMirror, which the Viewer doesn't install). Try it
on testserver with two browsers (the Company check script asks for it).

**Change notes**: docs/change-notes/changenotes_0.72.0.md, published to `dave-zap/metatrash-com`
`tools/slate-viewer/change-logs/changenotes_0.72.0.md` after the release and read back.
