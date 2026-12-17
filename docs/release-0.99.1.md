# Slate Viewer 0.99.1: your own theme in Edit; line and paragraph spacing

Prepared 2026-12-17 by Claude (thread "Continue small fixes and Obsidian release I"). Tier: Core (how one person
reads and writes their own notes). On top of 0.99.0, with Slate 0.40.1 in Company 0.96.132. Previous guide:
[release-0.99.0.md](released/release-0.99.0.md).

## What changes

- **Edit follows your own theme** (Dave 2026-12-16 on testserver: fonts, size and line length were ignored while
  editing): Slate 0.40.1's live editor takes the same variables as Preview.
- **Line spacing and paragraph spacing** (Dave 2026-12-17: just these two; finer control will be Enterprise CSS):
  `ThemeEditor.svelte` has Line spacing (Tight 1.3, Snug 1.5, Normal, Relaxed 1.9, Loose 2.2) and Paragraph spacing
  (Close 0.4, Normal, Roomy 1.5, Wide 2, Very wide 3). `theme.ts` keeps `lineHeight` (1.2-2.6) and
  `paragraphSpacing` (0-3) and sets Slate's `--line-height` and `--paragraph-spacing`. Kept with the account like
  the rest; older apps ignore the two keys.

**Tested**: svelte-check 0 errors; `npm run test:release-i` (new spacing test) and the other tests; `build:web`;
browser check (28) on a scratch server, plus measurements in Edit and Reading with and without a theme: with Serif
20 px, 760 px, Loose and Wide both modes use Charter 20 px, 44 px lines, 760 px text; with no theme both are as
before (Inter 16 px, 27.2 px lines, same gaps).
