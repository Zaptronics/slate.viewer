# Slate Viewer 0.59.0: download files and folders

Prepared 2026-11-30 by Claude (thread "You Code, I test.", Dave testing
Company 0.96.89). Tier: Core (public Viewer). Needs Metatrash 0.110.0 for the
downloads (an older server answers them with 404). Company 0.96.90 carries
it.

- **Download** (`FilesSection.svelte` `startDownload`): on the website a
  file's menu has Download (`path?download`), a folder's Download as Zip
  (`folder/?export`), next to Copy Address. A hidden `<a download>` starts it,
  so the page stays. Not in the desktop app, where the files are on disk.
- **Links to missing files** (App `followLink`): on the website a link to a
  file that is neither a virtual file of the space nor readable now says so
  (`linkProblem`), instead of going to `file?raw` and a 404. Dave's
  `[data](text.csv)` beside `test.csv` was this case. Pictures still go to
  `?raw`.
- **CSV grid**: the Show as Text button and its state (`gridAsTextFor`) are
  gone (Dave); Edit and Source show the text.

Checked: svelte-check 0 errors, 0 warnings. `test:csv` unchanged.

## Release

Released with Company 0.96.90 by its laptop helper:

```powershell
Set-Location 'C:\Claude\zt\metatrash.com'
.\scripts\release-laptop.ps1 -Version 0.96.90
```

Then Claude publishes `changenotes_0.58.0.md` and `changenotes_0.59.0.md`
to the `dave-zap/metatrash-com` space at `tools/slate-viewer/change-logs/`
and reads them back.
