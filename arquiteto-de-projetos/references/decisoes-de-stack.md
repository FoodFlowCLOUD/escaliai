# Decisões de stack — matrizes por tipo de projeto

Sumário: matrizes de decisão (prós, contras, "quando usar") para escolher linguagem,
framework e banco. Use na **Fase 2**. Sempre proponha 2–3 candidatas e exponha o trade-off.
Não fixe versões exatas — quando precisar citar uma, marque "verificar versão atual".

## Critérios de desempate (nesta ordem)

Quando duas opções parecem equivalentes, decida por:

1. **Experiência do time** — a stack que o time já domina entrega mais rápido e com menos bugs.
2. **Maturidade do ecossistema** — bibliotecas, documentação e respostas para problemas comuns.
3. **Facilidade de contratação** — conseguir mais pessoas para manter no futuro.
4. **Custo de hospedagem/operação** — quanto custa rodar em produção na escala esperada.
5. **Hype** — só desempata se todo o resto empatar. Nunca é o primeiro critério.

## App web full-stack

| Stack | Prós | Contras | Quando usar |
|---|---|---|---|
| **TypeScript + Next.js** | SSR/SSG, um só idioma no front e back, ecossistema enorme, deploy fácil (Vercel/Node) | Acoplamento ao modelo de rotas do framework, churn de versões | Produto web moderno, SEO importa, time JS |
| **TypeScript + Remix** | Foco em web standards, ótimo manejo de formulários e data loading | Comunidade menor que Next | App centrado em formulários/dados, progressive enhancement |
| **Python + Django** | "Batteries included" (ORM, admin, auth), maturidade altíssima | Front desacoplado exige SPA à parte, menos "real-time" | CRUD robusto, painel administrativo, time Python |
| **PHP + Laravel** | Produtividade alta, hospedagem barata e onipresente, ecossistema maduro | Imagem datada (injusta), menos comum em times "novos" | MVP rápido e barato, equipe PHP, orçamento enxuto |

## API / back-end

| Stack | Prós | Contras | Quando usar |
|---|---|---|---|
| **Node + Fastify** | Leve, rápido, schema/validação first-class | Você monta a arquitetura (pouca opinião) | APIs JSON enxutas, time JS, baixa latência |
| **Node + NestJS** | Estrutura opinativa (DI, módulos), bom para times grandes | Mais boilerplate, curva inicial | Back-end grande e estruturado, muitos devs |
| **Python + FastAPI** | Tipagem + validação (pydantic), async, docs automáticas | Ecossistema async ainda amadurecendo | APIs, integração com dados/ML, time Python |
| **Go + chi/Gin** | Binário único, concorrência barata, baixo consumo | Verboso, menos "açúcar" | Serviços de alta vazão, infra/CLI, baixo custo de runtime |
| **Java/Kotlin + Spring** | Robusto, enterprise, ecossistema gigantesco | Pesado, boot mais lento, verboso | Corporativo, integrações legadas, times grandes |
| **C# + .NET** | Performance excelente, tooling de primeira, multiplataforma | Cultura historicamente Microsoft | Times .NET, back-ends performáticos, Azure |

## CLI e ferramentas de linha de comando

| Stack | Prós | Contras | Quando usar |
|---|---|---|---|
| **Go** | Binário único multiplataforma, sem runtime, startup instantâneo | GC pode importar em casos extremos | Distribuir uma ferramenta self-contained |
| **Rust** | Performance máxima, sem GC, binário pequeno e seguro | Curva de aprendizado, compilação mais lenta | Ferramenta crítica em performance/segurança |
| **Node** | Prototipagem rápida, npm | Exige Node instalado, startup mais lento | CLI interna de um time já JS |

## Dados / ML

| Stack | Prós | Contras | Quando usar |
|---|---|---|---|
| **Python (FastAPI + pandas/PyTorch)** | Ecossistema de dados/ML imbatível, notebooks, libs | Performance de runtime menor; empacotamento de modelos | Qualquer coisa de dados, ML, ETL, inferência |

## Mobile

| Stack | Prós | Contras | Quando usar |
|---|---|---|---|
| **React Native / Expo** | Um código para iOS+Android, time JS, OTA updates | Pontes nativas em casos avançados | App multiplataforma, time web, time-to-market |
| **Flutter** | UI consistente e fluida, ótima performance | Dart é uma linguagem a mais para o time | UI rica e custom, animações, multiplataforma |
| **Nativo (Swift / Kotlin)** | Acesso total à plataforma, melhor desempenho | Dois times/código | App que depende fortemente de recursos nativos |

## Desktop / local-first

| Stack | Prós | Contras | Quando usar |
|---|---|---|---|
| **Tauri** | Binário pequeno, usa o webview do SO, back-end Rust | Webview varia por SO, ecossistema mais novo | App desktop leve, local-first, segurança |
| **Electron** | Maduro, Chromium embutido (render previsível), enorme ecossistema | Binário grande, consumo de RAM alto | App desktop complexo, paridade visual entre SOs |

## Bancos de dados

- **PostgreSQL — padrão sensato.** Relacional, robusto, transacional, JSONB quando precisar de
  flexibilidade, extensões (PostGIS, pgvector). Comece por aqui na dúvida.
- **SQLite — apps locais e embarcados.** Zero servidor, um arquivo, ótimo para desktop/local-first,
  CLIs e protótipos. Não para alta concorrência de escrita multiusuário.
- **Redis — quando há necessidade real** de cache, sessões, filas leves ou rate limiting. Não use
  como banco primário.
- **NoSQL (Mongo/Dynamo) — quando o modelo é realmente documento/chave-valor** e a escala horizontal
  é requisito explícito. Não adote "por flexibilidade" antes de provar que o relacional não serve.

Regra: **PostgreSQL até provar o contrário.** Adicionar Redis/NoSQL é uma decisão com trade-off
(mais peças para operar), que merece um ADR próprio.
