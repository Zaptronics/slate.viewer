# Slate Viewer 0.73.0: guided tours with changes kept in the tab

Prepared 2026-12-07 by Claude (thread "Plan the Collumii interactive demo"). Tier: Core (public Viewer): any space owner
can write tours for their own space; Collumii's guide characters and the Grandiose Bridges tours are Company. Built on
Viewer 0.71.0 (branch demo), numbered 0.73.0 after live editing (0.72.0). Needs no Metatrash change. Ships in the next Company release with the interactive demo.

- `src/lib/demo/yaml.ts`: reads a tour's front matter (nested mappings and lists, flow `[ ]` and `{ }`, quotes).
- `src/lib/demo/tours.ts`: the tour format (`tour`, `title`, `summary`, `cast`, `start`, `setup`, `steps`; each step
  `who`, `say`, `cameo`, `open`, `panel`, `point`, `prefill`, `action`, `wait`, `stage`, `then-open`, `done`, `links`),
  `{{today}}`, `{{today+N}}`, `{{friday}}`, `{{month}}`, `{{form.x|fallback}}`, and the stage operations.
- `src/lib/demo/overlay.ts`: one tour session per tab in sessionStorage. Wraps the backend in place
  (`installDemoOverlay`, called in `backend/index.ts`): `files.read/list/write`, `sync.query` (a card whose source
  the tour changed is answered in the browser), `sync.submit` (a form sent in the tour's space is filed in the tab,
  never sent). Outside a tour every call goes straight through.
- `src/lib/demo/query.ts`: port of Metatrash `internal/service/dashboard_query.go` (where, group, measure, sort,
  limit, columns; folder, CSV and pattern sources; filed copies' answers). Keep the two in step.
- `src/lib/demo/runner.svelte.ts`, `TourBubble.svelte`, `anchors.ts`: the step runner, the bubble (bottom sheet
  under 800 px, reduced motion respected, Explore folds it to a Resume pill) and the named anchors.
- `App.svelte`: `#tour/<id>[/<step>]` app link (also at the end of a page address on the website), events
  `form-submitted <form>` and `panel-opened <id>`, `data-tour="doc"` on the page, staged changes reload the page and
  the list, a tour resumes after a reload.
- `editionTypes.ts` / `edition.ts`: `tourGuide` (null in the public edition) for an edition's guide characters.

**Tested**: svelte-check (0 errors, 0 warnings); `npm run test:tours` (YAML, card queries against Metatrash's
rules, sources); a node run of the stage operations and overlay against a fake backend (void a CSV row, staged
reply from a template, front matter set, append, remove-rows, a card answered in the browser, the Files list);
`npm run build:web`. Not yet clicked through in a browser against a server: do that on testserver.
