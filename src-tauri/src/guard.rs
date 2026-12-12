//! Where the page may ask the app to read and write files (security audit 2026-12-03, F-01a).
//!
//! The page shows documents written by other people (synced spaces, emailed files), so a bug in
//! the renderer must not become "write any file on this computer". The Content-Security-Policy in
//! tauri.conf.json stops injected script from running at all; these checks are the second wall,
//! applied by every command that takes a path from the page:
//!
//! - the path must be absolute and must not climb out with `..`;
//! - nothing is read from places that hold keys and sign-ins (`.ssh`, `.aws`, mtsync's own
//!   credentials, ...);
//! - nothing is written into the system's or apps' own folders (AppData, Library, .config,
//!   Program Files, /etc, ...) or as a dot-file straight in the home folder (`.bashrc`), which is
//!   where programs that start by themselves live (Windows' Startup folder is in AppData);
//! - no program, script or shortcut file is written, renamed or copied into being (`.cmd`, `.exe`,
//!   `.lnk`, ...), so a document can't leave something for the person to run;
//! - nothing inside a `.git` folder is written, renamed or removed: Git runs hooks
//!   (`.git/hooks/pre-commit` has no extension) and commands named in `.git/config`
//!   (`core.fsmonitor`, `core.hooksPath`), so a write there is a program waiting to run.

use std::path::{Component, Path, PathBuf};

/// File types that run something when opened. Writing, renaming to or copying to these is refused.
const RUNNABLE: &[&str] = &[
    "exe", "com", "bat", "cmd", "ps1", "psm1", "psd1", "ps1xml", "psc1", "vbs", "vbe", "js", "jse",
    "mjs", "cjs", "wsf", "wsh", "wsc", "sct", "hta", "msi", "msp", "mst", "msix", "msixbundle",
    "appx", "appxbundle", "appinstaller", "application", "appref-ms", "gadget", "scr", "pif", "cpl",
    "dll", "sys", "drv", "ocx", "lnk", "url", "website", "scf", "reg", "inf", "chm", "jar", "jnlp",
    "settingcontent-ms", "library-ms", "searchconnector-ms", "xll", "xlam", "ppam", "docm", "dotm",
    "xlsm", "xltm", "pptm", "potm", "sh", "bash", "zsh", "csh", "ksh", "fish", "command", "tool",
    "app", "pkg", "dmg", "workflow", "scpt", "applescript", "plist", "desktop", "service", "timer",
    "deb", "rpm", "appimage", "run", "bin", "elf", "so", "dylib", "py", "pyw", "pl", "rb", "php",
    // Security sweep 2026-12-10 (SW-11): more types Windows or macOS open by running something.
    "msc", "diagcab", "cab", "iso", "img", "vhd", "vhdx", "wsb", "theme", "themepack", "ps2",
    "psc2", "webloc", "inetloc", "fileloc", "terminal",
];

/// Folders under the home folder that hold keys and sign-ins: never read or written.
const SECRET_HOME_FOLDERS: &[&str] = &[".ssh", ".gnupg", ".aws", ".azure", ".kube", ".docker", ".netrc", ".git-credentials", ".npmrc", ".pypirc", ".mozilla", ".password-store", ".terraform.d"];

/// Under the user's config folders (AppData\Roaming, AppData\Local, Library/Application Support,
/// ~/.config, ~/.local/share): browser profiles (saved passwords, cookies), key stores and cloud
/// sign-ins. Never read or written (security sweep 2026-12-10, SW-11).
const SECRET_CONFIG_FOLDERS: &[&str] = &[
    "metatrash", "gh", "gcloud", "Google/Chrome", "Google/Chrome Beta", "google-chrome", "chromium", "Chromium",
    "Microsoft/Edge", "microsoft-edge", "BraveSoftware", "Mozilla", "Firefox", "Vivaldi", "vivaldi",
    "Opera Software", "Microsoft/Credentials", "Microsoft/Protect", "Microsoft/Vault", "keyrings",
    "1Password", "Bitwarden",
];

/// The places a check compares against. `Places::here()` reads them from this computer; tests
/// build their own.
#[derive(Clone, Debug, Default)]
pub(crate) struct Places {
    pub home: Option<PathBuf>,
    /// Never written (system and app folders); reading documents from them is fine.
    pub no_write: Vec<PathBuf>,
    /// Never read or written (credentials).
    pub secret: Vec<PathBuf>,
    /// Writable although inside a `no_write` folder: the temporary folder (Windows keeps it in
    /// AppData\Local\Temp), where an emailed document is often opened from.
    pub temp: Option<PathBuf>,
}

