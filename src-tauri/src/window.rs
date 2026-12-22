//! The one window. It shows this program's own files and can go nowhere else.

use tauri::webview::PageLoadEvent;
use tauri::{App, AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

const NAME: &str = "main";

/// Windows' browser engine can make requests of its own (safe-browsing lists, component updates).
/// They are turned off, and every address is made unreachable: this program's own files don't
/// come from the network.
#[cfg(windows)]
const ENGINE: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
    --disable-background-networking --disable-component-update --disable-sync --disable-domain-reliability \
    --no-pings --host-resolver-rules=\"MAP * ~NOTFOUND\"";

pub fn open(app: &App) -> tauri::Result<()> {
    let window = WebviewWindowBuilder::new(app, NAME, WebviewUrl::App("index.html".into()))
        .title(&app.package_info().name)
        .inner_size(1000.0, 700.0)
        .min_inner_size(560.0, 440.0)
        .center()
        .visible(false)
        .incognito(true)
        .on_navigation(is_own_page)
        .on_page_load(|window, page| {
            if page.event() == PageLoadEvent::Finished {
                let _ = window.show();
            }
        });
    #[cfg(target_os = "macos")]
    let window = window.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true);
    #[cfg(not(target_os = "macos"))]
    let window = window.decorations(false);
    #[cfg(windows)]
    let window = window.additional_browser_args(ENGINE);
    window.build().map(|_| ())
}

/// Opening the program again brings its window forward.
pub fn bring_forward(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(NAME) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn is_own_page(url: &Url) -> bool {
    match url.scheme() {
        "tauri" => url.host_str() == Some("localhost"),
        "http" | "https" => url.host_str() == Some("tauri.localhost"),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_window_goes_nowhere_else() {
        for own in ["tauri://localhost/index.html", "http://tauri.localhost/", "https://tauri.localhost/index.html"] {
            assert!(is_own_page(&own.parse().unwrap()), "{own}");
        }
        for other in ["https://example.com", "http://localhost", "file:///c:/x", "https://tauri.localhost.example.com", "data:text/html,x"] {
            assert!(!is_own_page(&other.parse().unwrap()), "{other}");
        }
    }

    #[test]
    fn the_page_may_load_nothing_from_outside() {
        let config: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let policy = config["app"]["security"]["csp"].as_str().unwrap();
        assert!(policy.starts_with("default-src 'none'") && !policy.contains("unsafe"));
        for part in policy.split([';', ' ']).filter(|p| p.contains("http") || p.contains('*')) {
            assert_eq!(part, "http://ipc.localhost");
        }
    }
}
