# Exemplo — Auditoria pontual de RLS no Supabase

**Pedido do usuário:**

> "Preciso configurar RLS no meu Supabase, o app foi feito no Bolt e não sei se as tabelas
> estão protegidas."

## Passo 1 — Levantar as tabelas e o status de RLS

Pedir ao usuário (ou verificar via migrations/Dashboard) a lista de tabelas. Neste exemplo:

| Tabela | Tipo | Status |
|---|---|---|
| `profiles` | Dados do usuário (tem `role` e `credits`!) | RLS enabled, policies erradas |
| `projects` | Dados do usuário | **RLS disabled** ⚠️ |
| `plan_configs` | Configuração (preços) | RLS enabled, sem policies |

Regra do kit: "RLS disabled" → vulnerável; "RLS enabled" sem policies → vulnerável
(qualquer pessoa com a anon key, que está no JavaScript, acessa tudo).

## Passo 2 — Aplicar o template certo para cada tipo de tabela

Os três templates estão no [guia Supabase](../references/supabase-seguro.md) §1:

**`projects` (dados do usuário)** — template completo com as 4 policies:

```sql
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own data"
ON projects FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own data"
ON projects FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own data"
ON projects FOR UPDATE USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own data"
ON projects FOR DELETE USING (auth.uid() = user_id);
```

**`plan_configs` (configuração, somente leitura)** — SELECT público, escrita bloqueada por padrão
(sem policies de INSERT/UPDATE/DELETE; só service_role escreve).

**`profiles` (tem campos protegidos)** — a policy de UPDATE existente permitia alterar qualquer
coluna, inclusive `role` e `credits` (escalação de privilégio). Substituir pela policy
"safe fields only" com `IS NOT DISTINCT FROM` para `role`, `plan`, `credits`, `is_admin`.

## Passo 3 — Verificar RPCs junto (fazem parte da superfície RLS)

```sql
SELECT routine_name, security_type
FROM information_schema.routines
WHERE routine_schema = 'public' AND routine_type = 'FUNCTION';
```

Achada uma function `add_credits(user_id, amount)` acessível pelo role `anon` →
`REVOKE EXECUTE ON FUNCTION public.add_credits FROM anon;` e validação de `auth.uid()` interna
(é uma function financeira: SECURITY DEFINER com validação, conforme o guia §2).

## Passo 4 — Testar como um atacante

Regra do kit: testar com anon key **e** com authenticated — ambos devem respeitar as policies.

- Com a anon key: `SELECT` em `projects` deve retornar vazio/erro
- Logado como usuário A: tentar ler/editar registro do usuário B trocando o ID → deve falhar
- Tentar `UPDATE profiles SET credits = 9999` como usuário comum → deve falhar

## Passo 5 — Fechar com o checklist rápido Supabase

Percorrer os 10 itens do checklist rápido ([guia Supabase](../references/supabase-seguro.md) §7):
RLS em todas as tabelas, sem `USING(true)` em dados de usuário, campos protegidos, `REVOKE FROM anon`,
GraphQL desabilitado se não usar, Storage com policies, signup, anon key (nunca service_role no
frontend), Max Rows, sem secrets no JS.