impl Places {
    pub(crate) fn here() -> Places {
        let env = |name: &str| std::env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from);
        let home = if cfg!(windows) { env("USERPROFILE") } else { env("HOME") };
        let mut no_write = Vec::new();
        let mut secret = Vec::new();
        if let Some(home) = &home {
            for name in ["AppData", "Library", ".config", ".local"] {
                no_write.push(home.join(name));
            }
            for name in SECRET_HOME_FOLDERS {
                secret.push(home.join(name));
            }
        }
        for name in ["APPDATA", "LOCALAPPDATA", "ProgramData", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "SystemRoot", "windir", "XDG_CONFIG_HOME"] {
            if let Some(dir) = env(name) {
                no_write.push(dir);
            }
        }
        if !cfg!(windows) {
            for dir in ["/etc", "/usr", "/bin", "/sbin", "/lib", "/lib64", "/boot", "/var", "/opt", "/System", "/Library", "/Applications", "/private/etc", "/private/var"] {
                no_write.push(PathBuf::from(dir));
            }
        }
        // mtsync keeps its sign-in in the user's config folder (os.UserConfigDir()/metatrash).
        let config = if cfg!(windows) {
            env("APPDATA")
        } else if cfg!(target_os = "macos") {
            home.as_ref().map(|h| h.join("Library").join("Application Support"))
        } else {
            env("XDG_CONFIG_HOME").or_else(|| home.as_ref().map(|h| h.join(".config")))
        };
        let mut configs: Vec<PathBuf> = config.into_iter().collect();
        if cfg!(windows) {
            configs.extend(env("LOCALAPPDATA"));
        } else if let Some(home) = &home {
            configs.push(home.join(".local").join("share"));
        }
        for config in &configs {
            for name in SECRET_CONFIG_FOLDERS {
                secret.push(name.split('/').fold(config.clone(), |p, part| p.join(part)));
            }
        }
        if let Some(home) = &home {
            if cfg!(target_os = "macos") {
                secret.push(home.join("Library").join("Keychains"));
                secret.push(home.join("Library").join("Cookies"));
            }
        }
        Places { home, no_write, secret, temp: Some(std::env::temp_dir()) }
    }
}

/// Normalises for comparing: forward slashes, no `\\?\` prefix, no trailing slash, and lower case
/// where the file system ignores case.
fn key(path: &Path) -> String {
    let text = path.to_string_lossy().replace('\\', "/");
    let text = text.strip_prefix("//?/UNC/").map(|rest| format!("//{rest}")).unwrap_or(text);
    let text = text.strip_prefix("//?/").map(str::to_string).unwrap_or(text);
    let text = text.trim_end_matches('/').to_string();
    if cfg!(any(windows, target_os = "macos")) { text.to_lowercase() } else { text }
}

/// True when `path` is `folder` or inside it.
pub(crate) fn within(path: &Path, folder: &Path) -> bool {
    let (path, folder) = (key(path), key(folder));
    !folder.is_empty() && (path == folder || path.starts_with(&format!("{folder}/")))
}

/// The path as the file system sees it: links and junctions followed for the part that exists,
/// so a link inside a synced folder can't point a write somewhere else.
fn resolved(path: &Path) -> PathBuf {
    let mut existing = path.to_path_buf();
    let mut rest = Vec::new();
    while !existing.exists() {
        match (existing.file_name().map(|n| n.to_os_string()), existing.parent()) {
            (Some(name), Some(parent)) => {
                rest.push(name);
                existing = parent.to_path_buf();
            }
            _ => return path.to_path_buf(),
        }
    }
    let mut out = std::fs::canonicalize(&existing).unwrap_or(existing);
    for name in rest.into_iter().rev() {
        out.push(name);
    }
    out
}

fn shape(path: &Path) -> Result<(), String> {
    if !path.is_absolute() {
        return Err(format!("{} is not a full path.", path.display()));
    }
    if path.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err(format!("{} climbs out of its folder with \"..\".", path.display()));
    }
    Ok(())
}

fn secret_problem(path: &Path, places: &Places) -> Option<String> {
    let real = resolved(path);
    places.secret.iter().find(|dir| within(path, dir) || within(&real, dir))
        .map(|_| format!("Slate Viewer doesn't open files in {}: that folder holds sign-ins and keys.", path.parent().unwrap_or(path).display()))
}

