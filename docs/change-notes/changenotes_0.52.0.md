# Slate Viewer 0.52.0

- **Big spaces open faster.** On the website, a space with thousands of files now loads its file list in a few large requests instead of dozens of small ones, so it opens much sooner.
- **No more wait after each change.** Once a space is open, Files only asks what changed: making a file or folder, or someone else saving, refreshes the list in a single quick request instead of fetching the whole space again.
