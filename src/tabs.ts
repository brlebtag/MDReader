import type { Position, ReadingAnchor } from "./anchor";
import { basename, dirname, samePath } from "./paths";
import type { FileSource, MarkdownFile, Platform } from "./platform";
import { findById, showDocument } from "./viewer";

const START: Position = { scrollTop: 0, block: null };
/** Movimento, em pixels, a partir do qual um clique vira arraste. */
const DRAG_THRESHOLD = 5;

/** Um documento aberto. O HTML fica guardado, então alternar entre abas é imediato. */
interface Tab {
  path: string;
  article: HTMLElement;
  /** Onde a leitura parou; só vale enquanto a aba não está ativa. */
  position: Position;
}

export class Tabs {
  /** Na ordem em que aparecem. */
  private tabs: Tab[] = [];
  /** Da usada há mais tempo à atual, que é a última. */
  private recent: Tab[] = [];

  constructor(
    private viewport: HTMLElement,
    private page: HTMLElement,
    private strip: HTMLElement,
    private anchor: ReadingAnchor,
    private platform: Platform,
    private onChange: (tabs: Tabs) => void,
  ) {
    // Mantém o foco no documento e evita a rolagem automática do botão do meio.
    strip.onmousedown = (e) => e.preventDefault();
    strip.onwheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) strip.scrollLeft += e.deltaY + e.deltaX;
    };
  }

  private get active() {
    return this.recent.at(-1);
  }
  get path() {
    return this.active?.path ?? null;
  }

  /** Abre em uma aba nova, ou vai para a que já mostra o arquivo e a atualiza. */
  async open(source: FileSource, hash = "") {
    const file = await source();
    let tab = this.tabs.find((t) => samePath(t.path, file.path));
    if (tab) {
      this.activate(tab);
      this.refresh(tab, file);
    } else {
      const article = document.createElement("article");
      article.className = "markdown";
      tab = { path: file.path, article, position: START };
      this.tabs.splice(this.active ? this.tabs.indexOf(this.active) + 1 : 0, 0, tab);
      showDocument(article, file, this.platform);
      this.activate(tab);
    }
    if (hash) this.goToAnchor(hash);
  }

  async reload() {
    const tab = this.active;
    if (!tab) return;
    const file = await this.platform.readFile(tab.path);
    if (this.tabs.includes(tab)) this.refresh(tab, file);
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

  /** Volta à última aba usada antes desta. */
  back() {
    const previous = this.recent.at(-2);
    if (previous) this.activate(previous);
  }

  close(tab = this.active) {
    if (!tab) return;
    const previous = tab === this.active ? this.recent.at(-2) : undefined;
    if (previous) this.activate(previous);
    tab.article.remove();
    this.tabs = this.tabs.filter((t) => t !== tab);
    this.recent = this.recent.filter((t) => t !== tab);
    this.changed();
  }

  closeAll() {
    this.active?.article.remove();
    this.tabs = [];
    this.recent = [];
    this.changed();
  }

  private activate(tab: Tab) {
    if (tab !== this.active) {
      if (this.active) {
        this.active.position = this.anchor.save();
        this.active.article.remove();
      }
      this.recent = [...this.recent.filter((t) => t !== tab), tab];
      this.page.hidden = false;
      this.page.prepend(tab.article);
      this.anchor.load(tab.position);
      this.changed();
    }
    this.viewport.focus();
  }

  /** Mostra o conteúdo novo do arquivo sem sair do lugar. */
  private refresh(tab: Tab, file: MarkdownFile) {
    const isActive = tab === this.active;
    const { scrollTop } = isActive ? this.anchor.save() : tab.position;
    showDocument(tab.article, file, this.platform);
    tab.position = { scrollTop, block: null };
    if (isActive) this.anchor.load(tab.position);
  }

  private changed() {
    this.page.hidden = !this.active;
    this.drawStrip();
    this.onChange(this);
  }

  private drawStrip() {
    const names = this.tabs.map((t) => basename(t.path));
    this.strip.hidden = this.tabs.length === 0;
    this.strip.replaceChildren(
      ...this.tabs.map((tab, i) => {
        const repeated = names.indexOf(names[i]) !== names.lastIndexOf(names[i]);
        return this.createTab(tab, names[i], repeated ? basename(dirname(tab.path)) : "");
      }),
    );
    this.strip.querySelector(".active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  private createTab(tab: Tab, name: string, folder: string) {
    const label = document.createElement("button");
    label.className = "tab-label";
    label.role = "tab";
    label.ariaSelected = String(tab === this.active);
    label.append(name);
    if (folder) {
      const detail = document.createElement("small");
      detail.textContent = folder;
      label.append(detail);
    }
    label.onclick = () => this.activate(tab); // teclado; o mouse ativa já ao pressionar

    const close = document.createElement("button");
    close.className = "tab-close";
    close.textContent = "×";
    close.title = "Fechar (Ctrl+W)";
    close.ariaLabel = `Fechar ${name}`;
    close.onclick = () => this.close(tab);

    const item = document.createElement("div");
    item.className = "tab";
    item.role = "presentation";
    item.title = tab.path;
    item.classList.toggle("active", tab === this.active);
    item.append(label, close);
    item.onauxclick = (e) => e.button === 1 && this.close(tab);
    item.onpointerdown = (e) => {
      if (e.button !== 0 || close.contains(e.target as Node)) return;
      this.activate(tab);
      this.startDrag(tab, e);
    };
    return item;
  }

  /** Reordena enquanto o ponteiro se move. A faixa é redesenhada, por isso é ela que o captura. */
  private startDrag(tab: Tab, start: PointerEvent) {
    const { strip } = this;
    let dragging = false;
    const move = (e: PointerEvent) => {
      if (!dragging) {
        if (Math.abs(e.clientX - start.clientX) < DRAG_THRESHOLD) return;
        dragging = true;
        strip.setPointerCapture(e.pointerId);
      }
      const from = this.tabs.indexOf(tab);
      const middles = [...strip.children].map((el) => {
        const { left, width } = el.getBoundingClientRect();
        return left + width / 2;
      });
      // Só troca ao passar do meio da vizinha, para não ficar oscilando.
      let to = from;
      while (to < middles.length - 1 && e.clientX > middles[to + 1]) to++;
      while (to > 0 && e.clientX < middles[to - 1]) to--;
      if (from < 0 || to === from) return;
      this.tabs.splice(from, 1);
      this.tabs.splice(to, 0, tab);
      this.drawStrip();
    };
    const listening = new AbortController();
    const options = { signal: listening.signal };
    addEventListener("pointermove", move, options);
    addEventListener("pointerup", () => listening.abort(), options);
    addEventListener("pointercancel", () => listening.abort(), options);
  }
}
