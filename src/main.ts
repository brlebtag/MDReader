import { ReadingAnchor } from "./anchor";
import { Layout } from "./layout";
import { basename, classify, isMarkdown } from "./paths";
import { platform, type MarkdownFile } from "./platform";
import type { Theme, Width } from "./settings";
import { Viewer } from "./viewer";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
// Buscados antes de qualquer documento entrar na página.
const ui = {
  back: $("back"),
  toolbar: $("toolbar"),
  viewport: $("viewport"),
  welcome: $("welcome"),
  page: $("page"),
  doc: $("doc"),
  filename: $("filename"),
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

const anchor = new ReadingAnchor(ui.viewport, ui.doc);
const viewer = new Viewer(ui.viewport, ui.doc, anchor, platform);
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

const history: { path: string; scrollTop: number }[] = [];
let request = 0;

/** Abre um arquivo; se outro pedido chegar durante a leitura, vale o mais recente. */
async function open(reading: Promise<MarkdownFile | null>, scrollTop = 0): Promise<boolean> {
  const id = ++request;
  try {
    const file = await reading;
    if (!file || id !== request) return false;
    ui.welcome.hidden = true;
    ui.page.hidden = false;
    viewer.show(file, scrollTop);
    ui.filename.textContent = basename(file.path);
    ui.filename.title = file.path;
    ui.viewport.focus();
    void platform.setTitle(`${basename(file.path)} - MDReader`);
    return true;
  } catch (error) {
    notify(error);
    return false;
  }
}

/** Abrir um arquivo novo recomeça o histórico de links. */
async function openFresh(reading: Promise<MarkdownFile | null>) {
  if (await open(reading)) {
    history.length = 0;
    ui.back.hidden = true;
  }
}

const pick = () => openFresh(platform.pickFile());

async function reload() {
  if (viewer.path) await open(platform.readFile(viewer.path), ui.viewport.scrollTop);
}

async function goBack() {
  const previous = history.at(-1);
  if (!previous || !(await open(platform.readFile(previous.path), previous.scrollTop))) return;
  history.pop();
  ui.back.hidden = history.length === 0;
}

async function followLink(href: string) {
  if (!viewer.path) return;
  const target = classify(href, viewer.path);
  if (target.kind === "anchor") {
    if (!target.id) ui.viewport.scrollTop = 0;
    else viewer.scrollToId(target.id);
  } else if (target.kind === "external") {
    await platform.openExternal(target.url).catch(notify);
  } else if (target.kind === "local" && isMarkdown(target.path)) {
    const from = { path: viewer.path, scrollTop: ui.viewport.scrollTop };
    if (await open(platform.locate(target).then((path) => platform.readFile(path)))) {
      history.push(from);
      ui.back.hidden = false;
      if (target.hash) viewer.scrollToId(target.hash);
    }
  } else if (target.kind === "local") {
    try {
      const opened = await platform.openLocal(await platform.locate(target));
      if (!opened) notify("Por segurança, programas e scripts não são executados. O arquivo foi mostrado na pasta.");
    } catch (error) {
      notify(error);
    }
  } else {
    notify("Este tipo de link não é permitido.");
  }
}

// Nenhum clique em link pode navegar a própria janela do app.
for (const type of ["click", "auxclick"] as const) {
  ui.doc.addEventListener(type, (e) => {
    const link = (e.target as Element).closest<HTMLElement>("a, area");
    if (!link) return;
    e.preventDefault();
    const href = link.dataset.localHref ?? link.getAttribute("href");
    if (href && e.button < 2) void followLink(href);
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
  r: reload,
};

addEventListener("keydown", (e) => {
  let action: (() => unknown) | undefined;
  if ((e.ctrlKey || e.metaKey) && !e.altKey) action = shortcuts[e.key.toLowerCase()];
  else if (e.key === "F11") action = () => setFullscreen(!isFullscreen());
  else if (e.key === "F5") action = reload;
  else if (e.key === "Escape" && isFullscreen()) action = () => setFullscreen(false);
  else if (e.altKey && e.key === "ArrowLeft") action = goBack;
  if (!action) return;
  e.preventDefault();
  action();
});

platform.onFile((file) => void openFresh(file)).catch(notify);
