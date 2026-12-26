import { expect, test } from "vitest";
import { render } from "../src/renderer";

function dom(source: string) {
  const div = document.createElement("div");
  div.append(render(source));
  return div;
}

test("renderiza GFM", () => {
  const el = dom("| a | b |\n|---|--:|\n| 1 | 2 |\n\n- [x] feito\n- [ ] falta\n\n~~não~~");
  expect(el.querySelector("td:last-child")?.getAttribute("align")).toBe("right");
  expect(el.querySelectorAll("input[type=checkbox][disabled]")).toHaveLength(2);
  expect(el.querySelectorAll("input[checked]")).toHaveLength(1);
  expect(el.querySelector("s")?.textContent).toBe("não");
});

test("gera ids de título únicos e com prefixo", () => {
  const ids = [...dom("# Olá, Mundo!\n## Olá, Mundo!\n## `x` y").children].map((h) => h.id);
  expect(ids).toEqual(["user-content-olá-mundo", "user-content-olá-mundo-1", "user-content-x-y"]);
});

test("não transforma nomes de arquivo em link", () => {
  const el = dom("Veja README.md e https://exemplo.com");
  expect(el.querySelectorAll("a")).toHaveLength(1);
});

test("mostra front matter como código", () => {
  const el = dom("---\ntitle: Oi\n---\n# T");
  expect(el.querySelector("pre code")?.textContent).toContain("title: Oi");
  expect(el.querySelector("h1")?.textContent).toBe("T");
  expect(dom("---\n\ntexto\n\n---").querySelectorAll("hr")).toHaveLength(2);
});

test("remove conteúdo ativo", () => {
  const el = dom(
    [
      "<script>alert(1)</script>",
      '<img src="https://e.com/x.png" onerror="alert(1)">',
      '<a href="javascript:alert(1)">x</a>',
      '<iframe src="https://e.com"></iframe>',
      "<style>body{display:none}</style>",
      '<form action="https://e.com"><input type="password"><button>ok</button></form>',
      '<div style="position:fixed" id="toolbar">x</div>',
    ].join("\n\n"),
  );
  expect(el.querySelector("script,iframe,style,form,button,input,[style],[onerror]")).toBeNull();
  expect(el.innerHTML).not.toContain("javascript:");
  expect(el.querySelector("#toolbar")).toBeNull();
});

test("preserva links para arquivos locais", () => {
  const links = dom("[a](docs/a.pdf) [b](file:///C:/b.pdf) [c](C:/c.pdf)").querySelectorAll("a");
  expect(links[0].getAttribute("href")).toBe("docs/a.pdf");
  expect([links[1], links[2]].map((a) => a.dataset.localHref)).toEqual(["file:///C:/b.pdf", "C:/c.pdf"]);
});

test("adia imagens locais e mantém as remotas", () => {
  const [a, b, c] = dom("![](img/a.png) ![](https://e.com/b.png) ![](C:/x/c.png)").querySelectorAll("img");
  expect(a.hasAttribute("src")).toBe(false);
  expect(a.dataset.localSrc).toBe("img/a.png");
  expect(b.getAttribute("src")).toBe("https://e.com/b.png");
  expect(c.dataset.localSrc).toBe("C:/x/c.png");
});
