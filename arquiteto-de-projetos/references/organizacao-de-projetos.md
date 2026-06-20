# Organização de projetos — padrões de pastas

Sumário: convenções de estrutura de pastas por tipo de projeto. Use na **Fase 5**, ao propor a
árvore. Regra-mãe: **o README da raiz sempre descreve a estrutura de pastas do repositório.**

## Convenções gerais

- Nomes de pastas **curtos e em minúsculas** (kebab-case quando precisar de duas palavras).
- Na **raiz**, sempre: `README.md`, `LICENSE`, `.gitignore`, `.editorconfig`.
- Código em `src/`, testes em `tests/` (ou colocados ao lado do código, conforme a convenção da
  linguagem — ex.: Go usa `_test.go` ao lado).
- Scripts de automação em `scripts/`; ferramentas de build/dev em `tools/`.
- Documentação em `docs/`, com `docs/adr/` para os ADRs e `docs/assets/` para imagens (o PNG do diagrama).

## Estrutura `docs/`

```
docs/
├─ ARCHITECTURE.md
├─ Arquitetura-<Projeto>.pdf      ← entregável executivo (gerado)
├─ adr/
│  ├─ 0001-escolha-da-linguagem.md
│  └─ 0002-banco-de-dados.md
└─ assets/
   ├─ contexto.png
   └─ conteineres.png
```

## Repositório simples (um app)

Use quando há **um único deployable** (uma API, um app web, uma CLI).

```
meu-projeto/
├─ README.md
├─ LICENSE
├─ .gitignore
├─ .editorconfig
├─ src/
├─ tests/
├─ scripts/
└─ docs/
   ├─ ARCHITECTURE.md
   └─ adr/
```

## Monorepo (vários deployables / pacotes compartilhados)

Use quando o blueprint tem **vários contêineres** que compartilham código (ex.: web + API + libs).
`apps/` para os deployables, `packages/` para o código compartilhado.

```
meu-sistema/
├─ README.md
├─ .gitignore
├─ .editorconfig
├─ package.json            ← workspaces (ou go.work, pnpm-workspace.yaml, etc.)
├─ apps/
│  ├─ web/                 ← nó `ui` do blueprint
│  ├─ api/                 ← nó `service`
│  └─ worker/              ← nó `service`
├─ packages/
│  ├─ shared/              ← tipos/contratos compartilhados
│  └─ integrations/        ← clientes de sistemas `external`
└─ docs/
   ├─ ARCHITECTURE.md
   └─ adr/
```

## Do blueprint para a árvore

Traduza cada nó do `get_blueprint` numa pasta, seguindo o tipo:

| Tipo de nó | Onde vira pasta |
|---|---|
| `ui` | `apps/<id>/` (repo simples: a raiz é o próprio app) |
| `service` | `apps/<id>/` |
| `db` | serviço no `docker-compose.yml` + `migrations/` |
| `queue` | serviço no `docker-compose.yml` + `packages/queue/` (se houver código) |
| `external` | `packages/integrations/<id>/` (cliente tipado) |
| `note` | item no `TODO.md` da raiz |

Cada **conexão (edge)** do blueprint vira um contrato — documente em `contracts/<from>-<to>.md`
(protocolo, rotas, payload). Isso mantém diagrama e código contando a mesma história.

## Sempre incluir no projeto gerado

- `README.md` descrevendo o projeto **e a estrutura de pastas**.
- `.gitignore` e `.editorconfig`.
- `docs/ARCHITECTURE.md` com o PNG do diagrama embutido.
- `docs/adr/` com os ADRs das decisões.
- Scripts npm/make padrão do ecossistema (`dev`, `build`, `test`).
- `docker-compose.yml` quando houver `db`/`queue`.
