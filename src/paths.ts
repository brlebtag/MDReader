/** Classificação e resolução dos endereços que aparecem dentro de um documento. */

export interface LocalTarget {
  kind: "local";
  path: string;
  /** Outros lugares a tentar, em ordem, se `path` não existir. */
  fallbacks?: string[];
  hash: string;
}

export type Target =
  | { kind: "anchor"; id: string }
  | { kind: "external"; url: string }
  | LocalTarget
  | { kind: "blocked" };

const MARKDOWN = /\.(md|markdown|mdown|mkd|txt)$/i;

export const isMarkdown = (path: string) => MARKDOWN.test(path);
export const basename = (path: string) => path.split(/[\\/]/).pop() ?? path;

export const dirname = (path: string) => path.replace(/[\\/][^\\/]*$/, "");

/** Compara caminhos; no Windows, maiúsculas e o tipo de barra não fazem diferença. */
export function samePath(a: string, b: string): boolean {
  const normal = (p: string) =>
    /^([a-z]:|\\\\)/i.test(p) ? p.replaceAll("/", "\\").toLowerCase() : p;
  return normal(a) === normal(b);
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Junta um caminho relativo à pasta de `docPath`, resolvendo "." e "..". */
function resolveFrom(docPath: string, relative: string): string {
  const windows = /^([a-z]:|\\\\)/i.test(docPath);
  const sep = windows ? "\\" : "/";
  const split = (p: string) => p.split(windows ? /[\\/]/ : "/");

  if (windows && /^[a-z]:[\\/]/i.test(relative)) return split(relative).join(sep);

  const base = split(docPath).slice(0, -1);
  // Parte que ".." nunca remove: "C:", "\\servidor\pasta" ou a raiz "/".
  const rootLength = docPath.startsWith("\\\\") ? 4 : 1;
  const out = /^[\\/]/.test(relative) ? base.slice(0, rootLength) : base;
  for (const part of split(relative)) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (out.length > rootLength) out.pop();
    } else out.push(part);
  }
  return out.join(sep);
}

export function classify(href: string, docPath: string): Target {
  const raw = href.trim();
  if (raw.startsWith("#")) return { kind: "anchor", id: decode(raw.slice(1)) };
  if (raw.startsWith("//")) return { kind: "external", url: `https:${raw}` };
  if (/^(https?|mailto):/i.test(raw)) return { kind: "external", url: raw };

  // file:///C:/x vira C:/x, e file:///home/x vira /home/x. Com servidor, cai no bloqueio de rede.
  const plain = raw.replace(/^file:\/\/(localhost)?(?=\/)/i, "").replace(/^\/(?=[a-z]:)/i, "");
  const [, encoded, , hash] = /^([^?#]*)(\?[^#]*)?(?:#(.*))?$/s.exec(plain) ?? [];
  const path = decode(encoded ?? "");
  // Caminhos de rede ("\\servidor") fariam o Windows enviar credenciais a terceiros.
  if (!path || path.includes("\0") || /^[\\/]{2}/.test(path)) return { kind: "blocked" };
  // Qualquer outro esquema (javascript:, ms-settings:...), menos a letra de unidade do Windows.
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) && !/^[a-z]:[\\/]/i.test(path)) return { kind: "blocked" };

  const target: LocalTarget = { kind: "local", path: resolveFrom(docPath, path), hash: decode(hash ?? "") };
  // Em HTML, "/file" parte da raiz do site. Um .md não diz qual é a sua, então a busca começa
  // na pasta do documento e sobe até a raiz do disco.
  if (/^[\\/]/.test(path) && !/^file:/i.test(raw)) {
    const candidates: string[] = [];
    for (let up = "."; candidates.at(-1) !== target.path; up += "/..") {
      candidates.push(resolveFrom(docPath, `${up}${path}`));
    }
    return { ...target, path: candidates[0], fallbacks: candidates.slice(1) };
  }
  return target;
}
