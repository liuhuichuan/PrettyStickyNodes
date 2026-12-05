use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TodoItem {
    pub id: String,
    pub text: String,
    pub completed: bool,
    pub order: i32,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub title: String,
    pub body_markdown: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum DockSide {
    Left,
    Right,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowState {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub x: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub y: Option<i32>,
    pub width: u32,
    pub height: u32,
    #[serde(default)]
    pub docked: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dock_side: Option<DockSide>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ListKind {
    Daily,
    Project,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TodoList {
    pub id: String,
    pub name: String,
    pub kind: ListKind,
    pub archived: bool,
    pub items: Vec<TodoItem>,
    #[serde(default)]
    pub notes: Vec<Note>,
    pub scroll_offset: i32,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppState {
    pub schema_version: u32,
    pub window: WindowState,
    pub first_run_sort_hint_dismissed: bool,
    pub launch_at_login: bool,
    pub active_list_id: String,
    pub lists: Vec<TodoList>,
}

impl AppState {
    pub fn default_state() -> Self {
        let now = chrono::Utc::now().to_rfc3339();
        let daily_id = uuid::Uuid::new_v4().to_string();

        Self {
            schema_version: 3,
            window: WindowState {
                x: None,
                y: None,
                width: 520,
                height: 420,
                docked: false,
                dock_side: None,
            },
            first_run_sort_hint_dismissed: false,
            launch_at_login: true,
            active_list_id: daily_id.clone(),
            lists: vec![TodoList {
                id: daily_id,
                name: "Daily".to_string(),
                kind: ListKind::Daily,
                archived: false,
                items: Vec::new(),
                notes: Vec::new(),
                scroll_offset: 0,
                created_at: now.clone(),
                updated_at: now,
            }],
        }
    }
}
