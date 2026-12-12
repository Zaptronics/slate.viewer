# Slate Viewer 0.96.0: fixes from the 0.96.126 test run

Prepared 2026-12-13 by Claude (thread "Fix findings from the 0.96.126 test run"). Tier: Core (how one person works on
their own notes and arranges their tools). On top of 0.95.0; with Core 0.139.0 (settings kept with the account), in
Company 0.96.127.

## What changes

- **F2 renames even when the row has lost the focus** (`FilesSection.svelte` `renameCurrent`, `App.svelte`
  `onKeydown`): a row with the focus still handles F2 itself; from the document or the page, F2 now renames the row
  clicked last in Files, or else the open file. Not while typing in a box. (Dave saw F2 do nothing on testserver; it
  worked here with the focus on the row, so this covers the focus having moved, and the guide asks him to check the
  laptop's Fn lock.)
- **Shift+click picks a range, like Explorer** (Dave 2026-12-13): from the last row clicked (or the open file) to this
  one, replacing what was chosen; the start stays put for the next Shift+click. A new window is middle-click or
  right-click > Open in New Tab.
- **Moving a note you just typed in** (`backend/web.ts` `rename`): autosave and live editing write the open note to the
  space as you type, after the state the page held for it, so a move was refused as "changed in the space while this
  page had it open". A move keeps the text whatever it is, so a refused move now tries once more from the space as it
  is now. Checked: edit a note, then move it back and forth four times; every move lands and the edit is kept.
- **Pins and folder templates follow a move at once** (`App.svelte` `relocate`, `templatesFor`): pins move when Files
  shows the move (and go back if it fails), not when the server finishes; while a move is under way, a folder's
  templates are looked for where they are going, so "New File in Jobs (from "Job")" no longer drops out while its
  template is moved back. Checked on a connection slowed by 600 ms a request.
- **Tool layout follows the account** (`toolLayout.ts`, `App.svelte`, `backend/web.ts` `accountSettings`): on the
  website, signed in, the layout (which bar, the order, hidden icons) is kept with the account
  (`PUT /api/v1/site/settings`, Core 0.139.0) and loaded at sign-in, so a new browser has it. A layout the browser had
  before becomes the account's. Without the server side (older Core, or before `deploy/account-settings.sql`) the
  browser keeps it as before. The desktop app keeps it on the computer.
- **Search pin beside the search box** (`SearchSection.svelte`), after the Exact switch; the tool's title bar is for
  its own actions.
- **Merge This Note Into… on Files' right-click** (`FilesSection.svelte` `onMerge`, `App.svelte` `startMerge(source)`):
  the website has no menu bar. **Extract Selection to a New Note…** on the editor's right-click was already there with
  a selection; it now has the same name as the menu item, and the right-click also reads the editor's own selection
  (Chrome and Edge give CodeMirror its own text input, so the page's selection can be empty while text is selected).
  Cut there goes through the editor too.

**Tested**: svelte-check 0 errors; every `npm run test:*`; both builds; browser checks against a scratch server
(Core 0.139.0 + this Viewer): F2, moves after an edit, template entry and pins with a slow connection, layout in a
second browser, Merge from Files, Extract on right-click, search pin.
