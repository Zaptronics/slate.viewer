mod applog;
mod attention;
mod documents;
mod export;
mod files;
mod guard;
mod mtsync;
mod notes;
mod rank;
mod updates;
mod vault;
mod watcher;
mod workspace;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

use tauri::window::Color;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_window_state::StateFlags;

static WINDOW_COUNTER: AtomicUsize = AtomicUsize::new(0);

fn to_json(path: Option<PathBuf>) -> String {
    serde_json::to_string(&path.map(|p| p.to_string_lossy().into_owned())).unwrap_or_else(|_| "null".into())
}

/// How a window came to be opened.
#[derive(Clone, Copy, PartialEq)]
pub(crate) enum Start {
    /// From inside the app (New Window, Open, Ctrl+click).
    App,
    /// A path from a command line (Explorer's Open / Open in Slate Viewer): a file opens for
    /// reading, a folder where it was left.
    Launched,
    /// Slate Viewer started with nothing named: the window picks up the last session.
    Resume,
}

/// Opens a new editor window, optionally loading `path` into it and showing `folder` in the sidebar.
pub(crate) fn open_document_window(app: &AppHandle, path: Option<PathBuf>, folder: Option<PathBuf>, start: Start) -> tauri::Result<()> {
    if let Some(path) = &path {
        documents::allow_document_folder(app, path);
    }
    let label = format!("doc-{}", WINDOW_COUNTER.fetch_add(1, Ordering::SeqCst));
    let init = format!(
        "window.__SLATE_VIEWER_INITIAL_FILE__ = {}; window.__SLATE_VIEWER_INITIAL_FOLDER__ = {}; window.__SLATE_VIEWER_LAUNCHED__ = {}; window.__SLATE_VIEWER_RESUME__ = {};",
        to_json(path),
        to_json(folder),
        start == Start::Launched,
        start == Start::Resume
    );
    WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title("Slate Viewer")
        .inner_size(1100.0, 800.0)
        .min_inner_size(480.0, 360.0)
        // The app draws its own title bar (menus, back/forward, window buttons) except on macOS.
        .decorations(cfg!(target_os = "macos"))
        // Let Slate receive HTML5 file drops (paste/drop attachments).
        .disable_drag_drop_handler()
        // Start hidden on a dark background; App.svelte shows the window once the saved theme
        // is applied, so it never flashes white on a dark desktop.
        .visible(false)
        .background_color(Color(0x17, 0x18, 0x1c, 0xff))
        .initialization_script(init)
        .build()?;
    Ok(())
}

/// Files or folders named on a command line (first launch or a second instance), resolved against `cwd`.
fn paths_from_args(args: &[String], cwd: &Path) -> Vec<PathBuf> {
    args.iter()
        .skip(1)
        .filter(|arg| !arg.starts_with('-'))
        // Explorer passes a drive root as "C:\" and Windows' quoting turns that into C:" .
        .map(|arg| arg.trim_end_matches('"'))
        .filter(|arg| !arg.is_empty())
        .map(|arg| {
            let arg = if arg.len() == 2 && arg.ends_with(':') { format!("{arg}\\") } else { arg.to_string() };
            let path = PathBuf::from(arg);
            if path.is_absolute() { path } else { cwd.join(path) }
        })
        .collect()
}

/// A folder argument opens folder mode; a file argument opens that file.
fn open_from_arg(app: &AppHandle, path: PathBuf) -> tauri::Result<()> {
    if path.is_dir() {
        open_document_window(app, None, Some(path), Start::Launched)
    } else {
        open_document_window(app, Some(path), None, Start::Launched)
    }
}

/// `async` because creating a window from a command that runs on the main thread can deadlock
/// on Windows (WebView2), leaving the app stuck.
#[tauri::command(async)]
fn open_window(app: AppHandle, path: Option<String>, folder: Option<String>) -> Result<(), String> {
    open_document_window(&app, path.map(PathBuf::from), folder.map(PathBuf::from), Start::App).map_err(|e| e.to_string())
}

/// Shows a window and brings it to the front. Windows don't let a program that isn't in the
/// foreground take focus, so a window opened from Explorer while Slate Viewer was running used to
/// appear behind the others; tao's set_focus works around that.
fn bring_to_front<R: tauri::Runtime>(window: &tauri::WebviewWindow<R>) {
    let _ = window.show();
    if window.is_minimized().unwrap_or(false) {
        let _ = window.unminimize();
    }
    let _ = window.set_focus();
}

/// Called by the page once its theme is applied (windows start hidden, see open_document_window).
#[tauri::command(async)]
fn show_window(window: tauri::WebviewWindow) {
    bring_to_front(&window);
}

/// Opens Windows Settings at Slate Viewer's Default Apps page (the installer registers it there).
/// Windows 10/11 only let the user choose a default app, so this is as far as an app can go.
#[tauri::command(async)]
fn open_default_apps_settings(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let registered: String = app.config().product_name.as_deref().unwrap_or("Slate Viewer")
        .chars().filter(|c| c.is_ascii_alphanumeric()).collect();
    app.opener()
        .open_url(format!("ms-settings:defaultapps?registeredAppUser={registered}"), None::<&str>)
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    run_with_context(tauri::generate_context!(), Some(updates::DEFAULT_VIEWER_MANIFEST));
}

