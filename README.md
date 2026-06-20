# EscaliAI

Quadro branco visual **100% local e offline** (inspirado no Excalidraw) com um
**servidor MCP interno** que permite ao Claude Code criar, ler e editar diagramas de
arquitetura — e usá-los como fonte da verdade para estruturar projetos de código.

```
Claude Code ⇄ stdio ⇄ apps/mcp ⇄ HTTP 127.0.0.1 (Bearer interno) ⇄ apps/server
                                                                       ⇅ WebSocket
                                                                navegador (apps/web)
                                                                       ⇅
                                      data/projects/<slug>/scene.excalidraw + SQLite
```

Nenhum dado sai da sua máquina: o server escuta apenas `127.0.0.1` e não há nenhuma
chamada externa em runtime.

## Requisitos

- Windows com **Node.js ≥ 20** (https://nodejs.org/)
- **Claude Code** instalado (o CLI `claude` no PATH é usado para registrar o MCP automaticamente)

## Instalação rápida (Windows)

1. Clone (ou baixe o ZIP de) este repositório:

   ```
   git clone <URL-DO-REPOSITORIO> escaliai
   cd escaliai
   ```

2. Dê **dois cliques em `INSTALAR.bat`**. Ele faz tudo de uma vez:
   - instala a skill **`arquiteto-de-projetos`** em `~/.claude/skills/` (vale para todos os projetos);
   - instala as dependências, compila e gera o `.env` com segredos aleatórios;
   - registra o servidor MCP `escaliai` no Claude Code;
   - abre o EscaliAI no navegador.

> Depois da instalação, **reinicie a sessão do Claude Code** para a skill aparecer
> (confirme com `/skills`). No dia a dia, use o **`run.bat`** para reabrir o app.

Os passos abaixo detalham o que o instalador faz por baixo dos panos (e como rodar
cada etapa manualmente, se preferir).

## Passo a passo

### 1. Primeira execução

Dê dois cliques em **`firstrun.bat`** (ou rode no terminal). Ele:

1. Verifica o Node.js;
2. Instala as dependências (`npm install`);
3. Compila tudo (`npm run build`);
4. Gera o `.env` com segredos aleatórios (`PORT`, `SESSION_SECRET`, `MCP_INTERNAL_TOKEN`);
5. Cria o banco SQLite em `data/`;
6. Registra o servidor MCP `escaliai` no Claude Code (`claude mcp add ...`);
7. Chama o `run.bat`.

### 2. Uso diário

Dê dois cliques em **`run.bat`**: ele abre o server em uma janela própria
("EscaliAI Server") e abre o navegador em `http://localhost:4818`.
Para parar, feche a janela do server.

### 3. Primeiro acesso no navegador

1. A primeira visita redireciona para **/setup**: defina nome e senha (mínimo 8 caracteres).
2. Faça login. A sessão fica em um cookie `escaliai_session` **httpOnly** (7 dias).
3. Crie um projeto na sidebar e desenhe à vontade — tudo é salvo automaticamente.

### 4. Conectar o Claude Code

Se o `firstrun.bat` registrou o MCP automaticamente, basta abrir o Claude Code.
Caso contrário, registre manualmente:

```
claude mcp add --transport stdio escaliai --scope user -- node "C:\caminho\completo\apps\mcp\dist\index.js"
```

ou adicione ao `.mcp.json` do seu projeto (escape as barras invertidas):

```json
{ "mcpServers": { "escaliai": { "type": "stdio", "command": "node", "args": ["C:\\caminho\\completo\\apps\\mcp\\dist\\index.js"] } } }
```

> O `run.bat` precisa estar rodando: o processo MCP conversa com o server local.

### 5. Fluxo diagram-first (planejar → codar)

1. Peça ao Claude Code: *"Crie no EscaliAI um diagrama de arquitetura para uma loja
   virtual com frontend React, API Express e PostgreSQL"* → ele chama `create_diagram`
   e o desenho **aparece ao vivo** no canvas.
2. Ajuste o diagrama visualmente no navegador (mover, renomear, adicionar formas).
3. Abra o painel **Blueprint** (topbar) e clique em **"Copiar prompt de scaffolding"**.
4. Cole o prompt no Claude Code: ele lê `get_conventions` + `get_blueprint`, propõe a
   árvore de pastas e gera o projeto real.

### Fluxo inverso (documentação viva)

Peça ao Claude Code para analisar um repositório existente e desenhar/atualizar o
diagrama via `create_diagram` / `add_nodes` / `connect_nodes`. O canvas vira o mapa
visual do código.

## Tools MCP disponíveis

`list_projects`, `create_project`, `create_diagram`, `get_blueprint`, `add_nodes`,
`connect_nodes`, `update_node`, `remove_elements`, `add_note`, `read_scene`,
`export_image`, `get_conventions`.

## Estrutura

```
escaliai/
├─ firstrun.bat / run.bat
├─ .env                  ← gerado pelo firstrun (NUNCA commitar)
├─ CONVENTIONS.md        ← regras blueprint → projeto
├─ scripts/              ← init-db, gen-env, smoke tests
├─ packages/shared/      ← tipos + conversor spec→elementos + auto-layout + blueprint
├─ apps/web/             ← React + Excalidraw
├─ apps/server/          ← Express + REST + WebSocket + SQLite (porta 4818)
├─ apps/mcp/             ← servidor MCP (stdio)
└─ data/                 ← runtime: escaliai.db + projects/<slug>/
```

## Segurança (resumo)

- Sessão: cookie `escaliai_session` httpOnly + SameSite=Strict; no banco só fica o
  SHA-256 do token. Anti-CSRF por verificação de `Origin` nas requisições mutantes.
- MCP: rotas `/api/mcp/*` exigem `Authorization: Bearer <MCP_INTERNAL_TOKEN>` e
  conexão vinda de `127.0.0.1`.
- `ALLOW_LAN=false` (padrão) mantém o server escutando só em `127.0.0.1`.

## Licença

Distribuído sob a licença **MIT** — veja o arquivo [`LICENSE`](LICENSE). Você pode
usar, modificar e redistribuir livremente.
