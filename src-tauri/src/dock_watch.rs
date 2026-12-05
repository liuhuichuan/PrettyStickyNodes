use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

/// Gates Rust move-settle events so programmatic set_position/size do not re-trigger dock.
pub struct DockMoveGate {
    pub ignore: AtomicBool,
    pub generation: AtomicU64,
}

impl Default for DockMoveGate {
    fn default() -> Self {
        Self {
            ignore: AtomicBool::new(false),
            generation: AtomicU64::new(0),
        }
    }
}

pub const WINDOW_MOVED_SETTLED_EVENT: &str = "psn-window-moved-settled";

#[tauri::command]
pub fn set_dock_move_ignore(
    gate: State<'_, DockMoveGate>,
    ignore: bool,
) -> Result<(), String> {
    gate.ignore.store(ignore, Ordering::SeqCst);
    if ignore {
        // Invalidate any in-flight debounce.
        gate.generation.fetch_add(1, Ordering::SeqCst);
    }
    Ok(())
}

/// Called from WindowEvent::Moved — debounce then emit to the webview.
pub fn on_window_moved(app: &AppHandle) {
    let Some(gate) = app.try_state::<DockMoveGate>() else {
        return;
    };
    if gate.ignore.load(Ordering::SeqCst) {
        return;
    }

    let gen = gate.generation.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(220));
        let Some(gate) = app.try_state::<DockMoveGate>() else {
            return;
        };
        if gate.ignore.load(Ordering::SeqCst) {
            return;
        }
        if gate.generation.load(Ordering::SeqCst) != gen {
            return;
        }
        let _ = app.emit(WINDOW_MOVED_SETTLED_EVENT, ());
    });
}
