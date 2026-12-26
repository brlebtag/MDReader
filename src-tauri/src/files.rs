use encoding_rs::{Encoding, UTF_8, WINDOWS_1252};
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const IMAGES: [&str; 10] = ["png", "jpg", "jpeg", "gif", "webp", "avif", "svg", "bmp", "ico", "apng"];

/// Tipos que executam código ao serem abertos.
#[rustfmt::skip]
const EXECUTABLES: &[&str] = &[
    // Windows
    "exe", "com", "scr", "pif", "cpl", "msi", "msp", "mst", "msix", "msixbundle", "appx", "appxbundle",
    "appinstaller", "application", "appref-ms", "gadget", "bat", "cmd", "ps1", "ps1xml", "psm1", "psd1",
    "psc1", "vb", "vbs", "vbe", "js", "jse", "ws", "wsf", "wsc", "wsh", "sct", "hta", "chm", "hlp", "msc",
    "reg", "inf", "lnk", "url", "scf", "library-ms", "search-ms", "settingcontent-ms", "diagcab", "xll",
    "dll", "ocx", "sys", "drv", "rdp", "iso", "img", "vhd", "vhdx",
    // macOS e Linux
    "app", "command", "tool", "terminal", "workflow", "action", "scpt", "scptd", "applescript", "pkg",
    "mpkg", "dmg", "webloc", "inetloc", "fileloc", "desktop", "appimage", "run", "bin", "deb", "rpm",
    "flatpakref", "snap",
    // Interpretadores
    "sh", "bash", "zsh", "csh", "ksh", "fish", "py", "pyw", "pyc", "pyz", "pyzw", "rb", "rbw", "pl",
    "php", "lua", "tcl", "ahk", "au3", "jar", "jnlp", "mjs", "cjs",
];

#[derive(Serialize)]
pub struct Document {
    path: PathBuf,
    text: String,
}

#[tauri::command]
pub async fn read_document(path: PathBuf) -> Result<Document, String> {
    let bytes = std::fs::read(&path)
        .map_err(|e| format!("Não foi possível abrir {}: {e}", path.display()))?;
    Ok(Document { text: decode(&bytes), path })
}

#[tauri::command]
pub async fn first_existing(paths: Vec<PathBuf>) -> Option<PathBuf> {
    paths.into_iter().find(|p| p.exists())
}

/// Libera uma única imagem para a interface. Nada mais do disco fica acessível.
#[tauri::command]
pub async fn allow_image(app: AppHandle, path: PathBuf) -> bool {
    is_image(&path) && path.is_file() && app.asset_protocol_scope().allow_file(&path).is_ok()
}

/// Abre um arquivo no programa padrão. Um documento baixado não pode rodar um programa com um
/// clique: executáveis são apenas mostrados na pasta, e o retorno é `false`.
#[tauri::command]
pub async fn open_local(path: PathBuf) -> Result<bool, String> {
    let error = |e: &dyn std::fmt::Display| format!("Não foi possível abrir {}: {e}", path.display());
    // O caminho real desfaz atalhos simbólicos e disfarces como "x.exe." ou "x.exe ".
    let real = dunce::canonicalize(&path).map_err(|e| error(&e))?;
    if is_executable(&real) {
        tauri_plugin_opener::reveal_item_in_dir(&real).map_err(|e| error(&e))?;
        return Ok(false);
    }
    tauri_plugin_opener::open_path(&real, None::<&str>).map_err(|e| error(&e))?;
    Ok(true)
}

fn is_executable(path: &Path) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if path.metadata().is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0) {
            return true;
        }
    }
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| EXECUTABLES.contains(&e.to_ascii_lowercase().as_str()))
}

fn is_image(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| IMAGES.contains(&e.to_ascii_lowercase().as_str()))
}

/// Respeita o BOM; sem ele tenta UTF-8 e, por fim, a codificação antiga do Windows.
fn decode(bytes: &[u8]) -> String {
    let encoding = match Encoding::for_bom(bytes) {
        Some((encoding, _)) => encoding,
        None if std::str::from_utf8(bytes).is_ok() => UTF_8,
        None => WINDOWS_1252,
    };
    encoding.decode(bytes).0.into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_common_encodings() {
        assert_eq!(decode("ação".as_bytes()), "ação");
        assert_eq!(decode(b"\xEF\xBB\xBF# oi"), "# oi");
        assert_eq!(decode(b"\xFF\xFEo\0i\0"), "oi");
        assert_eq!(decode(b"a\xE7\xE3o"), "ação");
    }

    #[test]
    fn executables_are_recognized() {
        for name in ["a.exe", "b.BAT", "c.pdf.lnk", "d.ps1"] {
            assert!(is_executable(Path::new(name)), "{name}");
        }
        for name in ["a.pdf", "b.xlsx", "c.exe.txt", "pasta"] {
            assert!(!is_executable(Path::new(name)), "{name}");
        }
    }

    #[test]
    fn only_images_are_allowed() {
        assert!(is_image(Path::new("a/B.PNG")));
        assert!(!is_image(Path::new("a/segredo.txt")));
        assert!(!is_image(Path::new("png")));
    }
}