/// The extension (after the last dot) in lower case, if the name has one.
fn extension(path: &Path) -> Option<String> {
    let name = path.file_name()?.to_string_lossy().trim_end_matches(['.', ' ']).to_lowercase();
    let at = name.rfind('.')?;
    (at > 0 || name.len() > 1).then(|| name[at + 1..].to_string())
}

pub(crate) fn is_runnable(path: &Path) -> bool {
    extension(path).is_some_and(|ext| RUNNABLE.contains(&ext.as_str()))
}

/// May the page read this file or list this folder?
pub(crate) fn check_read_in(path: &Path, places: &Places) -> Result<(), String> {
    shape(path)?;
    if let Some(problem) = secret_problem(path, places) {
        return Err(problem);
    }
    Ok(())
}

/// May the page create, change, rename to or copy to this path?
pub(crate) fn check_write_in(path: &Path, places: &Places) -> Result<(), String> {
    check_place_in(path, places, true)
}

/// May the page move this existing file to the bin, or rename it (to a name `check_write` allows)?
/// The same places as a write, but any type: a program file someone synced in can still be removed.
pub(crate) fn check_remove_in(path: &Path, places: &Places) -> Result<(), String> {
    check_place_in(path, places, false)
}

/// True when the path, or where it really leads, is inside a `.git` folder (any case, as
/// Windows and macOS ignore it).
fn in_git_folder(path: &Path) -> bool {
    let is_git = |p: &Path| p.components().any(|c| matches!(c, Component::Normal(n) if n.to_string_lossy().trim_end_matches(['.', ' ']).eq_ignore_ascii_case(".git")));
    is_git(path) || is_git(&resolved(path))
}

fn check_place_in(path: &Path, places: &Places, new_content: bool) -> Result<(), String> {
    check_read_in(path, places)?;
    if in_git_folder(path) {
        return Err(format!(
            "Slate Viewer doesn't change files inside a .git folder ({}): Git runs some of them as programs.",
            path.display()
        ));
    }
    if new_content && is_runnable(path) {
        return Err(format!(
            "Slate Viewer doesn't save program, script or shortcut files ({}). Use your file manager if you really mean to.",
            path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
        ));
    }
    let real = resolved(path);
    if places.temp.as_ref().is_some_and(|temp| within(path, temp) && within(&real, &resolved(temp))) {
        return Ok(());
    }
    if let Some(dir) = places.no_write.iter().find(|dir| within(path, dir) || within(&real, dir)) {
        return Err(format!("Slate Viewer doesn't save into {}: it belongs to the system or to other apps.", dir.display()));
    }
    if let Some(home) = &places.home {
        for candidate in [path, real.as_path()] {
            if let Some(parent) = candidate.parent() {
                let name = candidate.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
                if (key(parent) == key(home) || resolved(parent) == resolved(home)) && name.starts_with('.') {
                    return Err(format!("Slate Viewer doesn't save {name} in your home folder: dot-files there are settings other programs run."));
                }
            }
            // A dot-folder straight under home (.config, .vscode, .cargo, ...) is settings too.
            if let Ok(rest) = Path::new(&key(candidate)).strip_prefix(key(home)) {
                if rest.components().next().is_some_and(|c| c.as_os_str().to_string_lossy().starts_with('.')) {
                    return Err(format!("Slate Viewer doesn't save inside {}: folders starting with a dot in your home folder hold other programs' settings.", home.display()));
                }
            }
        }
    }
    Ok(())
}

/// May the page make this folder the place files are synced into (mtsync add)? Everything a write
/// needs, and not the home folder or a drive itself.
pub(crate) fn check_sync_folder_in(path: &Path, places: &Places) -> Result<(), String> {
    check_write_in(&path.join("x.md"), places)?;
    if path.parent().is_none() || places.home.as_ref().is_some_and(|home| key(path) == key(home)) {
        return Err(format!("Choose a folder of its own for the space, not {}.", path.display()));
    }
    Ok(())
}

pub(crate) fn check_read(path: &Path) -> Result<(), String> {
    check_read_in(path, &Places::here())
}

pub(crate) fn check_write(path: &Path) -> Result<(), String> {
    check_write_in(path, &Places::here())
}

pub(crate) fn check_remove(path: &Path) -> Result<(), String> {
    check_remove_in(path, &Places::here())
}

