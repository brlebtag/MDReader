// Sem janela de console no Windows em release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;

use std::{path::PathBuf, sync::Mutex};
use tauri::State;

/// Arquivo que o sistema pediu para abrir e a interface ainda não buscou.
struct PendingFile(Mutex<Option<PathBuf>>);

#[tauri::command]
fn take_pending_file(pending: State<PendingFile>) -> Option<PathBuf> {
    pending.0.lock().unwrap().take()
}

/// Caminho recebido por linha de comando ou pelo duplo clique em um arquivo associado.
fn file_from_args() -> Option<PathBuf> {
    let arg = std::env::args_os().skip(1).find(|a| !a.to_string_lossy().starts_with('-'))?;
    std::path::absolute(arg).ok()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(PendingFile(Mutex::new(file_from_args())))
        .invoke_handler(tauri::generate_handler![
            take_pending_file,
            files::read_document,
            files::first_existing,
            files::allow_image,
            files::open_local
        ])
        .build(tauri::generate_context!())
        .expect("falha ao iniciar o MDReader")
        .run(|_app, _event| {
            // O macOS entrega arquivos por evento, não por argumento.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                use tauri::{Emitter, Manager};
                if let Some(path) = urls.iter().find_map(|u| u.to_file_path().ok()) {
                    *_app.state::<PendingFile>().0.lock().unwrap() = Some(path);
                    let _ = _app.emit("file-pending", ());
                }
            }
        });
}
