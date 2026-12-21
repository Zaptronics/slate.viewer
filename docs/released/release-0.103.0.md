# Slate Viewer 0.103.0: getting started for new accounts

Prepared 2026-12-20 by Claude (thread "Help new users get started"). On top of 0.102.0 (thread "Let people change
data without editing the page"); both ride Collumii 0.96.139 with Metatrash 0.149.0. Tier: Core: every new account on
any Metatrash site needs a username and a first space; Collumii's words come from its edition.

## What changes

- **Getting-started wizard** (`lib/GettingStarted.svelte`): opens on the website for a signed-in account whose
  session says `needsUsername` (Metatrash 0.149.0), once per browser until it has one; again any time from the
  command palette's Getting Started (`#getting-started`). Next is the main button on each step; a small link skips.
  - Step 1, username: says the name is public and shows it in an address (`site/spaces/<name>/my-space`) as it is
    typed; checks each name (half a second after typing stops) and offers the server's free alternatives as buttons;
    says why one is needed (edition words) and that it can't be changed; a checkbox, ticked, adds the getting
    started guide.
  - Step 2, first space: what a space is for and how it differs from the Private space (edition words), its name, or
    the edition's offer (Collumii: the free trial) when the account can't make one yet.
  - Then the guide is written and opened (`App.svelte` finishGettingStarted): in the Private space, else in the new
    space; a guide already there is kept. Without the guide, the new space opens.
- **The guide** (`lib/gettingStartedGuide.ts`): `Getting started.md` ("Welcome to your <brand> space", a Start Tour
  link, what you can do, the edition's docs link) and `tours/getting-started.md`, a hands-on tour: Editing, Files,
  make a note (waits until one is made), write in it, make a folder (waits), Change Space, the account menu (waits
  until opened), Settings and the docs, done.
- **Tours** (`lib/demo`): `reading: false` leaves Editing alone and goes to a page only when a step names one;
  `characters: false` shows the words without the edition's characters or speaker names. New things a step can wait
  for: `editing-on`, `note-created`, `folder-created`, `spaces-opened`, `menu-opened account`. New anchors:
  `editing`, `spaces`, `account`, `settings`, `help`, `new-note`, `new-folder`. The folded pill and the bubble say
  "Guided tour" (was "Guided demo").
- **Brand** (`editionTypes.ts`): `help` (the account menu's help row, also the guide's docs link) and
  `gettingStarted` (`usernameWhy`, `guideBox`, `spaceWhy`).

## Tests

`npm run test:tours` (the guide's page and tour), svelte-check, `build:web`. Checked by eye: both wizard steps
(/mnt/project-files/getting-started/wizard-step1.png, wizard-step2.png).
