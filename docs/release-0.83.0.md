# Slate Viewer 0.83.0: guided tours on the website, from testing 0.96.115

Prepared 2026-12-09 by Claude (thread "Plan the Collumii interactive demo"), from Dave's 0.96.115 notes on testserver.
Tier: Core (public Viewer). Built on Viewer 0.81.0; numbered after 0.82.0 (live editing and Back fixes from the
thread "Build Collumii autosave and live editing"), which may need a merge in `src/App.svelte`. Goes with the Core
change "missing page: back to the space home for a guided tour's page" (`web/tour-return.js`).

- **Reading on the website is the Editing switch** (`src/App.svelte` `tourHost.reading`, `restoreMode`). 0.78.0
  put the page in Slate's Preview while the site's Editing switch stayed on: the toolbar said Editing on a page in
  reading view, and toggling it got the two out of step. On the website a tour now turns the switch off (and back on
  at Exit when it was on); the desktop app keeps switching to Preview.
- **Anchors only on what is drawn** (`src/lib/demo/anchors.ts`). Slate keeps a page's editing and reading views in
  the document at once, one hidden. After the step 2 form (and at step 6) the anchor found the card in the hidden
  view: a rectangle of zeros, so no ring and the bubble placed at the top left. Anchors now skip elements with no
  layout, and the bubble treats an empty rectangle as nothing to point at (`TourBubble.svelte`).
- **Pages only a tour had** (`src/lib/demo/overlay.ts` `rememberTourPage`, `wasTourPage`). The website's address of
  every page that exists only in the tab is kept in sessionStorage (`slate-viewer.tour-pages`). Back or Forward to
  one after the tour ended opens the space's home page instead of "File or revision not found", and rewrites that
  history entry. A reload of one goes to the server, whose missing page (Core) sends the tab to the space's home
  page; a tour still running then opens its step's page again (0.78.0 resume).

**Tested**: svelte-check (0 errors, 0 warnings), `npm run test:tours` (6 pass), `vite build --mode web`. The Core
template renders with the script (checked with html/template); Core's missing page test needs the database and was
not run here. Not yet clicked through in a browser.
