mod email;

#[tauri::command]
fn list_gmail_messages(limit: Option<u32>, label: Option<String>) -> Result<serde_json::Value, String> {
    email::list_gmail_messages(limit, label)
}

#[tauri::command]
fn delete_gmail_message(id: &str) -> Result<serde_json::Value, String> {
    email::delete_gmail_message(id)
}

#[tauri::command]
fn get_email_filters(file_name: Option<String>) -> Result<serde_json::Value, String> {
    email::get_email_filters(file_name)
}

#[tauri::command]
fn get_credentials_doc() -> Result<serde_json::Value, String> {
    email::get_credentials_doc()
}

#[tauri::command]
fn test_credentials() -> Result<serde_json::Value, String> {
    email::test_credentials()
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            list_gmail_messages,
            delete_gmail_message,
            get_email_filters,
            get_credentials_doc,
            test_credentials
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri-email application");
}
