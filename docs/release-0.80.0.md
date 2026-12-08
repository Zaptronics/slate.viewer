# Slate Viewer 0.80.0: coming back never lands on a missing page twice

Prepared 2026-12-08 by Claude (thread "Fix missing-file JSON page trapping users"). Tier: Core (public Viewer).
Built on Viewer 0.77.0, numbered 0.80.0 after 0.78.0 and 0.79.0; goes with Core 0.125.1 (the "This page isn't here" page). For Company 0.96.114.

- `src/lib/site.ts restoreLastPlace`: forgets the remembered place (`metatrash.lastPlace`) just before going there.
  The page that opens remembers itself again when it is there (`rememberPlace` in `showAddress`, signed in), but a
  page that has gone is Core's 404 page, not the app, so nothing is remembered and the next visit to `/` shows the
  home page. Before, every visit to `/` went back to the missing page (Dave on testserver, 0.96.113).

**Tested**: svelte-check, node tests, `vite build --mode web` (see the thread's report). Browser checks for Dave are
in Core's docs/release-0.125.1.md.
