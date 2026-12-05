# Slate Viewer 0.67.1: forms and notices show in the public space

Prepared 2026-12-06 by Claude (thread "Reset the public demo space nightly", Dave 2026-12-06: the Management
dashboard's "This week's strategic initiative" card said "Sign in to see and acknowledge notices" while signed in).
Tier: Core (public Viewer). Built on Viewer 0.67.0. Needs Metatrash 0.118.1, which answers the public space's
notices; ships with the next Company release.

- `src/lib/backend/web.ts` (`notices`): the public space is no longer refused. Metatrash 0.118.1 answers every
  notice and form there as not done yet and records nothing; sending a form or acknowledging a notice there gets a
  403 that says it's a demo space, which the card shows. Other spaces still need signing in, as before.
- Checks: a one-line condition change; run `npm run check` and `npm run build:web` on the laptop.
