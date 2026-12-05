# Slate Viewer 0.67.0: PDFs in the document area, Ctrl+click to open in your own app

Prepared 2026-12-05 by Claude (thread "Build the remaining small bugs", Dave 2026-12-05). Tier: Core (public Viewer:
one person's own instance views PDFs the same way). Built on Viewer 0.66.0; ships with Company 0.96.105. No server
change needed.

- `src/lib/PdfView.svelte` (new), `src/App.svelte` (`showPdf`, `openFromFolder`): a PDF opens over the document
  area, read only, on the website and in the desktop app. It is drawn with pdf.js (`pdfjs-dist` 6.5.438, loaded only
  when a PDF opens) from the file's bytes, fetched from `backend.files.url` (the site's `?raw`, which sends PDFs only
  as downloads, or the desktop app's asset address). Pages are drawn as pictures when they come near the screen;
  zoom out/in, Fit width (Ctrl+-, Ctrl+=, Ctrl+0), Esc closes. Nothing in the PDF runs: no scripts, forms or XFA, and
  links in it aren't followed; text can't be selected yet. A PDF with a password, or a broken one, says so and offers
  to open it in the computer's own app.
- Ctrl+click (`fileClickOptions` in `src/lib/types.ts`, `OpenOptions.external`, `openExternally` in `src/App.svelte`):
  in Files, Ctrl+click (Cmd+click) hands any file to the computer's own app for its type (desktop app: the system's
  default app; website: the file downloads, a text file from its text, a virtual file from `?raw`). Also on the
  right-click menu ("Open in Your App" / "Download"). Shift+click and the middle button still open a new window or
  tab, as Ctrl+click did before.
- `vite.config.ts`: `.mjs` assets (pdf.js's worker) are written out as `.js`, the type Metatrash serves for the
  website's scripts. The worker comes from the site itself, which the site's `script-src 'self'` allows.
- Checks: `svelte-check` (0 errors), `npm run build:web`, and a headless Chromium run of `PdfView` under the website's
  Content-Security-Policy with a 2-page PDF (both pages drawn, zoom, close) in a cloud copy. Run `npm run check` and
  `npm run build:web` on the laptop (Windows node_modules), and try a PDF in the desktop app.
