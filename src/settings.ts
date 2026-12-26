export type Theme = "system" | "light" | "dark";
/** Um modo fixo ou uma largura livre, em `em`. */
export type Width = "comfort" | "wide" | "full" | number;

export interface Settings {
  zoom: number;
  width: Width;
  theme: Theme;
}

const KEY = "mdreader.settings";

export function loadSettings(): Settings {
  const settings: Settings = { zoom: 1, width: "comfort", theme: "system" };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (saved.zoom >= 0.5 && saved.zoom <= 4) settings.zoom = saved.zoom;
    if (["comfort", "wide", "full"].includes(saved.width) || saved.width >= 20) settings.width = saved.width;
    if (["system", "light", "dark"].includes(saved.theme)) settings.theme = saved.theme;
  } catch {
    // Preferências corrompidas: segue com os valores padrão.
  }
  return settings;
}

export function saveSettings(settings: Settings) {
  localStorage.setItem(KEY, JSON.stringify(settings));
}
