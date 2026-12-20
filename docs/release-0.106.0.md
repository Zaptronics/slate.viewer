# Slate Viewer 0.106.0: one getting started guide, in the Private space, with a tour that plays there

Prepared 2026-12-20 by Claude (thread "Let people change data without editing the page"), from Dave's notes on testing
Collumii 0.96.141. On top of 0.105.0; ships in Collumii 0.96.142 with Metatrash 0.149.0 (unchanged). Tier: Core.

## What changes

- **One guide, in the Private space** (`App.svelte` finishGettingStarted, `lib/gettingStartedGuide.ts`; Dave: "I would
  rather there be one in the user's Private space"): the wizard always writes Getting started.md and its tour to the
  Private space (to the space just made only on sites without Private spaces). A space made in the wizard opens with
  the guide beside it; without one, the guide opens beside the space they land in. The page names Ctrl+Shift+P.
- **A tour from a Private page plays in the Private space** (`App.svelte` tourHost): a Private space only opens beside
  another space, so 0.105.0 could not start a tour there. A `#tour/...` link on a page open beside now plays the
  Private space's tour: its files, its pages, and its own side-bar section. The getting started tour points at that
  section and its New file and New folder buttons (`FilesSection` `tourPrefix`, tour points `panel-private`,
  `private-new-note`, `private-new-folder`); resuming after a reload finds it again.
- **The tour's bubble is always on top** (`lib/demo/TourBubble.svelte`; Dave): it was under the account menu and
  Settings. It now sits above both.
- **Side bar buttons get the bubble beside them** (Dave: the folder name box was half hidden): a step pointing at a
  button in the left side bar places the bubble to its right, not below, where New file and New folder open their
  name box.

## Tests

svelte-check, every `test:*` (tours: the Private guide has the tour with its points and panels), `build:web`. The
tour in the Private space checked on testserver in Collumii 0.96.142.
