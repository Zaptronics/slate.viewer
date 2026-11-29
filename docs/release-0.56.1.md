# Slate Viewer 0.56.1: workflow calls, suggestion lists, waiting for changes

Prepared 2026-11-29 by Claude (thread "Build collaborative forms and
workflows", Dave testing 0.96.86 on testserver). Tier: Core (public
Viewer). Company 0.96.87 carries it.

- `siteAccount.ts` `accountPost`: puts the slash between
  /api/v1/site/account and the route. Since 0.54.0 every workflow call
  (publish, start, record, step, tasks) went to
  /api/v1/site/accountworkflows/... and got 404, which the task check took
  as "no workflows here".
- Keydown handlers (App `webKeepsKey` and the shortcut handler, Alt access
  keys, MenuBar): `event.key` can be undefined (Chrome sends such a
  keydown when a datalist suggestion is picked), which threw "Cannot read
  properties of undefined (reading 'toLowerCase')".
- Watching the open space (web.ts `poll`): `files?since=<state>&after=<state>`, the long poll
  Metatrash Sync uses (Core holds it up to 25 s, `listWaitTime`; capped by
  `global.maxListWaiters`, 256 by default). Asked again 0.5 s after each
  answer; the poller's timeout is 40 s. An unchanged answer that came back
  at once (under 2 s) or with `retryAfterSeconds` (the server is holding
  as many as it may) backs off like a failure, from 5 s up to 60 s.
- Activity (`activity?viewing=`): idle every 45 s (was 15 s; the server
  forgets presence after a minute), 3 s while something runs, and at once
  when the watch hears of a change.

Checked: svelte-check 0 errors, `npm run build:web` OK, `test:polling` and `test:listing` pass (Linux copy).
