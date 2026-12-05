# Slate Viewer 0.66.0: links that follow moves, drops while reading, Editing remembered, cards side by side in Edit

Prepared 2026-12-05 by Claude (thread "Build the remaining small bugs", Dave's small bugs items 17c, 23a, 23b, 23d).
Tier: Core (public Viewer). Built on Viewer 0.65.0 (Company 0.96.103). Needs Metatrash Core 0.116.0 for the links
question; with an older server a move just goes ahead as before.

- Item 17c, `src/App.svelte` (`askUpdateLinks`, used by `relocate` and `privateRelocate`), `src/lib/backend/web.ts`
  (`linkedFrom` = `GET .../links`; `rename` sends `updateLinks`), `src/lib/backend/types.ts`: before a rename or
  move on the website, when other pages link to it, asks "Update Links / Move Only / Cancel". When nothing else
  links there, the moved file's own links are kept right without asking.
- Item 23a, `src/App.svelte` (`dropWhileReading`, `onWindowDragOver`, `onWindowDrop`), `src/lib/FilesSection.svelte`
  (`onDropWhileReading`): on the website the page takes dropped files in any mode, so the browser never opens one.
  While reading, a drop asks "Switch on Editing and upload N files to folder/?" (Edit and Upload / Cancel); in a
  read-only space it says the space is read-only. Dropped outside the Files list while editing, it asks to upload to
  the open page's folder. Drops the editor takes (pictures into a page) are unchanged.
- Item 23b, `src/App.svelte`: the Reading/Editing choice is kept in `localStorage` (`metatrash.editing`), so a new tab
  starts the way you last left it (it was per tab, `sessionStorage`).
- Item 23d: Slate 0.31.0 vendored in `public/slate/` (`slate.js`, `slate.css`, `CHANGELOG.md`): cards side by side
  in Edit.
- Checks: `svelte-check` (0 errors) in a cloud copy; Slate's own checks passed there. Run `npm run check` and
  `npm run build:web` on the laptop (Windows node_modules).
