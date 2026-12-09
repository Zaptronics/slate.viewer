# Slate Viewer 0.81.0: fewer requests during guided tours, the highlight stays in view

Prepared 2026-12-08 by Claude (thread "Plan the Collumii interactive demo"), from Dave's 0.96.114 tests of the tours
on testserver (rate limited often; step 4 to 5 of "The Bottom Line of Planks" didn't scroll to the highlight; 404s
in the console for pages a tour stages). Tier: Core (public Viewer). Built on Viewer 0.80.0. Needs no Metatrash change.

- **Tour-only pages stay off the server** (`src/lib/demo/overlay.ts`). The overlay remembers the space's own files
  from its last full listing (`realFiles`). For a page that exists only in the tab it answers History with no
  versions (`sync.history`), its cards in the browser (`sync.query`, the server answered 404) and a
  `.metatrash.json` in a folder the tour made with a 404 of its own. A staged change to one of the space's own files
  keeps its real History (the Sales tour compares revisions A and B).
- **Fewer reads for cards answered in the browser** (`readSource`): one listing per folder serves a page's cards for
  four seconds; the space's files are read four at a time and kept for two minutes. Before, every card on every step
  read every file of its folder.
- **One reload per staged change** (`src/App.svelte` `onDemoChange`): while the tour is busy it opens or reads the
  page itself, so the change listener stays quiet. Before, each staged step read the page and the file list twice.
- **Exit, Finish, Next and Start Again** (`runner.svelte.ts`): ending a tour on a page that existed only in the tab
  opens the Finish page or the tour's start page instead of reading the vanished page (the 404s for the deposit
  reminder and the month-end report).
- **The highlight stays in view** (`TourBubble.svelte`): for five seconds after a step opens, the bubble brings its
  target back into view whenever cards filling in above push it out; the visitor's wheel, touch, keys or a click end
  that. (0.78.0 stopped after the first time it was in view.)

**Tested**: svelte-check (0 errors, 0 warnings), `npm run test:tours` (6 pass, one new for the overlay: a staged-only
page's History, settings and cards make no request; two cards share one listing and one read per file),
`vite build --mode web`. Not yet clicked through in a browser.
