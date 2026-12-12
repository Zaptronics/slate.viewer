# Slate Viewer 0.95.0: several accounts in one browser

Prepared 2026-12-12 by Claude (thread "Stay signed in as several accounts"). Tier: Core (signing in is what one person
running their own instance needs; one person often has a work and a home account). On top of 0.94.0 (Obsidian release
G); with Core 0.137.0 (several accounts) and 0.138.0 (G), in Company 0.96.126.

## What changes

- **Account menu** (`src/lib/TitleBar.svelte`): reads `accounts` and `maxAccounts` from `GET /api/v1/site/session`
  (Core 0.137.0) each time it opens. Under "Signed in as", **Switch account** lists the browser's other accounts (name,
  email), each with its own **Sign out**; **Add another account** goes to `/login/another` (or says the browser holds
  the most it can); **Sign out of {account}** when there are others, and **Sign out** becomes **Sign out of all
  accounts**. Switching is `POST /api/v1/site/accounts/switch`, signing one out `POST .../accounts/signout`, both
  `{"account": name}` with the CSRF header; errors show in the menu.
- **Each account's last page** (`src/lib/site.ts`): the remembered place is also kept per account
  (`metatrash.lastPlace:<account>`; `rememberPlacesWhile(signedIn, account)`). Switching opens the page the account
  had open last (`placeAfterSwitch`, which also makes it the browser's last place so the home page doesn't send it to
  the other account's page), or the home page. Signing out of all forgets every account's place
  (`forgetAllPlaces`); signing out of one forgets its own (`forgetAccountPlace`).
- `src/lib/siteSpaces.ts`: `PickerSession.accounts`, `maxAccounts`, `OtherAccount`.
- On an older server (no `accounts` in the session) the menu is as before.

**Tested**: svelte-check 0 errors. Server side: Core `TestBrowserAccounts`, `TestSignInFromAnotherSiteKeepsAccounts`;
on testserver, Company `testcases.py run accounts`.
