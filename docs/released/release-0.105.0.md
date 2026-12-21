# Slate Viewer 0.105.0: getting started lands in the new space

Prepared 2026-12-20 by Claude (thread "Let people change data without editing the page"), from Dave's notes on testing
Collumii 0.96.140. On top of 0.104.0; ships in Collumii 0.96.141 with Metatrash 0.149.0 (unchanged). Tier: Core.

## What changes

- **The wizard opens the space it made** (`App.svelte` finishGettingStarted): a space made in the wizard now comes first.
  With the guide ticked, the guide and its tour are written there and the guide opens; without it, the space opens.
  Only when no space was made does the guide go in the Private space.
- **The tour works** (found by Dave): a Private space never opens as a space of its own, only beside another one, so a
  Start Tour there looked for `tours/` in the other space ("This space has no tours"). The Private space's guide now
  has no tour; it says the tour waits in the first space they make (Ctrl+Shift+P, Getting Started).
- **A livelier guide** (`lib/gettingStartedGuide.ts`): a wave, a Reading or editing tip, five things to try (incl.
  typing / and the three member levels), a table of ideas for first notes and a Stuck? callout with the help link.
- **Start Tour stands out** (`app.css`): any link to `#tour/<id>` in a document is drawn as a button in the page's
  accent colour, with a play mark.

## Tests

svelte-check, every `test:*` (tours: the Private page has no tour, the space page has the button link and names the
Private space), `build:web`. Start Tour checked on testserver in Collumii 0.96.141.
