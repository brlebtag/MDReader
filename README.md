# MDReader

Leitor de Markdown para Windows, macOS e Linux, com zoom e largura ajustáveis. Tauri 2 + TypeScript.

## Desenvolvimento

Requer Node.js, Rust e os [pré-requisitos do Tauri](https://tauri.app/start/prerequisites/).

```
npm install
npm run tauri dev     # app com recarga automática
npm run dev           # só a interface, no navegador
npm test              # testes da interface
npm run tauri build   # instalador
```

## Atalhos

No macOS, use Cmd no lugar de Ctrl.

| Ação | Atalho |
|---|---|
| Abrir arquivos | Ctrl+O |
| Zoom | Ctrl + / Ctrl - / Ctrl+scroll |
| Zoom de 100% | Ctrl+0 |
| Largura confortável, larga, total | Ctrl+1, Ctrl+2, Ctrl+3 |
| Largura livre | Arrastar a margem do texto |
| Próxima aba, aba anterior | Ctrl+Tab, Ctrl+Shift+Tab |
| Fechar aba | Ctrl+W ou botão do meio |
| Abrir link `.md` em nova aba | Ctrl+clique ou botão do meio |
| Tela cheia | F11 (Esc sai) |
| Recarregar o arquivo | F5 |
| Voltar ao documento anterior | Alt+← |
| Lista de atalhos | F1 |

## Licença

[MIT](LICENSE)
