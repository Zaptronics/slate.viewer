# Slate Viewer 0.109.1: Ctrl+click on a PDF page link opens the PDF at that page

Prepared 2026-12-22 by Claude (thread "Let people change data without editing the page") from Dave's check of
Collumii 0.96.145 on collumii.com. On top of 0.109.0. Tier: Core.

## What changes

- **Ctrl+click on a link to a PDF page** (`[report, page 3](report.pdf#page=3)`, Copy Page Link, 0.91.0) on the
  website opens a new tab showing the PDF at that page. Before, the new tab dropped `#page=N` and opened the PDF as a
  note: for a converted PDF the server's text of it, shown as raw Markdown in every mode. A plain click already
  worked.
- **A page of the site opened at a PDF's address** (that new tab, a copied address, a reload) shows the PDF view, at
  the address's `#page=N`, over the PDF's converted note when the space has one; `#page=N` is no longer looked up as
  a heading.

## Checked

- `npm run check`, every `test:*` script, `npm run build:web`.
- Browser on the release: in a note, Ctrl+click a page link from Copy Page Link: a new tab with the PDF at that page;
  Close shows the converted note. Reload the tab: the same.
