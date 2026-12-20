# Slate Viewer 0.107.0: a tour that keeps out of the way, Start Tour readable everywhere, back where you were after signing in

Prepared 2026-12-21 by Claude (thread "Let people change data without editing the page"), from Dave's notes on testing
Collumii 0.96.142. On top of 0.106.0; ships in Collumii 0.96.143 with Metatrash 0.150.0. Tier: Core.

## What changes

- **Only what the tour rings can be clicked** (`lib/demo/TourBubble.svelte`; Dave): while a step shows, a click
  anywhere but the ringed part of the app and the bubble is held back, and the bubble gives a little shake. Settings
  or a menu opened in the middle of a tour could hide the bubble's buttons, and clicking outside them closed the tour
  too. A step waiting on a form still lets the whole page be used, and New file's name box works on steps waiting for
  a note or folder (tours written before 0.107.0 included). This applies to every tour, the demo space's too.
- **Explore is now Pause and explore**: it folds the tour away so anything can be clicked; Resume carries on.
- **The getting started tour rings each thing it has you open** (`lib/gettingStartedGuide.ts`, 14 steps): the name box
  after New file and New folder, Change Space's list, and the Settings dialog, so the bubble moves beside them instead
  of over them. A step about something else closes Change Space, the account menu and Settings (`TitleBar.svelte`,
  `App.svelte`). The last step rings nothing and says what to try next; Finish opens the Getting started page.
  Tour points can now name a fallback (`name-box|new-note`), for Back to a step after the box has closed.
- **A tour that stages nothing has no "Demo: ... saved for nobody" line**: the getting started tour makes real notes.
- **Start Tour is a button in reading too, and its words show in editing** (`app.css`): reading drew it as a plain
  link, and in editing Slate's link colour on the words inside matched the button.
- **Signing in again opens where you left off** (`lib/site.ts`, `TitleBar.svelte`; Dave): signing out forgot every
  account's last place, so signing in landed on the home page. Signing out now forgets only the browser-wide place;
  the account's own is used when that account signs in on the home page.
- **The space made in the wizard gets a Welcome page** (`spaceWelcomeFiles`): what a space is for, how to invite
  people and the three levels (Read, Change data, Edit). It was empty.

## Tests

svelte-check, every `test:*` (tours: the guide's steps, waits, points and panels, and the welcome page), `build:web`.
In a browser on testserver with Collumii 0.96.143 (its check step 25).
