//! Sticky-note always-on-top policy helpers and acceptance checks.

/// PIN-01 / PIN-02: visible sticky windows must request OS always-on-top.
#[allow(dead_code)]
pub const ALWAYS_ON_TOP_REQUIRED: bool = true;

#[cfg(test)]
mod tests {
    use super::ALWAYS_ON_TOP_REQUIRED;

    #[test]
    fn pin_01_tauri_conf_enables_always_on_top() {
        let conf = include_str!("../tauri.conf.json");
        let value: serde_json::Value =
            serde_json::from_str(conf).expect("tauri.conf.json must parse");
        let always_on_top = value["app"]["windows"][0]["alwaysOnTop"]
            .as_bool()
            .expect("main window alwaysOnTop must be a boolean");
        assert!(
            always_on_top && ALWAYS_ON_TOP_REQUIRED,
            "main window must launch with alwaysOnTop=true"
        );
    }

    #[test]
    fn pin_02_show_path_reasserts_always_on_top() {
        // Guard against regressions that show the window without re-applying pin.
        let source = include_str!("commands.rs");
        assert!(
            source.contains("ensure_always_on_top"),
            "show_main_window must call ensure_always_on_top"
        );
        assert!(
            source.contains("set_always_on_top(true)"),
            "ensure_always_on_top must set always-on-top true"
        );
    }
}
