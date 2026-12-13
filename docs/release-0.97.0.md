# Slate Viewer 0.97.0: Dave's 0.96.127 test run, pins and moves

Prepared 2026-12-13 by Claude (thread "Fix findings from the 0.96.126 test run"), from Dave's testing of Company
0.96.127 on testserver. Tier: Core (how one person works on their own notes). On top of 0.96.0; Core stays 0.139.0;
in Company 0.96.128. Previous guide: [release-0.96.0.md](released/release-0.96.0.md).

## What changes

- **F2 on a pin renames that pin** (`PinsSection.svelte` `onRename`, `App.svelte` `renamePinned`,
  `FilesSection.svelte` `renameAt`): Dave clicked a note in Files, then chose a pin and pressed F2, and Files renamed
  the note clicked earlier. F2 on a pinned file or folder now opens the rename box for it in Files. And opening another
  file some other way (a pin, a link, the palette) makes that the one F2 renames from the document.
- **Drag to pin** (`FilesSection.svelte` `PIN_DRAG_TYPE`, `PinsSection.svelte`, `pins.ts` `addPinsAt`): drag files or
  folders (one, or several chosen) from Files onto the Pins list, where the line shows; already-pinned ones stay put,
  and a full list (200) never drops an older pin.
- **Pin mark in Files** (`FilesSection.svelte` `pinMark`): a pinned file or folder shows a pin at the right of its row;
  pointing at any row shows a faint one. A click pins or unpins it.
- **Moving a note just typed in** (`App.svelte` `relocate`, `listFolderAgain`, `openFromFolder`): with autosave on,
  the typing is saved first (as Ctrl+S does), then the note moves. A listing taken before or during a move no longer
  puts the file back in the old folder for a moment (Dave saw it go new folder, old folder, new folder), and clicking
  it at its new place while the server is still moving it waits for the move instead of "file or revision not found".
  Reproduced on a connection slowed by 800 ms a request (it flipped back at 2 s); fixed, it stays put.

**Tested**: svelte-check 0 errors; every `npm run test:*` (pins: drop order, duplicates, the 200 limit); both builds;
browser checks against a scratch server (Core 0.139.0 + this Viewer): pin mark on hover, pin and unpin with it,
folder mark, drag from Files to Pins, F2 on a pin and from the document after a pin opened a note, a just-typed note
moved with a slow connection (no flip, typing kept, old place gone), a click at the new place during a move, four
moves after an edit.