pub(crate) fn check_sync_folder(path: &Path) -> Result<(), String> {
    check_sync_folder_in(path, &Places::here())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn places(root: &Path) -> Places {
        let home = root.join("home");
        Places {
            home: Some(home.clone()),
            no_write: vec![home.join("AppData"), home.join("Library"), root.join("Windows")],
            secret: vec![home.join(".ssh"), home.join("AppData").join("Roaming").join("metatrash")],
            temp: Some(home.join("AppData").join("Local").join("Temp")),
        }
    }

    fn root() -> PathBuf {
        if cfg!(windows) { PathBuf::from("C:\\guardtest") } else { PathBuf::from("/guardtest") }
    }

    #[test]
    fn documents_in_ordinary_folders_are_fine() {
        let r = root();
        let p = places(&r);
        let notes = r.join("home").join("Documents").join("notes.md");
        assert!(check_read_in(&notes, &p).is_ok());
        assert!(check_write_in(&notes, &p).is_ok());
        assert!(check_write_in(&r.join("home").join("Space").join(".metatrash.json"), &p).is_ok());
        assert!(check_write_in(&r.join("home").join("Space").join(".mt.assets").join("a.png"), &p).is_ok());
        assert!(check_write_in(&r.join("home").join("Space").join("data.csv"), &p).is_ok());
        assert!(check_write_in(&r.join("home").join("README.md"), &p).is_ok());
    }

    #[test]
    fn the_audit_proof_path_is_refused() {
        // write_document to a .cmd in the Startup folder, read_document of SSH keys and mtsync's sign-in.
        let r = root();
        let p = places(&r);
        let startup = r.join("home").join("AppData").join("Roaming").join("Microsoft").join("Windows")
            .join("Start Menu").join("Programs").join("Startup");
        assert!(check_write_in(&startup.join("x.cmd"), &p).is_err());
        assert!(check_write_in(&startup.join("x.md"), &p).is_err(), "no writes into AppData at all");
        assert!(check_read_in(&r.join("home").join(".ssh").join("id_ed25519"), &p).is_err());
        assert!(check_read_in(&r.join("home").join("AppData").join("Roaming").join("metatrash").join("sync-credentials.json"), &p).is_err());
    }

    #[test]
    fn browser_profiles_and_key_stores_are_secret() {
        let p = Places::here();
        let Some(home) = p.home.clone() else { return };
        let config = if cfg!(windows) {
            PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default())
        } else if cfg!(target_os = "macos") {
            home.join("Library").join("Application Support")
        } else {
            std::env::var_os("XDG_CONFIG_HOME").filter(|v| !v.is_empty()).map(PathBuf::from).unwrap_or_else(|| home.join(".config"))
        };
        for inside in [config.join("Google").join("Chrome").join("Default").join("Login Data"), config.join("BraveSoftware").join("x"), home.join(".mozilla").join("firefox").join("logins.json")] {
            assert!(check_read_in(&inside, &p).is_err(), "{}", inside.display());
        }
        assert!(check_read_in(&home.join("Documents").join("Chrome notes.md"), &p).is_ok());
    }

    #[test]
    fn runnable_files_are_never_written() {
        let r = root();
        let p = places(&r);
        let docs = r.join("home").join("Documents");
        for name in ["run.cmd", "RUN.BAT", "a.ps1", "x.vbs", "x.js", "x.hta", "setup.exe", "link.lnk", "site.url", "x.desktop", "x.sh", "x.command", "x.reg", "x.scr", "x.msc", "disk.iso", "x.vhdx", "x.webloc", "x.diagcab", "trick.md.cmd", "trailing.cmd.", "trailing.cmd "] {
            assert!(check_write_in(&docs.join(name), &p).is_err(), "{name}");
        }
        for name in ["notes.md", "a.markdown", "t.txt", "d.csv", "p.png", "cmd", ".cmd-notes.md", "report.pdf"] {
            assert!(check_write_in(&docs.join(name), &p).is_ok(), "{name}");
        }
    }

    #[test]
    fn program_files_may_be_removed_but_not_made() {
        let r = root();
        let p = places(&r);
        let docs = r.join("home").join("Documents");
        assert!(check_remove_in(&docs.join("setup.exe"), &p).is_ok());
        assert!(check_write_in(&docs.join("setup.exe"), &p).is_err());
        assert!(check_remove_in(&r.join("home").join("AppData").join("x.md"), &p).is_err());
        assert!(check_remove_in(&r.join("home").join(".ssh"), &p).is_err());
    }

    #[test]
    fn git_folders_are_never_changed() {
        // Security audit 2026-12-03 leftover: hooks have no extension, so RUNNABLE missed them.
        let r = root();
        let p = places(&r);
        let space = r.join("home").join("Space");
        for path in [
            space.join(".git").join("hooks").join("pre-commit"),
            space.join(".git").join("config"),
            space.join(".GIT").join("hooks").join("post-checkout"),
            space.join("sub").join(".git").join("hooks").join("pre-push"),
            space.join(".git").join("notes.md"),
        ] {
            assert!(check_write_in(&path, &p).is_err(), "{}", path.display());
            assert!(check_remove_in(&path, &p).is_err(), "{}", path.display());
        }
        assert!(check_write_in(&space.join(".gitignore"), &p).is_ok());
        assert!(check_write_in(&space.join(".github").join("notes.md"), &p).is_ok());
        assert!(check_write_in(&space.join("git").join("notes.md"), &p).is_ok());
        assert!(check_sync_folder_in(&space.join(".git"), &p).is_err());
    }

    #[test]
    fn home_dot_files_and_system_folders_are_not_written() {
        let r = root();
        let p = places(&r);
        assert!(check_write_in(&r.join("home").join(".bashrc"), &p).is_err());
        assert!(check_write_in(&r.join("home").join(".profile"), &p).is_err());
        assert!(check_write_in(&r.join("home").join(".config").join("autostart").join("x.md"), &p).is_err());
        assert!(check_write_in(&r.join("home").join("Library").join("LaunchAgents").join("x.md"), &p).is_err());
        assert!(check_write_in(&r.join("Windows").join("x.md"), &p).is_err());
        // Reading a document from AppData (an email attachment opened from Outlook's cache) is
        // fine, and so is saving it while it sits in the temporary folder.
        assert!(check_read_in(&r.join("home").join("AppData").join("Local").join("Packages").join("a.md"), &p).is_ok());
        assert!(check_write_in(&r.join("home").join("AppData").join("Local").join("Temp").join("a.md"), &p).is_ok());
        assert!(check_write_in(&r.join("home").join("AppData").join("Local").join("Temp").join("a.cmd"), &p).is_err());
    }

    #[test]
    fn relative_and_climbing_paths_are_refused() {
        let r = root();
        let p = places(&r);
        assert!(check_read_in(Path::new("notes.md"), &p).is_err());
        let sneaky = r.join("home").join("Documents").join("..").join("AppData").join("x.md");
        assert!(check_write_in(&sneaky, &p).is_err());
        assert!(check_read_in(&r.join("home").join("Documents").join("..").join(".ssh").join("id"), &p).is_err());
    }

    #[test]
    fn sync_folders_need_a_folder_of_their_own() {
        let r = root();
        let p = places(&r);
        assert!(check_sync_folder_in(&r.join("home").join("Collumii").join("team"), &p).is_ok());
        assert!(check_sync_folder_in(&r.join("home"), &p).is_err());
        assert!(check_sync_folder_in(&r.join("home").join("AppData").join("x"), &p).is_err());
        let drive = if cfg!(windows) { PathBuf::from("C:\\") } else { PathBuf::from("/") };
        assert!(check_sync_folder_in(&drive, &p).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn links_are_followed() {
        let base = std::env::temp_dir().join(format!("slate-guard-{}", std::process::id()));
        let home = base.join("home");
        std::fs::create_dir_all(home.join(".ssh")).unwrap();
        std::fs::create_dir_all(home.join("AppData").join("Startup")).unwrap();
        std::fs::create_dir_all(home.join("Space")).unwrap();
        std::os::unix::fs::symlink(home.join("AppData").join("Startup"), home.join("Space").join("innocent")).unwrap();
        std::os::unix::fs::symlink(home.join(".ssh"), home.join("Space").join("keys")).unwrap();
        let p = Places { home: Some(home.clone()), no_write: vec![home.join("AppData")], secret: vec![home.join(".ssh")], temp: None };
        assert!(check_write_in(&home.join("Space").join("innocent").join("a.md"), &p).is_err());
        assert!(check_read_in(&home.join("Space").join("keys").join("id"), &p).is_err());
        assert!(check_write_in(&home.join("Space").join("a.md"), &p).is_ok());
        std::fs::remove_dir_all(&base).unwrap();
    }
}
