use crate::models::AppState;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use thiserror::Error;

const STATE_FILE: &str = "app-state.json";
const BACKUP_SUFFIX: &str = ".bak";

#[derive(Debug, Error)]
pub enum PersistenceError {
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),
}

pub type Result<T> = std::result::Result<T, PersistenceError>;

pub fn state_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(STATE_FILE)
}

pub fn load_or_default(app_data_dir: &Path) -> Result<AppState> {
    fs::create_dir_all(app_data_dir)?;
    let path = state_path(app_data_dir);

    if !path.exists() {
        let state = AppState::default_state();
        save_atomic(&path, &state)?;
        return Ok(state);
    }

    match fs::read_to_string(&path) {
        Ok(raw) => match serde_json::from_str::<AppState>(&raw) {
            Ok(mut state) => {
                let previous = state.schema_version;
                migrate(&mut state);
                if state.schema_version != previous {
                    save_atomic(&path, &state)?;
                }
                Ok(state)
            }
            Err(err) => {
                let backup = path.with_extension(format!(
                    "json.corrupt-{}",
                    chrono::Utc::now().timestamp()
                ));
                let _ = fs::copy(&path, &backup);
                eprintln!("failed to parse state ({err}); using defaults. backup={backup:?}");
                let state = AppState::default_state();
                save_atomic(&path, &state)?;
                Ok(state)
            }
        },
        Err(err) => Err(err.into()),
    }
}

pub fn save_atomic(path: &Path, state: &AppState) -> Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }

    let tmp = path.with_extension("json.tmp");
    let backup = path.with_extension(format!("json{BACKUP_SUFFIX}"));
    let payload = serde_json::to_vec_pretty(state)?;

    {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(&payload)?;
        file.sync_all()?;
    }

    if path.exists() {
        let _ = fs::copy(path, &backup);
    }

    fs::rename(&tmp, path)?;
    Ok(())
}

fn migrate(state: &mut AppState) {
    if state.schema_version < 3 {
        for list in &mut state.lists {
            // `notes` uses #[serde(default)]; ensure version catches up after load.
            let _ = &list.notes;
        }
        state.schema_version = 3;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{ListKind, TodoItem};
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("time")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("psn-{label}-{nanos}"));
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    fn sample_item(text: &str, order: i32) -> TodoItem {
        TodoItem {
            id: uuid::Uuid::new_v4().to_string(),
            text: text.to_string(),
            completed: false,
            order,
            created_at: "2026-01-01T00:00:00Z".into(),
            updated_at: "2026-01-01T00:00:00Z".into(),
        }
    }

    /// PERSIST-01
    #[test]
    fn persist_01_default_state_shape() {
        let state = AppState::default_state();
        assert_eq!(state.schema_version, 3);
        assert!(state.launch_at_login);
        assert_eq!(state.lists.len(), 1);
        let daily = &state.lists[0];
        assert_eq!(daily.kind, ListKind::Daily);
        assert_eq!(daily.name, "Daily");
        assert!(!daily.archived);
        assert!(daily.items.is_empty());
        assert!(daily.notes.is_empty());
        assert_eq!(state.active_list_id, daily.id);
    }

    /// PERSIST-02
    #[test]
    fn persist_02_save_load_roundtrip() {
        let dir = temp_dir("roundtrip");
        let mut state = AppState::default_state();
        let daily_id = state.active_list_id.clone();
        state.lists[0].items.push(sample_item("Ship MVP", 0));
        state.lists[0].items.push(sample_item("Write tests", 1));

        let path = state_path(&dir);
        save_atomic(&path, &state).expect("save");
        let loaded = load_or_default(&dir).expect("load");

        assert_eq!(loaded.active_list_id, daily_id);
        assert_eq!(loaded.lists[0].items.len(), 2);
        assert_eq!(loaded.lists[0].items[0].text, "Ship MVP");
        assert_eq!(loaded.lists[0].items[1].text, "Write tests");
        let _ = fs::remove_dir_all(dir);
    }

    /// PERSIST-03
    #[test]
    fn persist_03_atomic_write_leaves_bak_not_tmp() {
        let dir = temp_dir("atomic");
        let path = state_path(&dir);
        let first = AppState::default_state();
        save_atomic(&path, &first).expect("first save");

        let mut second = first.clone();
        second.lists[0].items.push(sample_item("Only in second", 0));
        save_atomic(&path, &second).expect("second save");

        let tmp = path.with_extension("json.tmp");
        let bak = path.with_extension("json.bak");
        assert!(!tmp.exists(), "tmp must be gone after success");
        assert!(bak.exists(), "bak must exist after overwrite");

        let bak_state: AppState =
            serde_json::from_str(&fs::read_to_string(&bak).unwrap()).unwrap();
        assert!(bak_state.lists[0].items.is_empty());

        let current = load_or_default(&dir).unwrap();
        assert_eq!(current.lists[0].items[0].text, "Only in second");
        let _ = fs::remove_dir_all(dir);
    }

    /// PERSIST-04
    #[test]
    fn persist_04_corrupt_file_backed_up_and_defaults_loaded() {
        let dir = temp_dir("corrupt");
        let path = state_path(&dir);
        fs::write(&path, "{not-json").expect("write corrupt");

        let loaded = load_or_default(&dir).expect("load defaults");
        assert_eq!(loaded.schema_version, 3);
        assert_eq!(loaded.lists[0].kind, ListKind::Daily);

        let mut found_backup = false;
        for entry in fs::read_dir(&dir).unwrap() {
            let name = entry.unwrap().file_name().to_string_lossy().into_owned();
            if name.contains("corrupt") {
                found_backup = true;
                break;
            }
        }
        assert!(found_backup, "corrupt backup must be retained");

        let again = load_or_default(&dir).expect("reload");
        assert_eq!(again.lists.len(), 1);
        let _ = fs::remove_dir_all(dir);
    }

    /// PERSIST-05
    #[test]
    fn persist_05_schema_v2_without_notes_migrates_to_v3() {
        let dir = temp_dir("migrate");
        let path = state_path(&dir);
        let daily_id = "daily-fixed-id";
        let v2 = serde_json::json!({
            "schemaVersion": 2,
            "window": { "width": 520, "height": 420 },
            "firstRunSortHintDismissed": false,
            "launchAtLogin": true,
            "activeListId": daily_id,
            "lists": [{
                "id": daily_id,
                "name": "Daily",
                "kind": "daily",
                "archived": false,
                "items": [{
                    "id": "item-1",
                    "text": "Keep me",
                    "completed": false,
                    "order": 0,
                    "createdAt": "2026-01-01T00:00:00Z",
                    "updatedAt": "2026-01-01T00:00:00Z"
                }],
                "scrollOffset": 0,
                "createdAt": "2026-01-01T00:00:00Z",
                "updatedAt": "2026-01-01T00:00:00Z"
            }]
        });
        fs::write(&path, serde_json::to_vec_pretty(&v2).unwrap()).unwrap();

        let loaded = load_or_default(&dir).expect("load migrate");
        assert_eq!(loaded.schema_version, 3);
        assert_eq!(loaded.lists[0].items.len(), 1);
        assert_eq!(loaded.lists[0].items[0].text, "Keep me");
        assert!(loaded.lists[0].notes.is_empty());

        let on_disk: AppState =
            serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(on_disk.schema_version, 3);
        assert!(on_disk.lists[0].notes.is_empty());
        let _ = fs::remove_dir_all(dir);
    }
}
