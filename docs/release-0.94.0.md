# Slate Viewer 0.94.0: the whole of Obsidian release G

Prepared 2026-12-12 by Claude (thread "Build Obsidian release G"). Tier: Core (each is how one person arranges and
works on their own notes). On top of 0.93.1 (security sweep); with Slate 0.38.0 and Core 0.138.0, in Company 0.96.126.
Slate Viewer 0.95.0 (thread "Stay signed in as several accounts") builds on this.

## What changes

- `public/slate/`: Slate 0.38.0 (table heading rows and top-right buttons follow the view, `src/follow.js`).
- **Tool layout** (`src/lib/toolLayout.ts`, `toolInfo.ts`, `ActivityBar.svelte`, `ToolsMenu.svelte`, `SidePanel.svelte`
  `across`): icons drag-reorder and dock left, right or bottom (`slate-viewer.tool-layout` = `{order, dock, hidden}`;
  never all hidden); More tools menu; right and bottom panels with their own resizers (`slate-viewer.right-width`,
  `slate-viewer.bottom-height`). Phone width keeps everything in the left drawer. View menu: More Tools…, Reset Tool
  Layout.
- **Pins** (`src/lib/pins.ts`, `PinsSection.svelte`; new section id `pins`, Ctrl+Shift+B): file, folder, heading and
  search pins in `slate-viewer.pins:<root>` (max 200); drag order; rename/move updates them, delete drops them. Pin
  buttons in Files (menu), Document Navigation (per heading) and Search. The old Document Navigation "pin" is now
  "Keep beside the document".
- **Files** (`FilesSection.svelte`): sort by name, newest or oldest (`slate-viewer.files-sort`), times from Core 0.138.0
  `GET .../times` on the website (older servers: "Sorting by date needs Metatrash 0.138.0") and the files' own times
  on the desktop (Tauri `file_times`). Choosing several: Alt+click, Shift+click range, bar with Move to… / Pin /
  Delete / ×, Delete key, Escape, dragging the chosen moves them all; App `moveMany` (folder pick list) and `deleteMany`
  (asks once). Website drag-out: `DownloadURL` on a file's drag.
- **Extract / Merge** (`src/lib/compose.ts`): Extract writes the selection to a new note (name suggested from its first
  line, typed in the palette) and leaves `[[name]]`; Merge appends the open note to a picked note, retargets wiki and
  Markdown links in it and in every note linking to the merged one (links index), then deletes the merged note.
  `CommandPalette` gets `typed` and `initial`.
- Document right-click: Bold, Italic, Highlight, Strikethrough, Link…, Extract to a New Note….

**Tested** (Linux): svelte-check 0/0; every `npm run test:*` (new `test:tools`: layout, pins, compose); both builds;
`cargo test --lib` (43); browser check `g2-check.mjs` against Core 0.138.0 in the cloud harness.

**Not in this release**: dragging files out of the desktop app onto the computer (the website does it).