/// Compose a native edition with its own assets, identity, and update channel.
/// None disables Viewer installer offers; mtsync keeps its independent channel.
pub fn run_with_context(context: tauri::Context<tauri::Wry>, viewer_update_manifest: Option<&'static str>) {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            let paths = paths_from_args(&args, Path::new(&cwd));
            if paths.is_empty() {
                // Show it too: a window whose page never finished loading is still hidden (windows
                // start hidden until the theme is applied), and otherwise nothing would appear at all.
                if let Some(window) = app.webview_windows().values().next() {
                    bring_to_front(window);
                    return;
                }
            }
            // This runs inside the message the second instance sent (Explorer's double-click), on
            // the main thread. Creating a WebView2 window from there can hang the whole app, so
            // the windows are opened from a worker thread once the message has been answered.
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                if paths.is_empty() {
                    let _ = open_document_window(&app, None, None, Start::Resume);
                }
                for path in paths {
                    if let Err(error) = open_from_arg(&app, path.clone()) {
                        applog::write("window", &format!("Could not open {}: {error}", path.display()));
                    }
                }
            });
        }))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                // Decorations are decided by the app (see open_document_window), not remembered.
                // Visibility neither: windows start hidden until the theme is applied.
                .with_state_flags(StateFlags::all() & !StateFlags::DECORATIONS & !StateFlags::VISIBLE)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            open_window,
            show_window,
            open_default_apps_settings,
            documents::read_document,
            documents::write_document,
            documents::save_attachment,
            documents::upload_file,
            documents::delete_conflict_copy,
            export::export_note,
            export::export_tools_missing,
            export::install_export_tools,
            watcher::watch_document,
            watcher::watch_folder,
            workspace::list_folder,
            workspace::file_times,
            workspace::search_folder,
            workspace::rank_folder,
            workspace::find_in_folder,
            workspace::links_of_file,
            workspace::tags_in_folder,
            workspace::graph_of_folder,
            workspace::vault_report,
            workspace::create_note,
            workspace::folder_descriptions,
            files::trash_path,
            files::rename_path,
            files::create_folder,
            files::duplicate_file,
            mtsync::mtsync_info,
            mtsync::mtsync_spaces,
            mtsync::mtsync_list,
            mtsync::mtsync_add,
            mtsync::mtsync_start,
            mtsync::mtsync_log,
            mtsync::mtsync_sync,
            mtsync::mtsync_history,
            mtsync::mtsync_show,
            mtsync::mtsync_virtual,
            mtsync::mtsync_text,
            mtsync::mtsync_policies,
            mtsync::mtsync_ack,
            mtsync::mtsync_readers,
            mtsync::mtsync_query,
            mtsync::mtsync_properties,
            mtsync::mtsync_activity,
            mtsync::mtsync_notices,
            mtsync::mtsync_notice,
            mtsync::mtsync_submit,
            mtsync::mtsync_whoami,
            mtsync::mtsync_submissions,
            mtsync::mtsync_review,
            attention::set_attention_badge,
            mtsync::mtsync_login,
            mtsync::mtsync_cancel_login,
            updates::mtsync_setup,
            updates::check_for_updates,
            updates::install_update,
            updates::skip_update,
            updates::change_notes,
            updates::change_note,
            applog::log_fault,
            applog::open_log_folder,
            applog::toggle_devtools,
        ])
        .manage(watcher::DocumentWatchers::default())
        .manage(mtsync::Mtsync::default())
        .manage(updates::Updates::with_viewer_manifest(viewer_update_manifest))
        .on_window_event(|window, event| {
            if let WindowEvent::Destroyed = event {
                watcher::forget_window(window.app_handle(), window.label());
            }
        })
        .setup(|app| {
            applog::init(app.handle());
            // Images are shown from any folder the person opens (asset protocol); never from
            // the folders that hold sign-ins and keys, even inside one of those (F-01a).
            for dir in guard::Places::here().secret {
                let _ = app.asset_protocol_scope().forbid_directory(&dir, true);
            }
            updates::start(app.handle());
            let cwd = std::env::current_dir().unwrap_or_default();
            let args: Vec<String> = std::env::args().collect();
            let paths = paths_from_args(&args, &cwd);
            if paths.is_empty() {
                open_document_window(app.handle(), None, None, Start::Resume)?;
            }
            for path in paths {
                open_from_arg(app.handle(), path)?;
            }
            Ok(())
        })
        .run(context)
        .expect("error while running Slate Viewer");
}

#[cfg(test)]
mod csp_tests {
    /// 0.99.2: Tauri adds a nonce to style-src for index.html's own <style>, and a nonce makes the
    /// browser ignore 'unsafe-inline', so CodeMirror's style elements were refused: Edit lost its
    /// headings and fonts and both editors showed the browser's black focus box. style-src is
    /// left as written ('self' 'unsafe-inline'); script-src keeps Tauri's nonces and hashes.
    #[test]
    fn style_src_is_left_alone() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let security = &conf["app"]["security"];
        let untouched = security["dangerousDisableAssetCspModification"].as_array().expect("a list of directives");
        assert!(untouched.iter().any(|d| d == "style-src"), "{untouched:?}");
        assert!(!untouched.iter().any(|d| d == "script-src"), "scripts keep their nonces");
        assert!(security["csp"]["style-src"].as_str().unwrap().contains("'unsafe-inline'"));
    }
}
