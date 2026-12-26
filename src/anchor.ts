const BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,pre,tr,blockquote,img,hr,dt,dd,summary";

/** Mantém o trecho que está sendo lido no topo da tela quando o layout muda. */
export class ReadingAnchor {
  private block: { el: Element; ratio: number } | null = null;
  private lastTop = -1;

  constructor(
    private viewport: HTMLElement,
    private doc: HTMLElement,
  ) {
    let timer = 0;
    viewport.addEventListener("scroll", () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => this.capture(), 80);
    });
    new ResizeObserver(() => this.restore()).observe(viewport);
  }

  reset() {
    this.block = null;
    this.lastTop = -1;
  }

  /** Executa uma mudança de layout sem perder a posição de leitura. */
  preserve(change: () => void) {
    this.capture();
    change();
    this.restore();
  }

  private capture() {
    const { scrollTop } = this.viewport;
    // Sem rolagem desde o último ajuste: reusar a âncora evita desvio acumulado.
    if (Math.abs(scrollTop - this.lastTop) < 1) return;
    this.lastTop = scrollTop;
    this.block = null;
    if (scrollTop < 1) return;

    const top = this.viewport.getBoundingClientRect().top;
    let smallest = Infinity;
    for (const el of this.doc.querySelectorAll(BLOCKS)) {
      const rect = el.getBoundingClientRect();
      if (rect.height === 0 || rect.bottom <= top) continue;
      if (rect.top > top) {
        this.block ??= { el, ratio: (top - rect.top) / rect.height };
        break;
      }
      if (rect.height < smallest) {
        smallest = rect.height;
        this.block = { el, ratio: (top - rect.top) / rect.height };
      }
    }
  }

  private restore() {
    if (!this.block?.el.isConnected) return;
    const top = this.viewport.getBoundingClientRect().top;
    const rect = this.block.el.getBoundingClientRect();
    this.viewport.scrollTop += rect.top + this.block.ratio * rect.height - top;
    this.lastTop = this.viewport.scrollTop;
  }
}
