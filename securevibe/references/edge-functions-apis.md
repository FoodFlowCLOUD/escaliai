# Guia de Edge Functions e APIs Seguras

> Fonte: SecureVibe v1.0, guia 04 — patterns de segurança para backend.
> Aplicável a: Supabase Edge Functions, Vercel Serverless, Next.js API Routes, Express, FastAPI
> e qualquer backend.

> **Nota de proveniência:** o arquivo original `04-guia-edge-functions-api.md` chegou **truncado**
> no material (sobreviveram o cabeçalho, o trecho de tratamento de erros e o início da seção de
> idempotência). Este guia reúne os trechos sobreviventes, as seções de Edge Functions / CORS /
> rate limiting / webhooks do Mega Prompt (aula 01) e templates reconstruídos que implementam
> **exatamente as regras declaradas no kit** — nada além delas.

## 1. Obrigatório em cada function

- Verificar **autenticação** (JWT válido)
- Verificar **autorização** (usuário tem permissão pra esta ação?)
- **Validar input** (todos os campos, tipos, tamanhos)
- **Rate limiting** (limitar requests por IP/usuário)
- Retornar **erros genéricos** (nunca expor stack traces, queries SQL, paths internos)
- **Método HTTP correto** (POST para ações, GET para leitura)
- **CORS restritivo** (somente seu domínio, nunca wildcard `*`)

## 2. Template de Edge Function Segura (Supabase)

*Template reconstruído aplicando as regras acima (o código original foi perdido na truncagem):*

```typescript
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const allowedOrigins = [
  'https://seuapp.com',
  'https://preview.seuapp.com'
]

Deno.serve(async (req) => {
  try {
    // 1. CORS restritivo — validar o header Origin explicitamente
    const origin = req.headers.get('Origin')
    if (!allowedOrigins.includes(origin)) {
      return new Response('Forbidden', { status: 403 })
    }

    // 2. Método HTTP correto (POST para ações)
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Método não permitido' }), { status: 405 })
    }

    // 3. Verificar autenticação (JWT válido)
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401 })
    }
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401 })
    }

    // 4. Validar input (tipos, tamanhos, ranges) — o frontend sugere, o backend decide
    const body = await req.json()
    if (typeof body.titulo !== 'string' || body.titulo.length > 200) {
      return new Response(JSON.stringify({ error: 'Dados inválidos' }), { status: 400 })
    }

    // 5. Autorização/ownership — NUNCA confiar em user_id vindo do frontend:
    //    usar sempre user.id extraído do JWT
    // ... lógica da function usando user.id ...

    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  } catch (error) {
    // Ver seção 5 — erro genérico pro cliente, log detalhado interno
    console.error('Error in function X:', { message: (error as Error).message })
    return new Response(JSON.stringify({
      error: 'Ocorreu um erro. Tente novamente mais tarde.'
    }), { status: 500 })
  }
})
```

## 3. Validação de input

- Tamanho máximo em todos os campos (nome: 200 chars, bio: 1000, etc)
- Tipo correto (email é email, número é número, UUID é UUID)
- Sanitização contra HTML/JavaScript malicioso (XSS)
- Campos financeiros: validar range (preço > 0, quantidade > 0, sem negativos)
- Paginação: page_size máximo (ex: 100) — nunca deixar o cliente pedir tudo de uma vez

## 4. Rate limiting

| Rota | Limite |
|---|---|
| Login | 5/minuto |
| API geral | 60/minuto |
| Operações sensíveis (pagamento, cupom) | 5/minuto |

Retornar **HTTP 429** com mensagem amigável quando estourar o limite.

## 5. Tratamento de erros sem vazar informações

*Trecho do guia original (a abertura do bloco ERRADO foi restaurada a partir das linhas
sobreviventes — `stack`/`query` e todo o bloco CORRETO são verbatim):*

```typescript
// ❌ ERRADO — Vaza detalhes internos pro cliente
catch (error) {
  return new Response(JSON.stringify({
    error: error.message,      // Detalhes do erro
    stack: error.stack,        // Caminho completo dos arquivos
    query: sqlQuery,           // A query SQL que falhou
  }))
}

// ✅ CORRETO — Mensagem genérica para o cliente, log interno
catch (error) {
  // Logar detalhes internamente (visível só pra você)
  console.error('Error in function X:', {
    message: error.message,
    userId: user?.id,
    timestamp: new Date().toISOString(),
  })

  // Retornar mensagem genérica pro cliente
  return new Response(JSON.stringify({
    error: 'Ocorreu um erro. Tente novamente mais tarde.'
  }), { status: 500 })
}
```

## 6. Idempotência em Operações Financeiras

Garantir que processar o mesmo webhook 2x não debita/credita 2x.

**Regras do kit:**

- VALIDAR assinatura (HMAC) do gateway (Stripe, Hotmart, Kiwify, Asaas) — nunca confiar em
  webhook sem verificar a origem
- Implementar idempotência: mesmo webhook processado 2x = mesmo resultado
- Logar todos os webhooks recebidos para auditoria
- Débito/crédito de saldo: sempre com UPDATE atômico

```sql
-- ERRADO (vulnerável a race condition):
-- 1. SELECT credits FROM users WHERE id = X  -> retorna 100
-- 2. Se credits >= 10, UPDATE credits = credits - 10
-- Entre 1 e 2, outro request pode usar os mesmos créditos!

-- CORRETO (atômico):
UPDATE users
SET credits = credits - 10
WHERE id = X AND credits >= 10
RETURNING credits;
-- Se retornar 0 rows, saldo insuficiente. Sem race condition.
```

*Pattern de deduplicação (reconstruído aplicando a técnica de UNIQUE constraint do kit, a mesma
usada para cupons):*

```sql
-- Registrar o ID do evento do gateway com UNIQUE constraint:
-- se o INSERT falhar por duplicidade, o webhook já foi processado — encerrar sem repetir.
CREATE TABLE webhook_events (
  event_id text PRIMARY KEY,   -- ID único enviado pelo gateway
  received_at timestamptz DEFAULT now()
);
```

**Cupons (mesma família de proteção):**

- UNIQUE constraint `(user_id, coupon_code)` — impede uso duplo
- Verificar e usar na mesma transação
- Verificar validade (data, max_uses) no servidor
