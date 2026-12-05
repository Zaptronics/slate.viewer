# Slate Viewer 0.54.0: folders stay, delete protection, folder moves on the website

Prepared 2026-11-29 by Claude (thread "Fix the small bugs batch", Dave
testing 0.96.83), for release with Core 0.108.0 in Company 0.96.84. Tier:
Core (public Viewer). Slate 0.27.0 (form sections, fill in one section;
see the workflows section below).

- Folder Properties, Security page: "Protect from deleting" (Off / this
  folder / everything in it) writes `deleteLock` ("folder" / "all") in the
  folder's .metatrash.json (`folderSettings.ts`: `deleteLock`, never
  inherited, kept in the file's key order). Only people set it; Core
  0.108.0 refuses it from agents.
- Delete in Files: on the desktop, `deleteLockOf` (space.ts) refuses before
  anything goes to the Recycle Bin or Trash, as Core decides. The desktop's
  folder descriptions (`workspace.rs`) carry `deleteLock`. On the website
  the server's `delete_locked` refusal is shown.
- Website delete dialog: "It is deleted from the space. Earlier versions
  stay in the space's history." (no Recycle Bin on the website).
- Website rename and drag of a folder: the same `move` with the folder's
  path (Core 0.108.0 moves the whole folder); a server older than that
  says "This server can't rename or move folders yet".

Desktop folders follow Core's new rule through Metatrash Sync (0.108.0): a
folder deleted or renamed on the computer is deleted in the space as a
whole, so it doesn't come back.

`svelte-check` passes, `npm run build:web` builds, and the listing,
polling, templates and activity tests pass (cloud copy, 2026-11-29). The
one-field `workspace.rs` change was not compiled in the cloud (no GTK
there): the desktop build checks it.

## Workflows (forms thread, slice 3b; Enterprise, Company 0.96.84)

- `src/lib/workflows.ts`: the account routes `workflows/publish`, `start`,
  `record`, `step`, `tasks` (Company `internal/workflows`), each a POST;
  `siteAccount.ts` `accountPost`, and `AccountError.fields` (a refused
  answer's field problems).
- Listing (`backend/listing.ts`, `web.ts`): files with `record` (record
  pointers, Core 0.105.0) are kept per folder; `backend.sync.records(root)`.
- `src/lib/RecordBar.svelte`: above a record pointer on the website: the
  steps, status, History, and Fill In / Save / Send Back / Decline /
  Cancel Request as the record allows. Fill In starts Slate 0.27.0's fill
  mode with the record's template, the reader's section and the answers
  of earlier sections; Submit sends `step submit`. The file is locked
  (`spaceLock`).
- A template whose front matter names `workflow:`: fill mode shows only the
  first section; Send calls `workflows/start` instead of the submissions
  resource. FormBanner gets Publish Workflow (website, writable space).
- ActivityBar: a red dot on the Private space button while a task is
  unread (`workflows/tasks`, every 2 minutes; off on a site without the
  route).
- Not in this release: dragging a file out of the Private space into
  another space (copy).
- Checked: svelte-check (0 errors) and `npm run build:web` on a Linux copy
  of these files.
