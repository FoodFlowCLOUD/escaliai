# CONVENTIONS.md — do blueprint ao projeto de código

Este arquivo define **como um agente (Claude Code) deve transformar o blueprint de um
diagrama do EscaliAI em uma estrutura real de pastas e código**. Ele é exposto pela
tool MCP `get_conventions` e deve ser lido **antes** de gerar qualquer arquivo.

## Fluxo obrigatório

1. `get_conventions()` — ler estas regras.
2. `get_blueprint({ project })` — obter componentes, conexões, grupos e notas do diagrama.
3. Propor a **árvore de pastas** derivada do blueprint (sem criar nada ainda).
4. **Confirmar com o usuário.**
5. Gerar o código seguindo o mapeamento abaixo.
6. `export_image({ project, format: "png" })` e incluir o PNG no README do projeto gerado.

## Mapeamento componente → código

| Tipo do nó | O que gerar |
|---|---|
| `ui` | `apps/<id>/` com Vite + React + TypeScript (`npm create vite` equivalente), página inicial placeholder e proxy para os services consumidos |
| `service` | `apps/<id>/` com Express (ou Fastify) + TypeScript, `Dockerfile`, rota `GET /health` e um router por conexão de entrada |
| `db` | serviço no `docker-compose.yml` (PostgreSQL por padrão; respeitar o label se indicar outro banco) + pasta `migrations/` com uma migração inicial |
| `queue` | serviço Redis (ou RabbitMQ se o label indicar) no `docker-compose.yml` + `packages/queue/` com produtor/consumidor tipados |
| `external` | `packages/integrations/<id>/` com um cliente HTTP tipado, variáveis de ambiente documentadas e mock para testes |
| `note` | item correspondente no `TODO.md` na raiz do projeto gerado |

- O `<id>` do nó (ex.: `api`, `web`) vira o nome da pasta — sempre kebab-case.
- O `label` vira o nome legível usado em READMEs e `package.json#description`.
- `groups` (frames) viram **agrupamento lógico**: documente cada grupo como um "domínio"
  no README e prefira um workspace/pasta por grupo quando fizer sentido.

## Conexões (edges) → contratos

Toda `edge` do blueprint vira um **contrato explícito**:

- Criar `contracts/<from>-<to>.md` descrevendo: protocolo (do label da seta, ex.
  `REST/JSON`, `SQL`, `HTTPS`), rotas/operações previstas, formato de payload e
  responsável por cada lado.
- Se `from` é `ui` e `to` é `service`: gerar também os tipos compartilhados de
  request/response em `packages/shared/`.
- Se `to` é `db`: a pasta `migrations/` do banco deve refletir as entidades citadas.
- Edges `dashed` indicam integração externa/assíncrona — documentar timeout e retry.

## Todo projeto gerado inclui

- `README.md` com: descrição, **o PNG exportado do diagrama**, árvore de pastas e
  instruções de execução.
- `.editorconfig` e `.gitignore` (node_modules, dist, .env).
- `docker-compose.yml` quando houver `db`/`queue`.
- Scripts npm padrão: `dev`, `build`, `test`, `lint`.
- TypeScript estrito em todos os pacotes (`"strict": true`).
- Monorepo com npm workspaces quando houver mais de um componente.

## Regras gerais

- Nunca inventar componentes que não estão no blueprint; se algo parecer faltar,
  perguntar ao usuário ou registrar no `TODO.md`.
- As `notes` do diagrama têm prioridade: tratam de decisões de escopo (ex.
  "MVP: sem fila por enquanto") e **vencem** qualquer suposição.
- Manter o diagrama como fonte da verdade: ao alterar a arquitetura no código,
  atualizar o diagrama via MCP (`add_nodes`, `connect_nodes`, `update_node`).
