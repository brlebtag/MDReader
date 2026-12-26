import { getVersion } from "@tauri-apps/api/app";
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

export type FileSource = () => Promise<MarkdownFile>;

/** Tudo que depende do sistema. A versão web existe para desenvolver a interface sem o Rust. */
export interface Platform {
  pickFiles(): Promise<FileSource[]>;
  readFile(path: string): Promise<MarkdownFile>;
  /** Avisa sobre arquivos soltos na janela ou abertos pelo sistema. */
  onFiles(open: (files: FileSource[]) => void): Promise<void>;
  /** Escolhe o primeiro caminho que existe entre o principal e as alternativas. */
  locate(target: LocalTarget): Promise<string>;
  imageUrl(path: string): Promise<string | null>;
  openExternal(url: string): Promise<void>;
  /** Abre no programa padrão. Devolve false se era um executável, que só é mostrado na pasta. */
  openLocal(path: string): Promise<boolean>;
  setTitle(title: string): Promise<void>;
  isFullscreen(): Promise<boolean>;
  setFullscreen(on: boolean): Promise<void>;
  version(): Promise<string>;
  quit(): Promise<void>;
}

const desktop: Platform = {
  async pickFiles() {
    const paths = await open({
      multiple: true,
      filters: [
        { name: "Markdown", extensions: ["md", "markdown", "mdown", "mkd", "txt"] },
        { name: "Todos os arquivos", extensions: ["*"] },
      ],
    });
    return (paths ?? []).map((path) => () => this.readFile(path));
  },
  readFile: (path) => invoke<MarkdownFile>("read_document", { path }),
  async onFiles(openFiles) {
    const openPaths = (paths: string[]) => openFiles(paths.map((path) => () => this.readFile(path)));
    const takePending = async () => openPaths(await invoke<string[]>("take_pending_files"));
    await listen("files-pending", takePending);
    await getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "drop") openPaths(payload.paths);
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
  version: getVersion,
  quit: () => getCurrentWindow().close(),
};

const fromBrowser = (files?: FileList | null): FileSource[] =>
  [...(files ?? [])].map((file) => async () => ({ path: `/${file.name}`, text: await file.text() }));

const web: Platform = {
  pickFiles: () =>
    new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.accept = ".md,.markdown,.mdown,.mkd,.txt";
      input.onchange = () => resolve(fromBrowser(input.files));
      input.oncancel = () => resolve([]);
      input.click();
    }),
  readFile: () => Promise.reject(new Error("No navegador, use o botão Abrir.")),
  async onFiles(openFiles) {
    addEventListener("dragover", (e) => e.preventDefault());
    addEventListener("drop", (e) => {
      e.preventDefault();
      openFiles(fromBrowser(e.dataTransfer?.files));
    });
  },
  locate: async ({ path }) => path,
  imageUrl: async () => null,
  openExternal: async (url) => void window.open(url, "_blank", "noopener"),
  openLocal: () => Promise.reject(new Error("Disponível apenas no app de desktop.")),
  setTitle: async (title) => void (document.title = title),
  isFullscreen: async () => document.fullscreenElement !== null,
  setFullscreen: (on) => (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()),
  version: async () => "de desenvolvimento",
  quit: async () => window.close(),
};

export const platform = isTauri() ? desktop : web;
