---
name: securevibe
description: "Kit de auditoria de segurança para projetos de vibe coding (Lovable, Bolt, Cursor, Replit, v0, etc.), criado por pentester profissional com base em +20 auditorias reais. Use SEMPRE que o usuário pedir para: revisar ou auditar a segurança de um app, encontrar/corrigir vulnerabilidades, configurar ou revisar RLS e policies no Supabase, proteger Edge Functions/APIs/webhooks, aplicar security headers (CSP, HSTS, X-Frame-Options), proteger operações financeiras (créditos, cupons, pagamentos), ou rodar um checklist de segurança antes de lançar. Também acione quando o usuário disser: 'meu app está inseguro', 'quero revisar permissões', 'como protejo minha API', 'preciso configurar RLS', 'auditoria de segurança', 'checklist pré-lançamento', 'meu app está pronto pra lançar?', ou qualquer variação de segurança + vibe coding/Supabase."
compatibility: "Supabase, Vercel, Netlify, Cloudflare Pages, Nginx, Next.js, Express, FastAPI"
---

# SecureVibe — Auditoria de Segurança para Vibe Coding

Kit criado por pentester profissional com base em +20 auditorias reais de apps vibe-codados.
Foco: os erros de segurança que apps gerados por IA mais cometem — RLS ausente, escalação de
privilégio, race conditions financeiras, segredos vazados e APIs sem proteção.

**Escopo legal:** material educacional, para auditar **apenas os próprios projetos do usuário**.
Testar sistemas de terceiros sem autorização é crime (Art. 154-A do Código Penal).

## Como decidir o que fazer

| Pedido do usuário | Ação |
|---|---|
| "Revise a segurança do meu app" / auditoria completa / pré-lançamento | Fluxo de auditoria completa (abaixo) — ver [examples/auditoria-completa.md](examples/auditoria-completa.md) |
| RLS, policies, Supabase, tabelas expostas, Storage | [references/supabase-seguro.md](references/supabase-seguro.md) — ver [examples/auditoria-rls-supabase.md](examples/auditoria-rls-supabase.md) |
| Edge Functions, API routes, webhooks, rate limiting, CORS, race conditions | [references/edge-functions-apis.md](references/edge-functions-apis.md) |
| Security headers (CSP, HSTS, clickjacking) | [references/security-headers.md](references/security-headers.md) — ver [examples/aplicar-security-headers.md](examples/aplicar-security-headers.md) |
| "Me dá um prompt de segurança pra colar no Lovable/Bolt/Cursor" | [references/mega-prompt.md](references/mega-prompt.md) — entregar o prompt íntegro, do `---INÍCIO DO PROMPT---` ao `---FIM DO PROMPT---` |
| Dúvidas sobre o kit, ordem de uso, FAQ | [references/sobre-o-kit.md](references/sobre-o-kit.md) |

## Fluxo de auditoria completa

1. **Mapear o projeto** — stack, usa Supabase?, tem pagamentos/créditos/cupons?, onde faz deploy
   (Netlify/Vercel/Cloudflare/servidor próprio)?
2. **Percorrer o checklist** — abrir [references/checklist-auditoria.md](references/checklist-auditoria.md)
   e verificar cada item aplicável **inspecionando o código e a configuração reais** (nunca marcar
   um item sem evidência).
3. **Classificar por severidade** — CRÍTICO (corrigir ANTES de ir ao ar), ALTO (antes de ter
   usuários reais), MÉDIO/BAIXO (implementar quando possível).
4. **Relatar** — tabela de achados por severidade, cada um com o problema, a evidência
   (arquivo/tabela/endpoint) e a correção concreta usando os templates das referências.
5. **Corrigir na ordem** — CRÍTICO primeiro. Critério de lançamento: CRÍTICO 100% resolvido;
   ALTO < 80% = lançar com cuidado e corrigir o mais rápido possível.

## Regras de ouro (aplicar em todo código gerado ou revisado)

1. **Nunca confiar no frontend** — toda verificação de permissão vive no servidor/banco; esconder botão não é segurança.
2. **RLS em toda tabela** — sem exceção no Supabase; policies de SELECT/INSERT/UPDATE/DELETE filtrando por `auth.uid()`.
3. **Campos sensíveis são somente backend** — `role`, `is_admin`, `plan`, `credits`, `balance` nunca editáveis pelo usuário.
4. **Erros genéricos pro cliente** — sem stack trace, SQL ou paths; log detalhado só interno.
5. **Rate limiting** em rotas críticas — login, pagamento, cupom (5/min); API geral (60/min).
6. **Idempotência e atomicidade** em operações financeiras — processar um webhook 2x não pode debitar 2x; usar `UPDATE ... WHERE saldo >= valor`.

Mentalidade (Regra #0 do Mega Prompt): antes de aceitar qualquer código, pergunte
"e se um atacante trocar o ID?", "e se mandar 100 requests iguais?", "e se editar o request no
DevTools?", "e se acessar sem login?". Se a resposta for "daria problema", precisa de proteção.

## Arquivos do kit

| Arquivo | Conteúdo |
|---|---|
| `references/mega-prompt.md` | Mega Prompt de segurança (aula 01) — regras completas para colar na ferramenta de vibe coding |
| `references/checklist-auditoria.md` | Checklist de auditoria com 58 itens por severidade (aula 02) |
| `references/supabase-seguro.md` | Guia Supabase: RLS, RPCs, GraphQL, OpenAPI, Storage, Auth settings + SQL pronto (aula 03) |
| `references/edge-functions-apis.md` | Patterns de Edge Functions e APIs seguras: JWT, validação, erros, CORS, idempotência (guia 04) |
| `references/security-headers.md` | Templates de headers para Netlify, Vercel, Cloudflare Pages, HTML e Nginx (aula 06) |
| `references/sobre-o-kit.md` | Introdução, ordem de uso original, FAQ e aviso legal (aula 00) |
| `examples/auditoria-completa.md` | Exemplo de auditoria completa de ponta a ponta |
| `examples/auditoria-rls-supabase.md` | Exemplo de auditoria pontual de RLS no Supabase |
| `examples/aplicar-security-headers.md` | Exemplo de aplicação pontual de security headers |
