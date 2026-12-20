# Slate Viewer 0.104.0: a warm welcome

Prepared 2026-12-20 by Claude (thread "Help new users get started"), from Dave's notes on testing Collumii 0.96.139.
On top of 0.103.0; ships in Collumii 0.96.140 with Metatrash 0.149.0 (unchanged). Tier: Core.

## What changes

- **A welcome before the username** (`lib/GettingStarted.svelte`): a new account's wizard opens on a welcome page
  ("Welcome to <brand>!", a party popper, a line or two, Next and a small Skip) with a burst of confetti, then step 1.
  Words from the edition (`gettingStarted.welcomeTitle`, `welcomeText`).
- **Confetti** (`lib/Confetti.svelte`): two party poppers from the bottom corners on a canvas that lets every click
  through, gone after about four seconds; `fireworks={n}` adds n bursts in the air (Collumii's page after paying
  uses 4). No library. Nothing is drawn for people who ask their system for less motion.
- **The wizard comes back until there is a username** (`App.svelte`): every visit (new tab or sign-in) of an account
  without one opens it; Skip for now hides it for this tab only (was: for good in this browser).

## Tests

svelte-check, every `test:*`, `build`, `build:web`; the welcome page checked by eye
(/mnt/project-files/getting-started/wizard-welcome.png).
