import { expect, test } from "vitest";
import { classify, samePath } from "../src/paths";

const WIN = "C:\\docs\\guia\\a.md";
const UNIX = "/home/ana/docs/a.md";
const local = (path: string, hash = "") => ({ kind: "local", path, hash });

test("resolve caminhos relativos nos dois formatos", () => {
  expect(classify("img/x%20y.png", WIN)).toEqual(local("C:\\docs\\guia\\img\\x y.png"));
  expect(classify("../b.md#t%C3%ADtulo", WIN)).toEqual(local("C:\\docs\\b.md", "título"));
  expect(classify("./img/../x.png?v=1", UNIX)).toEqual(local("/home/ana/docs/x.png"));
});

test("não sobe além da raiz", () => {
  expect(classify("../../../../x.md", WIN)).toEqual(local("C:\\x.md"));
  expect(classify("../../../../../x.md", UNIX)).toEqual(local("/x.md"));
  expect(classify("../../../x.md", "\\\\srv\\pasta\\d\\a.md")).toEqual(local("\\\\srv\\pasta\\x.md"));
});

test("aceita caminhos absolutos", () => {
  expect(classify("D:/fotos/x.png", WIN)).toEqual(local("D:\\fotos\\x.png"));
});

test("procura /file da pasta do documento até a raiz do disco", () => {
  expect(classify("/x.png", WIN)).toEqual({ ...local("C:\\docs\\guia\\x.png"), fallbacks: ["C:\\docs\\x.png", "C:\\x.png"] });
  expect(classify("/s/x.md#a", UNIX)).toEqual({ ...local("/home/ana/docs/s/x.md", "a"), fallbacks: ["/home/ana/s/x.md", "/home/s/x.md", "/s/x.md"] });
  expect(classify("/../x.md", UNIX).kind).toBe("local");
  expect(classify("/x.md", "/a.md")).toEqual({ ...local("/x.md"), fallbacks: [] });
});

test("reconhece o mesmo arquivo no Windows", () => {
  expect(samePath("C:\\Docs\\A.md", "c:/docs/a.md")).toBe(true);
  expect(samePath("/a/A.md", "/a/a.md")).toBe(false);
});

test("aceita links file:", () => {
  expect(classify("file:///C:/a%20b/x.pdf", WIN)).toEqual(local("C:\\a b\\x.pdf"));
  expect(classify("file:///home/x.pdf", UNIX)).toEqual(local("/home/x.pdf"));
});

test("separa âncoras e links externos", () => {
  expect(classify("#in%C3%ADcio", WIN)).toEqual({ kind: "anchor", id: "início" });
  expect(classify("//exemplo.com/a", WIN)).toEqual({ kind: "external", url: "https://exemplo.com/a" });
  expect(classify("https://exemplo.com", WIN).kind).toBe("external");
});

test("bloqueia caminhos de rede e outros esquemas", () => {
  for (const href of ["\\\\mal\\x.png", "%5C%5Cmal%5Cx.png", "/%5Cmal/x.png", "javascript:alert(1)", "file://mal/x.png", "file:////mal/x", "ms-settings:x", ""]) {
    expect(classify(href, WIN), href).toEqual({ kind: "blocked" });
  }
});
