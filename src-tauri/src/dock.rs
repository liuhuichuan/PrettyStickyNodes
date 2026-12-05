use serde::Serialize;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

const STRIP_WIDTH_LOGICAL: f64 = 72.0;
const DEFAULT_HEIGHT_LOGICAL: f64 = 420.0;
const EDGE_THRESHOLD_LOGICAL: f64 = 64.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum DockSide {
    Left,
    Right,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DockEval {
    pub side: Option<DockSide>,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

fn main_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window("main")
        .ok_or_else(|| "main window missing".to_string())
}

fn detect_side(
    win_x: i32,
    win_width: u32,
    mon_x: i32,
    mon_width: u32,
    scale: f64,
) -> Option<DockSide> {
    let threshold = (EDGE_THRESHOLD_LOGICAL * scale).round() as i32;
    let dist_left = win_x - mon_x;
    let dist_right = mon_x + mon_width as i32 - (win_x + win_width as i32);
    let near_left = dist_left <= threshold;
    let near_right = dist_right <= threshold;
    if !near_left && !near_right {
        return None;
    }
    if near_left && near_right {
        return if dist_left <= dist_right {
            Some(DockSide::Left)
        } else {
            Some(DockSide::Right)
        };
    }
    if near_left {
        Some(DockSide::Left)
    } else {
        Some(DockSide::Right)
    }
}

fn collapsed_physical(
    side: DockSide,
    mon_x: i32,
    mon_y: i32,
    mon_w: u32,
    mon_h: u32,
    scale: f64,
    preferred_height_logical: f64,
) -> (i32, i32, u32, u32) {
    let strip_w = (STRIP_WIDTH_LOGICAL * scale).round().max(1.0) as u32;
    let max_h = (mon_h as i32 - (24.0 * scale).round() as i32).max(160) as u32;
    let height = ((preferred_height_logical * scale).round() as u32)
        .clamp(200, max_h.max(200));
    let y = mon_y + ((mon_h.saturating_sub(height)) / 2) as i32;
    let x = match side {
        DockSide::Left => mon_x,
        // Nudge 1px past edge to avoid visible hairline gaps on some DPI setups.
        DockSide::Right => mon_x + mon_w as i32 - strip_w as i32 + 1,
    };
    (x, y, strip_w, height)
}

/// Read outer bounds and decide whether the window should dock.
#[tauri::command]
pub fn evaluate_dock_edge(app: AppHandle) -> Result<DockEval, String> {
    let window = main_window(&app)?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let pos = window.outer_position().map_err(|e| e.to_string())?;
    let size = window.outer_size().map_err(|e| e.to_string())?;
    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "no monitor".to_string())?;
    let mon_pos = monitor.position();
    let mon_size = monitor.size();

    let side = detect_side(
        pos.x,
        size.width,
        mon_pos.x,
        mon_size.width,
        scale,
    );

    Ok(DockEval {
        side,
        x: pos.x,
        y: pos.y,
        width: size.width,
        height: size.height,
    })
}

#[tauri::command]
pub fn apply_dock_strip(
    app: AppHandle,
    side: String,
    preferred_height: Option<f64>,
) -> Result<DockEval, String> {
    let window = main_window(&app)?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "no monitor".to_string())?;
    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let dock_side = match side.as_str() {
        "left" => DockSide::Left,
        "right" => DockSide::Right,
        _ => return Err(format!("invalid dock side: {side}")),
    };
    let (x, y, w, h) = collapsed_physical(
        dock_side,
        mon_pos.x,
        mon_pos.y,
        mon_size.width,
        mon_size.height,
        scale,
        preferred_height.unwrap_or(DEFAULT_HEIGHT_LOGICAL),
    );
    window
        .set_size(PhysicalSize::new(w, h))
        .map_err(|e| e.to_string())?;
    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|e| e.to_string())?;
    let _ = window.set_always_on_top(true);

    Ok(DockEval {
        side: Some(dock_side),
        x,
        y,
        width: w,
        height: h,
    })
}

#[tauri::command]
pub fn apply_undock_near_side(
    app: AppHandle,
    side: String,
    width_logical: f64,
    height_logical: f64,
) -> Result<DockEval, String> {
    let window = main_window(&app)?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "no monitor".to_string())?;
    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let dock_side = match side.as_str() {
        "left" => DockSide::Left,
        "right" => DockSide::Right,
        _ => return Err(format!("invalid dock side: {side}")),
    };

    let width = ((width_logical.max(320.0)) * scale)
        .round()
        .clamp(320.0, (mon_size.width as f64) - 16.0) as u32;
    let height = ((height_logical.max(240.0)) * scale)
        .round()
        .clamp(240.0, (mon_size.height as f64) - 16.0) as u32;
    let y = mon_pos.y + ((mon_size.height.saturating_sub(height)) / 2) as i32;
    let x = match dock_side {
        DockSide::Left => mon_pos.x + (8.0 * scale).round() as i32,
        DockSide::Right => {
            mon_pos.x + mon_size.width as i32 - width as i32 - (8.0 * scale).round() as i32
        }
    };

    window
        .set_size(PhysicalSize::new(width, height))
        .map_err(|e| e.to_string())?;
    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|e| e.to_string())?;
    let _ = window.set_always_on_top(true);

    Ok(DockEval {
        side: None,
        x,
        y,
        width,
        height,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_left_and_right_edges() {
        assert_eq!(detect_side(0, 520, 0, 1920, 1.0), Some(DockSide::Left));
        assert_eq!(
            detect_side(1920 - 520 - 10, 520, 0, 1920, 1.0),
            Some(DockSide::Right)
        );
        assert_eq!(detect_side(700, 520, 0, 1920, 1.0), None);
    }

    #[test]
    fn ignores_top_bottom_only() {
        assert_eq!(detect_side(700, 520, 0, 1920, 1.0), None);
    }
}
