# Diagramas no EscaliAI — C4 → spec do create_diagram

Sumário: como traduzir os níveis do modelo C4 em chamadas `create_diagram`, com dois exemplos
completos de spec JSON, as convenções de cor/forma por tipo de nó e o limite de nós por diagrama.
Use na **Fase 3**.

## Tools do EscaliAI (use exatamente estas)

`list_projects`, `create_project`, `create_diagram`, `get_blueprint`, `add_nodes`,
`connect_nodes`, `update_node`, `remove_elements`, `add_note`, `read_scene`, `export_image`,
`get_conventions`. Não invente outras.

## Nível C4 → kind / spec

O EscaliAI desenha qualquer grafo de nós e conexões. Mapeie os dois primeiros níveis do C4
(os que mais importam no planejamento) assim:

| Nível C4 | O que mostra | `kind` | Tipos de nó típicos |
|---|---|---|---|
| **1. Contexto** | O sistema, seus usuários e os sistemas externos com que conversa | `architecture` | `external` (atores e sistemas externos), um `service`/`ui` central representando "o sistema" |
| **2. Contêineres** | As partes executáveis: front, APIs, bancos, filas, workers | `architecture` | `ui`, `service`, `db`, `queue`, `external` |
| **3. Componentes** | Internos de um contêiner (opcional, raramente no planejamento inicial) | `architecture` | `service`, `db` |

Comece pequeno: **um diagrama de Contexto + um de Contêineres** já dão a fonte da verdade.
Componentes só quando um contêiner for complexo o bastante para justificar.

## Convenções de cor/forma por tipo de nó

| `type` | Forma/cor no EscaliAI | Use para |
|---|---|---|
| `ui` | retângulo azul | front-end, app web/mobile, páginas |
| `service` | retângulo arredondado verde | APIs, back-ends, workers, "o sistema" |
| `db` | elipse roxa | bancos relacionais/NoSQL, armazenamento |
| `queue` | losango laranja | filas, brokers de eventos, streams |
| `external` | retângulo tracejado cinza | atores, gateways de pagamento, APIs de terceiros |
| `note` | post-it amarelo (via `add_note`) | riscos, pendências, decisões de escopo |

Regras visuais:

- **Toda `edge` recebe um `label` com o protocolo:** `REST/JSON`, `SQL`, `gRPC`, `eventos`,
  `HTTPS`, `WebSocket`. Conexões assíncronas/externas usam `style: "dashed"`.
- Use `layer` para organizar verticalmente (0 = topo): usuários/`ui` na 0, APIs na 1, dados na 2.
- Agrupe partes relacionadas com `groups` (vira um frame/domínio no canvas).
- Anote **riscos e pendências** com `add_note` (ex.: "MVP: sem fila ainda", "risco: dependência de API externa instável").

## Limite de nós

Máximo de **~12 nós por diagrama**. Diagramas maiores ficam ilegíveis. Se passar disso:

- Divida por nível C4 (Contexto à parte dos Contêineres).
- Ou crie projetos/diagramas separados por subsistema (ex.: "checkout", "catálogo").

## Exemplo 1 — Diagrama de Contexto (spec completa)

Sistema de finanças pessoais. Mostra o sistema, o usuário e os sistemas externos.

```json
{
  "kind": "architecture",
  "title": "Finanças Pessoais — Contexto",
  "nodes": [
    { "id": "user",    "label": "Usuário",            "type": "external", "layer": 0 },
    { "id": "sistema", "label": "App Finanças Pessoais", "type": "service", "layer": 1 },
    { "id": "openbank","label": "Open Banking (agregador)", "type": "external", "layer": 2 },
    { "id": "email",   "label": "Serviço de E-mail",   "type": "external", "layer": 2 }
  ],
  "edges": [
    { "from": "user",    "to": "sistema",  "label": "usa (HTTPS)" },
    { "from": "sistema", "to": "openbank", "label": "importa transações (REST)", "style": "dashed" },
    { "from": "sistema", "to": "email",    "label": "envia alertas (SMTP/API)", "style": "dashed" }
  ],
  "notes": [
    { "text": "Risco: Open Banking exige certificação — validar prazo", "near": "openbank" }
  ]
}
```

## Exemplo 2 — Diagrama de Contêineres (spec completa)

Mesma aplicação, agora detalhando as partes executáveis.

```json
{
  "kind": "architecture",
  "title": "Finanças Pessoais — Contêineres",
  "nodes": [
    { "id": "web",     "label": "Web App (React)",      "type": "ui",       "layer": 0 },
    { "id": "mobile",  "label": "App Mobile (Expo)",    "type": "ui",       "layer": 0 },
    { "id": "api",     "label": "API (FastAPI)",        "type": "service",  "layer": 1 },
    { "id": "worker",  "label": "Worker de Importação", "type": "service",  "layer": 1 },
    { "id": "db",      "label": "PostgreSQL",           "type": "db",       "layer": 2 },
    { "id": "fila",    "label": "Fila (Redis)",         "type": "queue",    "layer": 2 },
    { "id": "openbank","label": "Open Banking",         "type": "external", "layer": 2 }
  ],
  "edges": [
    { "from": "web",    "to": "api",     "label": "REST/JSON" },
    { "from": "mobile", "to": "api",     "label": "REST/JSON" },
    { "from": "api",    "to": "db",      "label": "SQL" },
    { "from": "api",    "to": "fila",    "label": "enfileira jobs" },
    { "from": "worker", "to": "fila",    "label": "consome jobs" },
    { "from": "worker", "to": "openbank","label": "importa (REST)", "style": "dashed" },
    { "from": "worker", "to": "db",      "label": "SQL" }
  ],
  "groups": [
    { "label": "Back-end", "nodeIds": ["api", "worker", "db", "fila"] }
  ],
  "notes": [
    { "text": "MVP pode começar sem worker/fila — importação síncrona", "near": "worker" }
  ]
}
```

## Fluxo recomendado na Fase 3

1. `create_project({ name, description })`.
2. `create_diagram` com a spec do **Contexto**.
3. `create_diagram` (ou novo projeto) com a spec dos **Contêineres**.
4. Use `add_note` para registrar riscos que surgirem na conversa.
5. Peça ao usuário para revisar/ajustar no canvas.
6. `get_blueprint({ project })` para confirmar o desenho final como fonte da verdade.
7. Na Fase 4, `export_image({ project, format: "png" })` para embutir no `ARCHITECTURE.md`.
