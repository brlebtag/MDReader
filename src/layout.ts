import type { ReadingAnchor } from "./anchor";
import { loadSettings, saveSettings, type Theme, type Width } from "./settings";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const STEPS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];
const BASE_FONT = 16;
const MIN_COLUMN_EM = 20;
/** Em `em`, para que a quantidade de texto por linha não dependa do zoom. */
const COLUMN: Record<Exclude<Width, number>, string> = { comfort: "44em", wide: "76em", full: "100%" };

/** Dono do zoom, da largura e do tema: aplica na página e guarda a preferência. */
export class Layout {
  private settings = loadSettings();
  private systemDark = matchMedia("(prefers-color-scheme: dark)");

  constructor(
    private page: HTMLElement,
    private anchor: ReadingAnchor,
    private onChange: (layout: Layout) => void,
  ) {
    this.systemDark.addEventListener("change", () => this.apply());
    this.enableDragging();
    this.apply();
  }

  get zoom() {
    return this.settings.zoom;
  }
  get width() {
    return this.settings.width;
  }
  get theme() {
    return this.settings.theme;
  }

  setZoom(zoom: number) {
    this.settings.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    this.apply();
  }

  stepZoom(direction: 1 | -1) {
    const next =
      direction > 0
        ? STEPS.find((s) => s > this.zoom + 0.005)
        : STEPS.findLast((s) => s < this.zoom - 0.005);
    if (next) this.setZoom(next);
  }

  setWidth(width: Width) {
    this.settings.width = width;
    this.apply();
  }

  setTheme(theme: Theme) {
    this.settings.theme = theme;
    this.apply();
  }

  private apply() {
    const { zoom, width, theme } = this.settings;
    const dark = theme === "dark" || (theme === "system" && this.systemDark.matches);
    this.anchor.preserve(() => {
      this.page.style.setProperty("--zoom", String(zoom));
      this.page.style.setProperty("--column", typeof width === "number" ? `${width}em` : COLUMN[width]);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    });
    saveSettings(this.settings);
    this.onChange(this);
  }

  private enableDragging() {
    for (const handle of this.page.querySelectorAll<HTMLElement>(".handle")) {
      handle.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        handle.setPointerCapture(e.pointerId);
      });
      handle.addEventListener("pointermove", (e) => {
        if (!handle.hasPointerCapture(e.pointerId)) return;
        const parent = this.page.parentElement!;
        const center = parent.getBoundingClientRect().left + parent.clientWidth / 2;
        const px = Math.abs(e.clientX - center) * 2;
        // Encostar na borda da janela equivale a escolher "Total".
        if (px >= parent.clientWidth - 16) this.setWidth("full");
        else this.setWidth(Math.max(MIN_COLUMN_EM, px / (BASE_FONT * this.zoom)));
      });
    }
  }
}
