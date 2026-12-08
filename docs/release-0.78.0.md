# Slate Viewer 0.78.0: guided tour fixes from testing the Wobbly tour

Prepared 2026-12-08 by Claude (thread "Plan the Collumii interactive demo"), from Dave's walk through "A Slightly
Wobbly Situation" on testserver (Company 0.96.113). Tier: Core (public Viewer: guided tours belong to any space).
Built on Viewer 0.77.0. Needs no Metatrash change.

- **Reading view during a tour** (`src/lib/demo/runner.svelte.ts` `enter`, `src/App.svelte` `tourHost.reading`).
  Edit mode got in the tours' way. Starting a tour and entering each step switch to Preview; Exit puts back the
  mode the visitor had when the tour started.
- **Back leaves the tour** (`onPopState` -> `tourRunner.navigatedAway`). Back or Forward to another document folded
  nothing, so the bubble stayed over the home dashboard and Next pointed at it; a refresh kept it there. Now it folds
  to the Resume pill (kept across a reload, `DemoSession.folded`); Resume, and a reload of an unfolded tour, open the
  step's page again (`pageFor`: the step's own page, else the last one an earlier step opened, else the start).
  Coming back to a step whose page is open leaves it alone, so a half-filled form keeps its answers.
- **Pages open at their top** (`loadHere` `atTop`, `showDocumentPlace(atTop)`). A tour's page no longer picks up
  the scroll place last left there. The bubble brings its target into view and tries again for three seconds while
  the page settles (cards drawn late), until it has been in view once (`TourBubble.svelte` `measure`).
- **`row:<text>` anchor** (`src/lib/demo/anchors.ts`): the innermost table row or list item, a card's included,
  holding that text.
- **`{{form.<form id>.<field>}}`** (`src/lib/demo/tours.ts` `fill`, `overlay.ts` `DemoSession.forms`). Every form's
  answers are kept by form id. The "Safe passage restored" reply said "Dear ," because the visit report form, sent
  after the problem report, had no name.
- **Next tour and Finish page** (`Tour.next`, `Tour.finish`): front matter `next: { tour: <id>, title: <text> }`
  puts a "Next: <title>" button on the closing card; `finish: <page>` is opened by Finish.

The Grandiose Bridges tours were changed to match (step 3 points at `row:Plank oscillates when traversed`, the
replies use `{{form.gb-problem.name|Doris Featherstone}}`); with an older Viewer they fall back gracefully.

**Tested**: svelte-check (0 errors, 0 warnings), `npm run test:tours` (5 pass, one new), `vite build --mode web`.
Not yet clicked through in a browser.
