# Josué AE MCP

Controle o **Adobe After Effects** pelo **Codex** ou pelo **Claude Code**, em linguagem natural: criar comps, camadas, textos, shapes, keyframes, expressões, efeitos, máscaras, importar footage, renderizar e conferir frames.

Uma extensão invisível (Josué AE Bridge) sobe junto com o After e conversa com o servidor MCP só dentro do seu computador (`127.0.0.1`, com um token gerado na sua máquina).

## Precisa de

- After Effects 2022 ou mais novo
- [Node.js](https://nodejs.org) 22 ou mais novo
- Codex (app, CLI ou IDE) e/ou Claude Code
- macOS ou Windows. **Testado só no macOS**; o instalador tem suporte a Windows, mas ainda não foi testado lá.

## Instalar

```bash
git clone https://github.com/ojosuevfx/josue-ae-mcp.git
cd josue-ae-mcp
node install.mjs
```

Deixe a pasta num lugar definitivo: o Codex e o Claude apontam para ela.

O instalador baixa as dependências, copia a extensão, liga o modo de extensões não assinadas da Adobe (`PlayerDebugMode`, que vale para todas as extensões CEP do seu usuário) e registra o MCP no Codex e no Claude Code, se existirem.

Só um deles: `node install.mjs --codex` ou `node install.mjs --claude`. Só a extensão: `node install.mjs --so-extensao`.

Depois, **feche e abra o After Effects** e reinicie o Codex/Claude.

## Codex à mão

Se preferir, coloque isto em `~/.codex/config.toml` (no Windows, `%USERPROFILE%\.codex\config.toml`), com os caminhos da sua máquina:

```toml
[mcp_servers.josue-after-effects]
command = "node"
args = ["/CAMINHO/josue-ae-mcp/server/dist/index.js"]
startup_timeout_sec = 30
tool_timeout_sec = 660
```

Se o app do Codex não achar o `node`, troque pelo caminho completo (`which node`). O `tool_timeout_sec` alto evita que o Codex desista no meio de um render.

## Testar

Com o After aberto, peça:

> Veja o status da ponte do After e me diga quais comps existem no projeto.

> Cria uma comp 1080x1920 de 5 segundos com o texto "Olá" entrando com escala e me mostra um frame.

## Se não conectar

1. No After, abra **Janela > Extensões > Josué AE Bridge**. O ponto deve estar verde.
2. Clique em **Recarregar ponte**.
3. Em Preferências > Scripts e expressões, ligue "Permitir que scripts gravem arquivos e acessem a rede".
4. Feche janelas de aviso abertas no After: elas travam qualquer script.

O log fica em `~/.josue-ae-bridge/bridge.log`.

## Cuidado

O MCP pode criar, alterar e **apagar** coisas no projeto, além de rodar scripts no After. Salve antes. Para deixar só em leitura, defina a variável `AE_MCP_READONLY=1` no registro do servidor (no Codex, `env = { AE_MCP_READONLY = "1" }`).

## Desinstalar

Apague a pasta `com.josue.aebridge` em `~/Library/Application Support/Adobe/CEP/extensions` (Windows: `%APPDATA%\Adobe\CEP\extensions`), a pasta `~/.josue-ae-bridge` e o bloco `josue-after-effects` da configuração do Codex/Claude.

## Créditos

O runtime é baseado em [kumoproductions/mcp-aftereffects](https://github.com/kumoproductions/mcp-aftereffects) (MIT, © 2026 kumo.productions, Inc.), com passagem pelo pacote `fnf-after-effects-mcp`. Veja [server/LICENSE](server/LICENSE) e [server/UPSTREAM.md](server/UPSTREAM.md). `panel/lib/CSInterface.js` é da Adobe, sob a licença dela.
