# Slate Viewer 0.68.0: autosave, leave files without saving, unsaved files list (website)

Prepared 2026-12-06 by Claude (thread "Discuss Collumii autosave and collaboration"). Tier: Core (public Viewer).
Step 1 of Company docs/collumii-autosave-live-editing.md. Built on Viewer 0.67.1. Needs Metatrash 0.119.0 (its
`working` routes and the `metatrash_working_files` table); without them the website works as before. Website
only: the desktop app is unchanged.

- `src/lib/backend/types.ts`, `web.ts`: a `working` backend (list, get, put, commit, discard) on
  `/api/v1/site/working` and `/api/v1/site/spaces/{space}/working`. A 404 `working_unavailable` turns it off.
- `src/App.svelte`: the text goes to the server 1 second after typing stops (at most every 5 seconds) and when the
  page closes; kept text comes back when the file is opened; leaving a file no longer asks to save (the changes
  are kept); Ctrl+S with autosave on asks the server to commit now, and a conflict opens the compare view.
  Own autosave commits are recognised, so they don't show as "changed in Metatrash".
- `src/lib/TitleBar.svelte`: "Unsaved files" drop-down (every space, open, discard) with the Autosave switch
  (per browser, `slate-viewer.autosave`, on by default).
- Checks: `npm run check` (web and desktop backends both clean); run `npm run build:web` on the laptop.
