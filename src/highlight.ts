import { bundledLanguages, createHighlighter, type BundledLanguage, type Highlighter } from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

const MAX_LENGTH = 100_000;
let highlighter: Promise<Highlighter> | undefined;

/** Colore os blocos de código. As cores dos dois temas ficam em variáveis CSS. */
export async function highlightAll(root: HTMLElement): Promise<void> {
  for (const code of root.querySelectorAll<HTMLElement>("pre > code[class*='language-']")) {
    const lang = /language-(\S+)/.exec(code.className)?.[1]?.toLowerCase() ?? "";
    const text = code.textContent ?? "";
    if (!Object.hasOwn(bundledLanguages, lang) || text.length > MAX_LENGTH) continue;
    try {
      highlighter ??= createHighlighter({
        themes: ["github-light", "github-dark"],
        langs: [],
        engine: createJavaScriptRegexEngine({ forgiving: true }),
      });
      const shiki = await highlighter;
      await shiki.loadLanguage(lang as BundledLanguage);
      if (!code.isConnected) return; // outro documento foi aberto enquanto isso

      const { tokens } = shiki.codeToTokens(text, {
        lang: lang as BundledLanguage,
        themes: { light: "github-light", dark: "github-dark" },
        defaultColor: false,
      });
      const out = document.createDocumentFragment();
      tokens.forEach((line, i) => {
        if (i) out.append("\n");
        for (const token of line) {
          const span = document.createElement("span");
          span.textContent = token.content;
          for (const [name, value] of Object.entries(token.htmlStyle ?? {})) {
            span.style.setProperty(name, value);
          }
          out.append(span);
        }
      });
      code.replaceChildren(out);
    } catch (error) {
      console.warn(`Falha ao colorir código (${lang})`, error); // o texto puro continua visível
    }
  }
}
