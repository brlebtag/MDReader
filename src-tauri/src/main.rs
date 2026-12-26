// Sem janela de console no Windows em release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;

use std::{
    ffi::OsString,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Emitter, Manager, State};

/// Arquivos que o sistema pediu para abrir e a interface ainda não buscou.
struct PendingFiles(Mutex<Vec<PathBuf>>);

#[tauri::command]
fn take_pending_files(pending: State<PendingFiles>) -> Vec<PathBuf> {
    std::mem::take(&mut *pending.0.lock().unwrap())
}

/// Guarda os arquivos, avisa a interface e traz a janela para a frente.
fn open_in_window(app: &AppHandle, files: Vec<PathBuf>) {
    app.state::<PendingFiles>().0.lock().unwrap().extend(files);
    let _ = app.emit("files-pending", ());
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Caminhos recebidos por linha de comando ou pelo duplo clique em um arquivo associado.
fn files_from_args(args: impl Iterator<Item = OsString>, cwd: &Path) -> Vec<PathBuf> {
    args.skip(1).filter(|a| !a.to_string_lossy().starts_with('-')).map(|a| cwd.join(a)).collect()
}

fn main() {
    let cwd = std::env::current_dir().unwrap_or_default();
    let files = files_from_args(std::env::args_os(), &cwd);

    tauri::Builder::default()
        // Precisa ser o primeiro: um segundo duplo clique vira aba na janela já aberta.
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            let args = args.into_iter().map(OsString::from);
            open_in_window(app, files_from_args(args, Path::new(&cwd)));
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(PendingFiles(Mutex::new(files)))
        .invoke_handler(tauri::generate_handler![
            take_pending_files,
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
                open_in_window(_app, urls.iter().filter_map(|u| u.to_file_path().ok()).collect());
            }
        });
}
