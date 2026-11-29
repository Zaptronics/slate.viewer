# Slate Viewer 0.55.0: the Private space beside the open space

Prepared 2026-11-29 by Claude (thread "Build collaborative forms and
workflows", Dave testing 0.96.84 on testserver). Tier: Core (public
Viewer). No Core, Slate or Company code change; Company 0.96.85 carries it.

- Sidebar: the Private space is a section (`SectionId` 'private', off by
  default), shown only on the website when the account has one. The lock
  button in the ActivityBar toggles it like the other sections (no more
  switching the page into the Private space); the red dot stays on it.
  View menu: Private Space.
- The section is a read-only FilesSection over `/spaces/<username>/private`
  (listed with `files.list`, refreshed when it shows, with show-hidden and
  with each task check). Task files are locked; unread tasks are bold.
  In the Private space itself the section says its files are in Files.
- Opening a file from it opens it beside the open space: Files, New,
  Rename and the page address stay on the open space. The document side
  follows the file's own space: `besideRelative`, `currentRecord` from the
  Private space's record pointers (RecordBar works), and `lockReason`
  (record files and .metatrash.json locked). Forms, policies and quizzes
  stay with the open space. The server checks every read and save against
  the file's own space.
- web.ts keeps the Private space's listing beside the open space's.
- Search: the open space and the Private space searched together, mixed
  file by file; Private space results carry a padlock, the open space's
  none (Dave).
- Delete: on the website the folders' `.metatrash.json` (around the item
  and, for a folder, up to 40 folders inside it) are read first, so
  Protect from deleting is said before the "Delete …?" question. The
  server's `delete_locked` refusal still covers anything missed.

Checked: svelte-check 0 errors, `npm run build:web` OK (Linux copy).
