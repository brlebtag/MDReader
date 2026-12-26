const SHORTCUTS: [string, string][] = [
  ["Abrir arquivos", "Ctrl+O"],
  ["Recarregar o arquivo", "F5"],
  ["Aumentar e diminuir zoom", "Ctrl++ e Ctrl+-, ou Ctrl+roda do mouse"],
  ["Zoom de 100%", "Ctrl+0"],
  ["Largura confortável, larga e total", "Ctrl+1, Ctrl+2 e Ctrl+3"],
  ["Largura livre", "Arrastar a margem do texto"],
  ["Tela cheia", "F11 (Esc sai)"],
  ["Próxima aba e aba anterior", "Ctrl+Tab e Ctrl+Shift+Tab"],
  ["Fechar aba", "Ctrl+W ou botão do meio"],
  ["Abrir link .md em nova aba", "Ctrl+clique ou botão do meio"],
  ["Voltar ao documento anterior", "Alt+←"],
  ["Esta ajuda", "F1"],
];

export const PROJECT_URL = "https://github.com/brlebtag/MDReader";

function text<K extends keyof HTMLElementTagNameMap>(tag: K, content: string) {
  const el = document.createElement(tag);
  el.textContent = content;
  return el;
}

function showDialog(title: string, ...content: HTMLElement[]) {
  const dialog = document.createElement("dialog");
  const heading = text("h2", title);
  heading.id = "dialog-title";
  dialog.setAttribute("aria-labelledby", heading.id);
  const close = text("button", "Fechar");
  close.onclick = () => dialog.close();
  dialog.append(heading, ...content, close);
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  close.focus();
}

export function showShortcuts() {
  const table = document.createElement("table");
  for (const [action, keys] of SHORTCUTS) {
    const row = table.insertRow();
    row.append(text("th", action), text("td", keys));
  }
  showDialog("Atalhos", table);
}

export function showAbout(version: string) {
  showDialog(
    "MDReader",
    text("p", `Versão ${version}`),
    text("p", "Leitor de Markdown com zoom e largura ajustáveis."),
    text("p", "Software livre, sob a licença MIT."),
  );
}
