# Slate Viewer 0.92.0: updater limited to the official repositories, nothing written inside .git folders

Prepared 2026-12-11 by Claude (thread "Fix the roadmap items for Sunday's release"). Tier: Core (public Viewer).
Built on Viewer 0.91.0 (Obsidian parity release E). Goes with Core 0.135.0, in Company 0.96.123. Desktop only: the
website's Viewer is unchanged apart from its version number.

- `src-tauri/src/updates.rs`: `release_url_ok` accepts only `https://github.com/<owner>/<repo>/releases/download/...`
  for the Metatrash and Slate Viewer repositories (`Zaptronics/metatrash`, `Zaptronics/slate.viewer`, and the
  `davezap/` names, any letter case), and refuses `%` in the path. Before, any owner's repository passed, so a
  tampered manifest could point the updater anywhere on GitHub (audit leftover).
- `src-tauri/src/guard.rs`: `in_git_folder`: writing, moving or removing anything inside a `.git` folder (any letter
  case, also after resolving links) is refused, including extension-less files such as `.git/hooks/pre-commit`,
  which the extension rules let through before (audit leftover).

**Tested**: `cargo test --lib` (40 pass, including `git_folders_are_never_changed` and the updater URL tests with the
real manifests' Zaptronics URLs).
