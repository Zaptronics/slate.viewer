# Slate Viewer 0.77.0: fixes from testing 0.96.112

Prepared 2026-12-08 by Claude (thread "Build Collumii autosave and live editing"), from Dave's checks of Company
0.96.112 on testserver. Tier: Core (public Viewer). Built on Viewer 0.76.0. Needs no Metatrash change.

- **Autosave back on joins the live copy at once** (`src/App.svelte` `setAutosave`). Turning Autosave on with a
  private draft left the file out of the live copy (no other people's cursors or changes) until a reload, because
  only an unchanged document joined. Now the draft is saved first (as Ctrl+S would: when a newer version came
  meanwhile it asks Review Changes / Merge and Save / Save Over It), then the document joins. Cancel keeps the
  draft and stays out of the live copy.
- **Forward doesn't reopen Settings** (`closeSettings`, `onPageHash`). Close goes back past Settings' pages, which
  the browser keeps as Forward entries; Forward onto one now goes straight back to the document. Opening Settings
  again, or another document, makes Forward work as before.

**Tested**: svelte-check (0 errors, 0 warnings), node tests, `vite build --mode web`. Browser steps for Dave are in
Company's 0.96.113 check script.
