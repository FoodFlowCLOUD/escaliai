# Exemplo — Auditoria completa antes do lançamento

**Pedido do usuário:**

> "Fiz um SaaS de agendamento no Lovable (Supabase + Netlify, pagamentos via Stripe).
> Quero lançar semana que vem — revisa a segurança pra mim?"

## Passo 1 — Mapear o projeto

Antes de abrir o checklist, levantar:

- **Stack:** React (gerado pelo Lovable) + Supabase (auth, banco, Edge Functions) + Netlify (deploy)
- **Dados sensíveis:** perfis de clientes, agendamentos, pagamentos (Stripe via webhook)
- **Tabelas:** `profiles`, `appointments`, `services`, `plan_configs`, `coupons`
- **Rotas críticas:** login, checkout, aplicação de cupom, webhook do Stripe

Isso define quais seções do [checklist](../references/checklist-auditoria.md) se aplicam
(todas, neste caso — o projeto tem Supabase E pagamentos E deploy em Netlify).

## Passo 2 — Percorrer o checklist com evidência

Verificar cada item **no código e na configuração reais** — nunca marcar de memória. Exemplos de
verificações feitas neste projeto:

- RLS: conferir tabela por tabela no Dashboard (Table Editor) — `appointments` estava **RLS disabled**
- Policies: ler o SQL das migrations — `profiles` tinha UPDATE sem `WITH CHECK` (usuário podia editar o próprio `plan`)
- Secrets: buscar `sk_`, `secret`, `password` no bundle JS — chave secreta do Stripe achada no frontend
- Webhook: ler a Edge Function do Stripe — não validava assinatura HMAC
- Headers: site em produção sem nenhum header de segurança (checado em securityheaders.com)

## Passo 3 — Classificar por severidade

| Severidade | Achado | Evidência | Correção |
|---|---|---|---|
| CRÍTICO | RLS desativado em `appointments` | Table Editor: "RLS disabled" | Template de policies por `auth.uid()` do [guia Supabase](../references/supabase-seguro.md) §1 |
| CRÍTICO | Campo `plan` editável pelo usuário | Policy UPDATE sem `WITH CHECK` | Policy "safe fields only" com `IS NOT DISTINCT FROM` ([guia Supabase](../references/supabase-seguro.md) §1) |
| CRÍTICO | Chave secreta do Stripe no frontend | `sk_live_...` no bundle JS | Mover para Supabase Secrets ([mega prompt](../references/mega-prompt.md), "Segredos e Chaves") |
| CRÍTICO | Webhook Stripe sem validação HMAC | Edge Function aceita qualquer POST | Validar assinatura + idempotência ([edge-functions-apis](../references/edge-functions-apis.md) §6) |
| ALTO | Cupom pode ser usado 2x (race condition) | Sem UNIQUE constraint | `UNIQUE(user_id, coupon_code)` + verificar e usar na mesma transação |
| ALTO | Erros da API retornam stack trace | `error.stack` no response | Mensagem genérica + log interno ([edge-functions-apis](../references/edge-functions-apis.md) §5) |
| MÉDIO | Nenhum security header | securityheaders.com nota F | Arquivo `_headers` do template Netlify ([security-headers](../references/security-headers.md)) |

## Passo 4 — Corrigir na ordem

1. Todos os CRÍTICOS primeiro (o produto **não lança** com CRÍTICO pendente)
2. Depois os ALTOS (corrigir antes de ter usuários reais)
3. MÉDIO/BAIXO entram no backlog pós-lançamento

## Passo 5 — Fechar com o placar do checklist

| Severidade | Total | OK | % |
|---|---|---|---|
| CRÍTICO | 17 | 17/17 | 100% ✅ |
| ALTO | 17 | 15/17 | 88% ✅ |
| MÉDIO | 18 | 12/18 | 67% ⚠️ |
| BAIXO | 6 | 2/6 | 33% ⚠️ |

**Interpretação (regra do kit):** CRÍTICO em 100% → pode lançar. ALTO ≥ 80% → ok, corrigir os 2
restantes o mais rápido possível. MÉDIO/BAIXO → melhorar gradualmente, não bloqueia lançamento.
