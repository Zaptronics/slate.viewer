# Slate Viewer 0.101.1: links in bases (Slate 0.42.1)

Prepared 2026-12-18 by Claude (thread "Build Excalidraw, calendar, tasks, Gantt and reporting"). On top of 0.101.0.
Ships in Collumii 0.96.135 with Metatrash 0.145.1. Previous guide: [release-0.101.0.md](released/release-0.101.0.md).

## What changes

- Slate 0.42.1 in `public/slate/`: a `[[link]]` property in a base (Obsidian writes `client: "[[Acme]]"`) shows as the
  note's name and opens it; it showed the raw `[[...]]` text. With Metatrash 0.145.1 the website also gets such a
  property as one value (0.145.0 gave "[Acme]", so `client.asFile()` found nothing). The desktop app reads front matter
  itself and needs no server.

## Files

`public/slate/*`, `package.json`, `package-lock.json`, `docs/`.
