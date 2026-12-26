import { ReadingAnchor } from "./anchor";
import { Layout } from "./layout";
import { basename, classify, isMarkdown } from "./paths";
import { platform, type FileSource } from "./platform";
import type { Theme, Width } from "./settings";
import { Tabs } from "./tabs";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
// Buscados antes de qualquer documento entrar na página.
const ui = {
  back: $("back"),
  toolbar: $("toolbar"),
  viewport: $("viewport"),
  welcome: $("welcome"),
  page: $("page"),
  tabs: $("tabs"),
  zoomReset: $("zoom-reset"),
  theme: $("theme"),
  fullscreen: $("fullscreen"),
  toast: $("toast"),
  widths: [...document.querySelectorAll<HTMLElement>("#toolbar [data-width]")],
};

const THEMES: Record<Theme, { label: string; next: Theme }> = {
  system: { label: "Tema: sistema", next: "light" },
  light: { label: "Tema: claro", next: "dark" },
  dark: { label: "Tema: escuro", next: "system" },
};

const anchor = new ReadingAnchor(ui.viewport, ui.page);
const layout = new Layout(ui.page, anchor, ({ zoom, width, theme }) => {
  ui.zoomReset.textContent = `${Math.round(zoom * 100)}%`;
  ui.theme.textContent = THEMES[theme].label;
  for (const button of ui.widths) {
    button.setAttribute("aria-pressed", String(button.dataset.width === width));
  }
});

// ---- Mensagens ----

let toastTimer = 0;
function notify(message: unknown) {
  ui.toast.textContent = message instanceof Error ? message.message : String(message);
  ui.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (ui.toast.hidden = true), 5000);
}

// ---- Documentos ----

const tabs = new Tabs(ui.viewport, ui.page, ui.tabs, anchor, platform, ({ path, canGoBack }) => {
  ui.welcome.hidden = path !== null;
  ui.back.hidden = !canGoBack;
  void platform.setTitle(path ? `${basename(path)} - MDReader` : "MDReader");
});

async function openAll(sources: FileSource[]) {
  for (const source of sources) await tabs.open(source).catch(notify);
}

const pick = () => platform.pickFiles().then(openAll).catch(notify);
const reload = () => tabs.reload().catch(notify);
const goBack = () => tabs.back().catch(notify);

async function followLink(href: string, newTab: boolean) {
  if (!tabs.path) return;
  const target = classify(href, tabs.path);
  if (target.kind === "anchor") {
    tabs.goToAnchor(target.id);
  } else if (target.kind === "external") {
    await platform.openExternal(target.url);
  } else if (target.kind === "blocked") {
    notify("Este tipo de link não é permitido.");
  } else if (isMarkdown(target.path)) {
    const source = async () => platform.readFile(await platform.locate(target));
    await (newTab ? tabs.open(source, target.hash) : tabs.follow(source, target.hash));
  } else if (!(await platform.openLocal(await platform.locate(target)))) {
    notify("Por segurança, programas e scripts não são executados. O arquivo foi mostrado na pasta.");
  }
}

// Nenhum clique em link pode navegar a própria janela do app.
for (const type of ["click", "auxclick"] as const) {
  ui.page.addEventListener(type, (e) => {
    const link = (e.target as Element).closest<HTMLElement>("a, area");
    if (!link) return;
    e.preventDefault();
    const href = link.dataset.localHref ?? link.getAttribute("href");
    const newTab = e.button === 1 || e.ctrlKey || e.metaKey;
    if (href && e.button < 2) followLink(href, newTab).catch(notify);
  });
}

// ---- Tela cheia ----

const showFullscreen = (on: boolean) => {
  document.body.classList.toggle("fullscreen", on);
  document.body.classList.remove("peek");
};

async function setFullscreen(on: boolean) {
  try {
    await platform.setFullscreen(on);
    showFullscreen(on);
  } catch (error) {
    notify(error);
  }
}

const isFullscreen = () => document.body.classList.contains("fullscreen");
// O sistema também pode entrar ou sair da tela cheia por conta própria.
addEventListener("resize", async () => {
  const on = await platform.isFullscreen();
  if (on !== isFullscreen()) showFullscreen(on);
});
addEventListener("mousemove", (e) => {
  if (!isFullscreen()) return;
  if (e.clientY < 6) document.body.classList.add("peek");
  else if (e.clientY > ui.toolbar.offsetHeight + 20) document.body.classList.remove("peek");
});

// ---- Controles ----

$("open").onclick = pick;
$("welcome-open").onclick = pick;
ui.back.onclick = goBack;
$("zoom-in").onclick = () => layout.stepZoom(1);
$("zoom-out").onclick = () => layout.stepZoom(-1);
ui.zoomReset.onclick = () => layout.setZoom(1);
ui.theme.onclick = () => layout.setTheme(THEMES[layout.theme].next);
ui.fullscreen.onclick = () => setFullscreen(!isFullscreen());
for (const button of ui.widths) button.onclick = () => layout.setWidth(button.dataset.width as Width);

addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const pixels = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? e.deltaY : e.deltaY * 33;
    layout.setZoom(layout.zoom * Math.exp(-pixels / 1000));
  },
  { passive: false },
);

const shortcuts: Record<string, () => unknown> = {
  "+": () => layout.stepZoom(1),
  "=": () => layout.stepZoom(1),
  "-": () => layout.stepZoom(-1),
  _: () => layout.stepZoom(-1),
  "0": () => layout.setZoom(1),
  "1": () => layout.setWidth("comfort"),
  "2": () => layout.setWidth("wide"),
  "3": () => layout.setWidth("full"),
  o: pick,
  w: () => tabs.close(),
  pagedown: () => tabs.cycle(1),
  pageup: () => tabs.cycle(-1),
  r: reload,
};

addEventListener("keydown", (e) => {
  let action: (() => unknown) | undefined;
  if (e.ctrlKey && e.key === "Tab") action = () => tabs.cycle(e.shiftKey ? -1 : 1);
  else if ((e.ctrlKey || e.metaKey) && !e.altKey) action = shortcuts[e.key.toLowerCase()];
  else if (e.key === "F11") action = () => setFullscreen(!isFullscreen());
  else if (e.key === "F5") action = reload;
  else if (e.key === "Escape" && isFullscreen()) action = () => setFullscreen(false);
  else if (e.altKey && e.key === "ArrowLeft") action = goBack;
  if (!action) return;
  e.preventDefault();
  action();
});

platform.onFiles((files) => void openAll(files)).catch(notify);
