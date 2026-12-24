# Slate Viewer 0.113.1: a space's size reads properly

Prepared 2026-12-24 by Claude (thread "Release connector titles and phone intro"), from Dave's note: the space
settings showed "2.00 GBof 2.00 GB". On top of 0.113.0. Tier: **Core** (every instance shows space sizes). Rides
Company 0.96.148.

## What changes

- **Settings, Spaces**: a space with a storage limit shows "2.00 GB of 2.00 GB" (the space list and the space's
  own page), and "Your spaces take up ... of ..." keeps its space too. Svelte drops the leading space of text that
  starts an `{#if}` block, so " of " became "of "; the word is now `{' of '}`.

## Checked

Svelte 5.57.2's compiler on the old and new markup: the old output is `of ${...}`, the new ` of ${...}`. After
release: Settings, Spaces, a space with a limit.
