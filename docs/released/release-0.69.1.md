# Slate Viewer 0.69.1: the Unsaved files list keeps up with autosave

Prepared 2026-12-06 by Claude (thread "Build Collumii autosave and live editing"), from Dave's check of 0.96.110 on
collumii.com (small bugs item 40). Tier: Core (public Viewer). Built on Viewer 0.69.0. Website only; no Core change.

- `src/App.svelte`: while the list holds an autosave file waiting to be saved, it asks the server again a little after
  the soonest is due (12 s after its last change; at least 10 s apart, at most 60 s), so a file the server saved
  while it wasn't open leaves the list by itself. Cancel on "Throw away the unsaved changes?" refreshes the list too.
- `src/lib/TitleBar.svelte` (`onWorkingMenu`): opening the Unsaved files list refreshes it.

**Tested**: svelte-check (web and desktop backends, 0 errors).
