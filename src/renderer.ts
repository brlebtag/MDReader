import DOMPurify from "dompurify";
import MarkdownIt from "markdown-it";
import taskLists from "markdown-it-task-lists";

/** Prefixo que o DOMPurify põe nos ids do documento, para não colidirem com os da interface. */
export const ID_PREFIX = "user-content-";

const md = new MarkdownIt({ html: true, linkify: true }).use(taskLists);
// Sem isto, "README.md" viraria um link para o domínio .md.
md.linkify.set({ fuzzyLink: false });
const validateLink = md.validateLink.bind(md);
md.validateLink = (url) => /^file:/i.test(url) || validateLink(url);

md.core.ruler.push("mdreader", (state) => {
  const used = new Set<string>();
  state.tokens.forEach((token, i) => {
    if (token.type === "heading_open") {
      const inline = state.tokens[i + 1]?.children ?? [];
      const text = inline
        .filter((t) => t.type === "text" || t.type === "code_inline")
        .map((t) => t.content)
        .join("");
      token.attrSet("id", uniqueSlug(text, used));
    }
    // O atributo style é removido na limpeza; o alinhamento das tabelas passa para align.
    if (token.type === "th_open" || token.type === "td_open") {
      const align = /text-align:\s*(\w+)/.exec(String(token.attrGet("style") ?? ""))?.[1];
      if (align) token.attrs = [["align", align]];
    }
  });
});

function uniqueSlug(text: string, used: Set<string>): string {
  const base = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
  let slug = base;
  for (let n = 1; used.has(slug); n++) slug = `${base}-${n}`;
  used.add(slug);
  return slug;
}

/** Mostra o front matter YAML como bloco de código, em vez de um título deformado. */
function fenceFrontMatter(source: string): string {
  const match = /^---[ \t]*\r?\n([\w-]+[ \t]*:[\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);
  if (!match) return source;
  return `~~~~~~yaml\n${match[1]}\n~~~~~~\n\n${source.slice(match[0].length)}`;
}

const purify = DOMPurify(window);

purify.addHook("beforeSanitizeAttributes", (node) => {
  if (node.nodeName === "IMG") {
    // Imagens locais só carregam depois de o caminho ser resolvido (ver viewer.ts).
    const src = node.getAttribute("src");
    node.removeAttribute("data-local-src");
    if (src && !/^(https?:|data:|\/\/)/i.test(src)) {
      node.setAttribute("data-local-src", src);
      node.removeAttribute("src");
    } else if (src?.startsWith("//")) node.setAttribute("src", `https:${src}`);
  }
  if (node.nodeName === "A") {
    // O DOMPurify descartaria "file:" e "C:"; o clique é tratado em main.ts.
    const href = node.getAttribute("href");
    node.removeAttribute("data-local-href");
    if (href && /^(file|[a-z]):/i.test(href)) {
      node.setAttribute("data-local-href", href);
      node.setAttribute("href", "#");
    }
  }
  if (node.nodeName === "INPUT") {
    if (node.getAttribute("type") !== "checkbox") node.remove();
    else node.setAttribute("disabled", "");
  }
});

/** Converte Markdown em DOM já limpo, sem scripts nem estilos vindos do documento. */
export function render(source: string): DocumentFragment {
  const clean = purify.sanitize(md.render(fenceFrontMatter(source)), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "button", "textarea", "select", "audio", "video", "source"],
    FORBID_ATTR: ["style", "srcset", "background"],
    SANITIZE_NAMED_PROPS: true,
    RETURN_DOM_FRAGMENT: true,
  });
  return clean ?? document.createDocumentFragment();
}
