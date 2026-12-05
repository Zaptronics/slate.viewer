# Slate Viewer 0.53.0: deleting folders on the website

Prepared 2026-11-29 by Claude (thread "Fix the small bugs batch", bug 7,
found by Dave testing 0.96.82 on testserver), released with Core 0.107.0.
Tier: Core (public Viewer). Slate is unchanged (0.26.2).

The website's `trash` sent `DELETE .../file?path=<folder>` for a folder, which
the server answers 404 ("File or revision not found"): a folder isn't a file.
Now `trash` asks `folderAt` first: the open space's kept list (0.52.0) says
whether the path is a file or a folder (anything under `path/`), and when it
doesn't know, one `files?prefix=path/&limit=1`. A folder is deleted with
`DELETE .../folder?path=<folder>` (Core 0.107.0) from the kept list's state,
non-strict, so it goes ahead unless something in the folder changed. A
server older than 0.107.0 answers a plain 404, said as "This server can't
delete folders yet". The desktop (Metatrash Sync folders) is unchanged.
`web.ts` (`trash`, `folderAt`).

`svelte-check` passes (0 errors, 0 warnings, cloud copy); `npm run
build:web` builds. The listing tests are unchanged and pass.
