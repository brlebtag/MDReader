import type { Position, ReadingAnchor } from "./anchor";
import { basename, dirname, samePath } from "./paths";
import type { MarkdownFile, Platform } from "./platform";
import { findById, showDocument } from "./viewer";

type Source = () => Promise<MarkdownFile>;

const START: Position = { scrollTop: 0, block: null };

/** Um documento aberto. O HTML fica guardado, então alternar entre abas é imediato. */
interface Tab {
  path: string;
  article: HTMLElement;
  /** Onde a leitura parou; só vale enquanto a aba não está ativa. */
  position: Position;
  /** Documentos visitados antes, seguindo links nesta aba. */
  history: { path: string; scrollTop: number }[];
  /** Número da última leitura pedida, para descartar as que chegarem atrasadas. */
  request: number;
}

export class Tabs {
  private tabs: Tab[] = [];
  private active: Tab | null = null;

  constructor(
    private viewport: HTMLElement,
    private page: HTMLElement,
    private strip: HTMLElement,
    private anchor: ReadingAnchor,
    private platform: Platform,
    private onChange: (tabs: Tabs) => void,
  ) {}

  get path() {
    return this.active?.path ?? null;
  }
  get canGoBack() {
    return !!this.active?.history.length;
  }

  /** Abre em uma aba nova, ou vai para a que já mostra o arquivo e a atualiza. */
  async open(source: Source, hash = "") {
    const file = await source();
    let tab = this.tabs.find((t) => samePath(t.path, file.path));
    if (tab) {
      this.activate(tab);
      this.show(tab, file, this.viewport.scrollTop);
    } else {
      const article = document.createElement("article");
      article.className = "markdown";
      tab = { path: file.path, article, position: START, history: [], request: 0 };
      this.tabs.splice(this.active ? this.tabs.indexOf(this.active) + 1 : 0, 0, tab);
      showDocument(article, file, this.platform);
      this.activate(tab);
    }
    if (hash) this.goToAnchor(hash);
  }

  /** Segue um link na própria aba. */
  async follow(source: Source, hash: string) {
    const tab = this.active;
    if (!tab) return;
    const from = { path: tab.path, scrollTop: this.viewport.scrollTop };
    if (!(await this.load(tab, source, 0))) return;
    tab.history.push(from);
    if (hash && tab === this.active) this.goToAnchor(hash);
    this.changed();
  }

  async back() {
    const tab = this.active;
    const previous = tab?.history.at(-1);
    if (!tab || !previous) return;
    if (!(await this.load(tab, () => this.platform.readFile(previous.path), previous.scrollTop))) return;
    tab.history.pop();
    this.changed();
  }

  async reload() {
    const tab = this.active;
    if (tab) await this.load(tab, () => this.platform.readFile(tab.path), this.viewport.scrollTop);
  }

  goToAnchor(id: string) {
    if (!id) this.anchor.load(START);
    const target = id && this.active && findById(this.active.article, id);
    if (target) this.anchor.goTo(target);
  }

  /** Vai para a aba vizinha, dando a volta no fim. */
  cycle(step: 1 | -1) {
    if (!this.active) return;
    const { length } = this.tabs;
    this.activate(this.tabs[(this.tabs.indexOf(this.active) + step + length) % length]);
  }

  close(tab = this.active) {
    if (!tab) return;
    const index = this.tabs.indexOf(tab);
    this.tabs.splice(index, 1);
    tab.request = -1;
    if (tab !== this.active) return this.changed();
    tab.article.remove();
    this.active = null;
    const next = this.tabs[Math.min(index, this.tabs.length - 1)];
    if (next) this.activate(next);
    else this.changed();
  }

  private activate(tab: Tab) {
    if (tab !== this.active) {
      if (this.active) {
        this.active.position = this.anchor.save();
        this.active.article.remove();
      }
      this.active = tab;
      this.page.hidden = false;
      this.page.prepend(tab.article);
      this.anchor.load(tab.position);
      this.changed();
    }
    this.viewport.focus();
  }

  private async load(tab: Tab, source: Source, scrollTop: number): Promise<boolean> {
    const id = ++tab.request;
    const file = await source();
    if (id !== tab.request) return false;
    this.show(tab, file, scrollTop);
    return true;
  }

  private show(tab: Tab, file: MarkdownFile, scrollTop: number) {
    tab.path = file.path;
    showDocument(tab.article, file, this.platform);
    tab.position = { scrollTop, block: null };
    if (tab === this.active) this.anchor.load(tab.position);
    this.changed();
  }

  private changed() {
    this.page.hidden = !this.active;
    this.drawStrip();
    this.onChange(this);
  }

  private drawStrip() {
    const names = this.tabs.map((t) => basename(t.path));
    const items = this.tabs.map((tab, i) => {
      const repeated = names.indexOf(names[i]) !== names.lastIndexOf(names[i]);
      const name = repeated ? `${names[i]} (${basename(dirname(tab.path))})` : names[i];

      const label = document.createElement("button");
      label.className = "tab-label";
      label.role = "tab";
      label.ariaSelected = String(tab === this.active);
      label.textContent = name;
      label.title = tab.path;
      label.onclick = () => this.activate(tab);

      const close = document.createElement("button");
      close.className = "tab-close";
      close.textContent = "×";
      close.title = "Fechar aba (Ctrl+W)";
      close.ariaLabel = `Fechar ${name}`;
      close.onclick = () => this.close(tab);

      const item = document.createElement("div");
      item.className = "tab";
      item.role = "presentation";
      item.classList.toggle("active", tab === this.active);
      item.append(label, close);
      // Botão do meio fecha; sem o mousedown, o Windows entraria em rolagem automática.
      item.onmousedown = (e) => e.button === 1 && e.preventDefault();
      item.onauxclick = (e) => e.button === 1 && this.close(tab);
      return item;
    });
    this.strip.replaceChildren(...items);
    this.strip.querySelector(".active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}
