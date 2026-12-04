# Slate Viewer 0.62.1: the documentation stays under Help

Prepared 2026-12-04 by Claude (thread "Build small bugs items 9 to 17", small bugs item 21; Dave: the Collumii docs showed under Visited as dave-zap's). Tier: Core (public Viewer). Needs Metatrash 0.111.1, whose site session names the docs space (`docsSpace`); with an older server nothing changes.

- `siteSpaces.ts` `groupSpaces`: the docs space is left out of Recent and Visited.
- `SpacePicker.svelte`: a visited list that holds the docs space forgets it when the picker opens.
- `App.svelte`: opening the docs space no longer records it as visited.
- New `tests/spaces.test.mjs` (`npm run test:spaces`).

Company 0.96.97 carries it.
