# Slate Viewer 0.97.1: pinned searches remember Exact; pins follow the account

Prepared 2026-12-13 by Claude (thread "Fix findings from the 0.96.126 test run"), from Dave's testing of Company
0.96.128 on testserver. Tier: Core (how one person works on their own notes). On top of 0.97.0; Core stays 0.139.1;
in Company 0.96.129. Previous guide: [release-0.97.0.md](released/release-0.97.0.md).

## What changes

- **Pinned searches remember Exact** (`pins.ts` `Pin.exact`, `SearchSection.svelte`, `App.svelte` `openPin`): pinning a
  search with the Exact switch on pins the exact search; opening that pin turns the switch back on (best-match pins
  turn it off, as before). An exact search and a best-match search for the same words are two pins; the pin's second
  line says "Exact search".
- **Pins follow the account** (`pins.ts` `withPlacePins`, `readAccountPins`; `App.svelte` `pinsFor`,
  `savePinsToAccount`): on the website, signed in, every folder or space's pins are kept with the account as one
  setting, `pins` (Core 0.139.0's `/api/v1/site/settings`), and loaded at sign-in, so signing out and in again, or
  another browser, brings them back (Dave lost them over a sign-out on testserver). The browser keeps its own copy as
  before; a place the account has no list for yet uploads the browser's. The server keeps at most 16 KiB a setting:
  the places changed longest ago go first, and a single list too long keeps its first pins. The desktop app keeps
  pins on the computer.

**Tested**: svelte-check 0 errors; every `npm run test:*` (pins: exact searches, the account setting, trimming); both
builds; browser checks against a scratch server (Core 0.139.0 + this Viewer): pin an exact search, switch off, open
the pin (Exact back on, "Exact search"), the account's setting holds the pins, a new browser has them; and 0.97.0's
pin checks (mark, drag to pin, F2 on a pin) and the layout in a second browser again.
