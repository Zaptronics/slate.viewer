# Slate Viewer 0.65.0: pictures converted when asked, Reading/Editing button, Search focus

Prepared 2026-12-05 by Claude (thread "Switch Collumii conversions to the Runpod compactor"; the Reading/Editing button from thread "Rethink the edit mode toggle"). Tier: Core (public Viewer). Needs Metatrash Core 0.115.0 for pictures; Slate 0.30.0 unchanged.

- `src/App.svelte` `convertToMarkdown`, `src/lib/activity.ts` `PICTURE_TYPES`: JPEG, PNG and TIFF go through the fresh-conversion path like a PDF (Core's convert again), then the Viewer writes `<name>.md` (linking "Open original picture") and moves the picture into `assets/`. The desktop app, which has no fresh conversion, says to use the website.
- `src/lib/TitleBar.svelte`, `src/App.svelte`: the website's Edit switch is a Reading / Editing button (small bugs item 23).
- `src/App.svelte` `toggleSection`: opening Search by its button or the View menu focuses and selects its box (small bugs item 22).
- Checks: `svelte-check` and `npm run build:web` in a cloud copy.
