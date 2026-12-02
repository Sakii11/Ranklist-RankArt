use std::fs;

#[tauri::command]
fn save_file(filename: String, bytes: Vec<u8>) -> Result<Option<String>, String> {
    let path = rfd::FileDialog::new().set_file_name(&filename).save_file();
    match path {
        Some(target) => {
            fs::write(&target, bytes).map_err(|error| error.to_string())?;
            Ok(Some(target.display().to_string()))
        }
        None => Ok(None),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_file])
        .run(tauri::generate_context!())
        .expect("error while running RankArt");
}
