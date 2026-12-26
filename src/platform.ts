import { convertFileSrc, invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { LocalTarget } from "./paths";

export interface MarkdownFile {
  path: string;
  text: string;
}

/** Tudo que depende do sistema. A versão web existe para desenvolver a interface sem o Rust. */
export interface Platform {
  pickFile(): Promise<MarkdownFile | null>;
  readFile(path: string): Promise<MarkdownFile>;
  /** Avisa sobre arquivos soltos na janela ou abertos pelo sistema. */
  onFile(open: (file: Promise<MarkdownFile>) => void): Promise<void>;
  /** Escolhe o primeiro caminho que existe entre o principal e as alternativas. */
  locate(target: LocalTarget): Promise<string>;
  imageUrl(path: string): Promise<string | null>;
  openExternal(url: string): Promise<void>;
  /** Abre no programa padrão. Devolve false se era um executável, que só é mostrado na pasta. */
  openLocal(path: string): Promise<boolean>;
  setTitle(title: string): Promise<void>;
  isFullscreen(): Promise<boolean>;
  setFullscreen(on: boolean): Promise<void>;
}

const desktop: Platform = {
  async pickFile() {
    const path = await open({
      filters: [
        { name: "Markdown", extensions: ["md", "markdown", "mdown", "mkd", "txt"] },
        { name: "Todos os arquivos", extensions: ["*"] },
      ],
    });
    return path ? this.readFile(path) : null;
  },
  readFile: (path) => invoke<MarkdownFile>("read_document", { path }),
  async onFile(openFile) {
    const takePending = async () => {
      const path = await invoke<string | null>("take_pending_file");
      if (path) openFile(this.readFile(path));
    };
    await listen("file-pending", takePending);
    await getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "drop" && payload.paths[0]) openFile(this.readFile(payload.paths[0]));
    });
    await takePending();
  },
  async locate({ path, fallbacks }) {
    if (!fallbacks?.length) return path;
    return (await invoke<string | null>("first_existing", { paths: [path, ...fallbacks] })) ?? path;
  },
  async imageUrl(path) {
    return (await invoke<boolean>("allow_image", { path })) ? convertFileSrc(path) : null;
  },
  openExternal: (url) => openUrl(url),
  openLocal: (path) => invoke<boolean>("open_local", { path }),
  setTitle: (title) => getCurrentWindow().setTitle(title),
  isFullscreen: () => getCurrentWindow().isFullscreen(),
  setFullscreen: (on) => getCurrentWindow().setFullscreen(on),
};

const fromBrowser = async (file: File): Promise<MarkdownFile> => ({
  path: `/${file.name}`,
  text: await file.text(),
});

const web: Platform = {
  pickFile: () =>
    new Promise((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".md,.markdown,.mdown,.mkd,.txt";
      input.onchange = () =>
        input.files?.[0] ? fromBrowser(input.files[0]).then(resolve, reject) : resolve(null);
      input.oncancel = () => resolve(null);
      input.click();
    }),
  readFile: () => Promise.reject(new Error("No navegador, use o botão Abrir.")),
  async onFile(openFile) {
    addEventListener("dragover", (e) => e.preventDefault());
    addEventListener("drop", (e) => {
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (file) openFile(fromBrowser(file));
    });
  },
  locate: async ({ path }) => path,
  imageUrl: async () => null,
  openExternal: async (url) => void window.open(url, "_blank", "noopener"),
  openLocal: () => Promise.reject(new Error("Disponível apenas no app de desktop.")),
  setTitle: async (title) => void (document.title = title),
  isFullscreen: async () => document.fullscreenElement !== null,
  setFullscreen: (on) => (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()),
};

export const platform = isTauri() ? desktop : web;
