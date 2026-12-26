const BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,pre,tr,blockquote,img,hr,dt,dd,summary";

interface Block {
  el: Element;
  ratio: number;
}

export interface Position {
  scrollTop: number;
  block: Block | null;
}

/** Mantém o trecho que está sendo lido no topo da tela quando o layout muda. */
export class ReadingAnchor {
  private block: Block | null = null;
  /** Posição usada enquanto não há um bloco de referência. */
  private wantedTop = 0;
  /** Rolagem deixada pelo último ajuste; se mudou, foi o leitor que rolou. */
  private lastTop = 0;

  constructor(
    private viewport: HTMLElement,
    private doc: HTMLElement,
  ) {
    let timer = 0;
    viewport.addEventListener("scroll", () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (this.moved()) this.capture();
      }, 80);
    });
    new ResizeObserver(() => this.restore()).observe(viewport);
    // Imagens que terminam de carregar empurram o texto; não interfere em quem está rolando.
    new ResizeObserver(() => {
      if (!this.moved()) this.restore();
    }).observe(doc);
  }

  save(): Position {
    this.capture();
    return { scrollTop: this.viewport.scrollTop, block: this.block };
  }

  /** Volta a uma posição guardada, mesmo que o zoom ou a largura tenham mudado. */
  load({ scrollTop, block }: Position) {
    this.wantedTop = scrollTop;
    this.block = block;
    this.restore();
  }

  /** Leva um elemento ao topo da tela. */
  goTo(el: Element) {
    this.load({ scrollTop: this.viewport.scrollTop, block: { el, ratio: 0 } });
  }

  /** Executa uma mudança de layout sem perder a posição de leitura. */
  preserve(change: () => void) {
    this.capture();
    change();
    this.restore();
  }

  private moved() {
    return Math.abs(this.viewport.scrollTop - this.lastTop) >= 1;
  }

  private capture() {
    const { scrollTop } = this.viewport;
    // Sem rolagem desde o último ajuste: reusar a âncora evita desvio acumulado.
    if (this.block && !this.moved()) return;
    this.lastTop = this.wantedTop = scrollTop;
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
    if (this.block?.el.isConnected) {
      const top = this.viewport.getBoundingClientRect().top;
      const rect = this.block.el.getBoundingClientRect();
      this.viewport.scrollTop += rect.top + this.block.ratio * rect.height - top;
    } else this.viewport.scrollTop = this.wantedTop;
    this.lastTop = this.viewport.scrollTop;
  }
}
