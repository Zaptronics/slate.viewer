# Slate Viewer 0.87.0: command palette, own hotkeys, Today's note, slash templates, Replace

Prepared 2026-12-10 by Claude (thread "Build Obsidian release C keyboard and daily notes"). Tier: Core (public Viewer:
anyone keeping notes on their own server or the desktop wants these keys and a daily note). Where Today's note goes on
collumii.com (your Private space) needs no Company code: the Private space is Core's solo space, which only Company
creates, and the Viewer simply prefers it. Obsidian parity release C, the Slate Viewer part; goes with Slate 0.35.0 and
Core 0.130.0 in Company 0.96.119. Built on 0.86.0 (e68f8f3) plus the website Go to File = Ctrl+O fix (a4f48d3, branch
`b-fixes`), branch `obsidian-c`. 0.85.0 is still kept for the folder rename's second release (R2).

## What changes

- **Slate 0.35.0** in `public/slate/`: slash commands with host rows (`slashHost`), folding, word count, `insertText`,
  `replaceRanges`, `foldAll`/`unfoldAll`, no "Host controlled" in the status bar.
- **Command palette** (`src/lib/CommandPalette.svelte`, `src/lib/commands.ts`, Go > Command Palette, Ctrl+Shift+P):
  every menu item as a command (`menuCommands`: ids from the menu path such as `file/new-file`, checked items say
  (on)/(off)), palette-only commands (Daily Notes Folder, Folder Properties, Folder Actions, Convert to Markdown;
  website: Change Space, Settings, Edit / Stop Editing), fuzzy ranking, recent first (`slate-viewer.recent-commands`).
  The website leaves out `DESKTOP_ONLY` commands. The same component is the picker for Insert Template.
- **Own hotkeys** (`slate-viewer.hotkeys`): recorded on a palette row, checked by `hotkeyProblem` (needs Ctrl/Alt or an
  F-key; the website refuses Ctrl+T/N/W and Ctrl+Tab/L/R/0; Alt+Left/Right stay Back/Forward), a key taken from another
  command says so. `runHotkey` runs first in `onKeydown`; the menus show the own keys (`withHotkeys`).
- **Today's note** (File > Today's Note, Ctrl+Alt+D; folder pref `slate-viewer.daily-folder`, default `Daily/`):
  website `backend.files.openToday` → Metatrash 0.130.0 `POST …/today {folder, today, now}` in the Private (solo) space
  when there is one, else the open space; desktop `makeTodayHere` with `src/lib/daily.ts` (`unfinishedTodos`,
  `dailyText`, `previousDailyNote`), the TypeScript twin of Core's `daily.go`, making missing folders.
- **New Unique Note** (File): `YYYYMMDDHHmm.md` beside the open note, from the folder's default template in a space.
- **Insert Template…** (File) and **slash templates**: a folder's templates as "Template: name" rows in Slate's `/`
  list (`slashHost`), inserted at the cursor without front matter, placeholders filled (`templateForInsert`).
- **Template dates**: `{{@today:FMT}}` / `{{@now:FMT}}` with Moment tokens (`formatTemplateDate` in `templates.ts`,
  twin of Core's `template_dates.go`), also in suggested names.
- **Replace** in `src/lib/FindBar.svelte` (Ctrl+H, `openReplace()`): Replace / All through Slate's `replaceRanges`, one
  undo for All; says why in Preview or read only.
- **Fold All / Unfold All** (View, Ctrl+Alt+[ / ]).
- **Website Go to File = Ctrl+O** (from a4f48d3, Dave's release B check: Chrome keeps Ctrl+T).
- `tests/daily.test.mjs` and `tests/commands.test.mjs` (new, `npm run test:daily`); `tests/fixtures/daily.json` and
  `template-dates.json` are Metatrash's `internal/service/testdata/` files (same bytes). README, change note.
- No Rust changes: the desktop's Today and unique note use the existing file commands.

## Tested (cloud)

- `npm run check` (svelte-check): 0 errors, 0 warnings. All `tests/*.test.mjs` pass (`daily`, `commands` new).
- `vite build --mode web` and `vite build`.
- Browser check against a scratch Metatrash 0.130.0 with this build: 16/16 (palette, website-only and desktop-only
  commands, Today's note with carry-over and the old note untouched, Ctrl+Alt+D again, `/todo`, `/meet` template row,
  Replace All, word count, fold keys, recording Ctrl+Alt+U for New Unique Note and using it, Insert Template, Ctrl+O,
  no page errors). See Company `docs/release-0.96.119.md`.

## Release

Tag `v0.87.0` on the `obsidian-c` head, as in Company 0.96.119's guide (`release-laptop.ps1` pins it).
