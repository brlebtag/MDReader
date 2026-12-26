import type { ReadingAnchor } from "./anchor";
import { highlightAll } from "./highlight";
import { classify } from "./paths";
import type { MarkdownFile, Platform } from "./platform";
import { ID_PREFIX, render } from "./renderer";

/** Exibe um documento na página. */
export class Viewer {
  path: string | null = null;

  constructor(
    private viewport: HTMLElement,
    private doc: HTMLElement,
    private anchor: ReadingAnchor,
    private platform: Platform,
  ) {}

  /** Mostra o arquivo na posição pedida (por padrão, no início). */
  show(file: MarkdownFile, scrollTop = 0) {
    this.path = file.path;
    this.doc.replaceChildren(render(file.text));
    for (const table of this.doc.querySelectorAll("table")) {
      const wrapper = document.createElement("div");
      wrapper.className = "table-scroll";
      table.replaceWith(wrapper);
      wrapper.append(table);
    }
    for (const img of this.doc.querySelectorAll("img")) this.loadImage(img, file.path);
    this.anchor.reset();
    this.viewport.scrollTop = scrollTop;
    void highlightAll(this.doc);
  }

  scrollToId(id: string): boolean {
    const name = CSS.escape(ID_PREFIX + id);
    const target = this.doc.querySelector(`[id="${name}"], [name="${name}"]`);
    target?.scrollIntoView();
    return target !== null;
  }

  private async loadImage(img: HTMLImageElement, docPath: string) {
    const scale = () => scaleWithZoom(img);
    if (img.complete) scale();
    img.addEventListener("load", scale, { once: true });

    const src = img.dataset.localSrc;
    if (!src) return;
    const target = classify(src, docPath);
    if (target.kind !== "local") return;
    const url = await this.platform
      .locate(target)
      .then((path) => this.platform.imageUrl(path))
      .catch(() => null);
    if (url) img.src = url;
  }
}

/** Informa ao CSS o tamanho original da imagem, para ela crescer junto com o texto. */
function scaleWithZoom(img: HTMLImageElement) {
  const { naturalWidth, naturalHeight } = img;
  const width = img.getAttribute("width");
  const height = img.getAttribute("height");
  if (!naturalWidth || !naturalHeight || width?.includes("%")) return;
  const px = width
    ? parseFloat(width)
    : height && !height.includes("%")
      ? (parseFloat(height) * naturalWidth) / naturalHeight
      : naturalWidth;
  if (!(px > 0)) return;
  img.style.setProperty("--natural", String(px));
  img.classList.add("scaled");
}
