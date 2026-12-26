import { highlightAll } from "./highlight";
import { classify } from "./paths";
import type { MarkdownFile, Platform } from "./platform";
import { ID_PREFIX, render } from "./renderer";

/** Preenche `article` com o documento. */
export function showDocument(article: HTMLElement, file: MarkdownFile, platform: Platform) {
  article.replaceChildren(render(file.text));
  for (const table of article.querySelectorAll("table")) {
    const wrapper = document.createElement("div");
    wrapper.className = "table-scroll";
    table.replaceWith(wrapper);
    wrapper.append(table);
  }
  for (const img of article.querySelectorAll("img")) void loadImage(img, file.path, platform);
  void highlightAll(article);
}

export function findById(article: HTMLElement, id: string): Element | null {
  const name = CSS.escape(ID_PREFIX + id);
  return article.querySelector(`[id="${name}"], [name="${name}"]`);
}

async function loadImage(img: HTMLImageElement, docPath: string, platform: Platform) {
  const scale = () => scaleWithZoom(img);
  if (img.complete) scale();
  img.addEventListener("load", scale, { once: true });

  const src = img.dataset.localSrc;
  if (!src) return;
  const target = classify(src, docPath);
  if (target.kind !== "local") return;
  const url = await platform
    .locate(target)
    .then((path) => platform.imageUrl(path))
    .catch(() => null);
  if (url) img.src = url;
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
