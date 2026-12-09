# Slate Viewer 0.82.0: live editing for the people editing; one leave question; Forward after Settings

Prepared 2026-12-09 by Claude (thread "Build Collumii autosave and live editing"), from Dave's checks of Company
0.96.115 on testserver (6a live editing, 6c Back/Forward). Tier: Core (public Viewer). Built on Viewer 0.81.0. Needs
no Metatrash change.

- **Live only while editing** (`src/App.svelte` `liveEligible`, an effect on `editing`): a window in reading view
  leaves the live copy (and joins again when Editing is turned on), so others' "live" mark and cursors list only the
  people editing. A reader still sees each saved version as before. The mark stays compact: "live · Name" or
  "live · N others", with every name in its tooltip.
- **One join at a time** (`startLive`/`stopLive`, `liveGen`): a join that finishes after a newer join or a leave
  stands down. Before, a save that reloaded the file while Autosave came back on could start two links; the second
  showed as a cursor of your own until the server timed it out.
- **Turning Editing on again rejoins** (`stopLive` `liveStopping`, `startLive`): others' changes arriving while it
  left, or the send made as the page opened, no longer mark the file as a private copy, which kept it out of the live
  copy until a reload.
- **Leaving the page leaves the live copy** (`pagehide`, with keepalive) and a page restored from the browser's
  back-forward cache joins again (`pageshow`).
- **Autosave back on with a newer version** (`setAutosave`, `committingDraft`): the draft's save asks as a draft's
  Save does (Review Changes / Merge and Save / Save Over It / Cancel), not the older Compare / Keep Mine / Cancel.
- **Leaving a page with changes** (`onCloseRequested` on the web): no question when the changes are kept on the
  server (autosave or a private draft, sent with keepalive as the page goes), and only the browser's "Leave site?"
  otherwise. Before, staying on the page then showed Collumii's "Save changes?" too. Live changes still on their
  way keep the browser's question.
- **Forward after Settings** (`noteSettingsEntry`): opening Settings drops the app's Forward list, as the browser has
  dropped the entries that were ahead.

**Tested**: svelte-check (0 errors, 0 warnings), all node tests (53 pass), `vite build --mode web`, and an automated
browser run (headless Chrome, two signed-in people on a local Core 0.125.3 with MariaDB): both see each other; a
reader leaves and rejoins on Editing; Autosave back on over a newer version asks Review Changes / Merge and Save / Save
Over It and leaves no second cursor of your own; reloading with a private draft asks nothing; a closed tab drops at
once; Forward greys after Settings. 11 of 11, three runs. With Core 0.125.2 the ghost and the slow newcomer remain
(both fixed in Core 0.125.3).
