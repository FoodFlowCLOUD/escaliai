# Guia Supabase Seguro

> Fonte: SecureVibe v1.0, aula 03 — configurações e patterns para segurança real, baseado em
> +20 auditorias reais de projetos Supabase.

Este guia é específico para projetos que usam Supabase (Lovable, Bolt, etc). Cada seção tem o
problema, a solução, e código pronto para copiar.

## 1. RLS — O Erro #1 de Todo Projeto Vibe Coding

### O Problema

O Lovable/Bolt cria tabelas mas nem sempre ativa RLS corretamente. Sem RLS, qualquer pessoa com a
anon key (que está no JavaScript) acessa TUDO.

### Verificar

No Supabase Dashboard → Table Editor → clique em cada tabela:

- Se aparecer **"RLS disabled"** → VULNERÁVEL
- Se aparecer **"RLS enabled" mas sem policies** → VULNERÁVEL

### Solução — Templates de Policies

```sql
-- TEMPLATE: Tabela de dados do usuário
-- (ex: profiles, sites, projects, posts)

ALTER TABLE nome_da_tabela
  ENABLE ROW LEVEL SECURITY;

-- SELECT: usuário só vê seus dados
CREATE POLICY "Users can view own data"
ON nome_da_tabela FOR SELECT
USING (auth.uid() = user_id);

-- INSERT: usuário só insere com seu ID
CREATE POLICY "Users can insert own data"
ON nome_da_tabela FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- UPDATE: usuário só edita seus dados
CREATE POLICY "Users can update own data"
ON nome_da_tabela FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- DELETE: usuário só deleta seus dados
CREATE POLICY "Users can delete own data"
ON nome_da_tabela FOR DELETE
USING (auth.uid() = user_id);
```

```sql
-- TEMPLATE: Tabela de configuração (somente leitura)
-- (ex: plans, plan_configs, features)

ALTER TABLE plan_configs
  ENABLE ROW LEVEL SECURITY;

-- Qualquer um pode ler (info pública)
CREATE POLICY "Anyone can read plan configs"
ON plan_configs FOR SELECT
USING (true);

-- Não criar policies de INSERT/UPDATE/DELETE
-- = bloqueado por padrão
-- (só service_role no backend)
```

```sql
-- TEMPLATE: Perfil com campos protegidos
-- (edita nome/avatar, NÃO role/plan/credits)

ALTER TABLE profiles
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
ON profiles FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update profile (safe fields only)"
ON profiles FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND role IS NOT DISTINCT FROM
      (SELECT role FROM profiles WHERE user_id = auth.uid())
  AND plan IS NOT DISTINCT FROM
      (SELECT plan FROM profiles WHERE user_id = auth.uid())
  AND credits IS NOT DISTINCT FROM
      (SELECT credits FROM profiles WHERE user_id = auth.uid())
  AND is_admin IS NOT DISTINCT FROM
      (SELECT is_admin FROM profiles WHERE user_id = auth.uid())
);
-- NOTA: ajuste colunas conforme sua tabela
```

## 2. RPCs (Functions) — Proteger Contra Acesso Anônimo

### O Problema

Por padrão, TODAS as functions do Supabase são acessíveis pelo role `anon`. Qualquer pessoa pode
chamar suas functions sem estar logada.

### Verificar

```sql
-- Liste todas as functions públicas
SELECT routine_name, security_type
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_type = 'FUNCTION';
```

### Solução

```sql
-- Revogar acesso anônimo
REVOKE EXECUTE ON FUNCTION
  public.nome_da_funcao FROM anon;

-- SECURITY DEFINER com verificação:
CREATE OR REPLACE FUNCTION
  public.funcao_sensivel(parametros)
RETURNS tipo AS $$
BEGIN
  IF auth.role() = 'anon' THEN
    RAISE EXCEPTION 'Nao autorizado';
  END IF;

  IF auth.uid() != parametro_user_id THEN
    RAISE EXCEPTION 'Nao autorizado';
  END IF;

  -- ... lógica da function ...
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

**Functions que DEVEM ser protegidas:**

- `get_user_role` / `has_role` → role enumeration
- `consume_credits` / `add_credits` → fraude financeira
- `grant_promo_bonus` → créditos ilimitados
- `cleanup_*` / `purge_*` → destruição de dados
- `process_subscriptions` → manipulação de planos
- Qualquer function que aceite `user_id` como parâmetro

## 3. GraphQL — Desabilitar Se Não Usar

### O Problema

GraphQL Introspection expõe o schema completo do banco. A maioria dos apps vibe coding NÃO usa
GraphQL — mas ele vem habilitado.

### Verificar

```bash
curl -s "https://SEU-PROJECT.supabase.co/graphql/v1" \
  -H "apikey: SUA_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"query":"{ __schema { types { name }}}"}' \
  | head -c 200

# Se retornar dados -> está exposto.
```

### Solução

Supabase Dashboard → Database → Extensions → Desabilitar **pg_graphql**

## 4. OpenAPI / Swagger — Restringir Acesso

### O Problema

O endpoint `/rest/v1/` expõe a documentação completa da API, incluindo todas as tabelas, colunas,
tipos e relações.

### Verificar

```bash
curl -s "https://SEU-PROJECT.supabase.co/rest/v1/" \
  -H "apikey: SUA_ANON_KEY" \
  | python3 -c "
import sys,json
d=json.load(sys.stdin)
print(f'Tabelas: {len(d.get(\"definitions\",{}))}')
for t in sorted(d.get('definitions',{}).keys()):
    print(f' - {t}')
"
```

### Solução

Supabase Dashboard → Settings → API → **"Harden Data API"**. Use um schema customizado em vez do
`public`.

> **CUIDADO:** Só faça isso em projetos NOVOS ou se souber migrar. Para projetos existentes, o RLS
> é sua proteção principal.

## 5. Storage — Buckets Seguros

### O Problema

Buckets públicos permitem que qualquer pessoa leia todos os arquivos. Mesmo buckets privados
precisam de policies RLS.

### Verificar

```bash
# Listar buckets
curl -s "https://SEU-PROJECT.supabase.co/storage/v1/bucket" \
  -H "apikey: SUA_ANON_KEY" \
  -H "Authorization: Bearer SUA_ANON_KEY"
```

### Solução

```sql
CREATE POLICY "Users can upload own files"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'avatars'
  AND auth.uid()::text =
      (storage.foldername(name))[1]
);

CREATE POLICY "Users can view own files"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'avatars'
  AND auth.uid()::text =
      (storage.foldername(name))[1]
);
```

Estrutura de pastas: `avatars/{user_id}/foto.jpg`

## 6. Auth Settings — Configurações Recomendadas

No Supabase Dashboard → Authentication → Settings:

| Setting | Recomendado | Por quê |
|---|---|---|
| Enable signup | Desabilitar (se invite-only) | Impede registro público |
| Confirm email | Habilitar | Verificar email antes de permitir acesso |
| Min password length | 8+ | Segurança básica |
| Rate limit login | Sim (padrão do Supabase) | Prevenir brute force |
| JWT expiry | 3600 (1h) | Limitar tempo de sessão |

## 7. Checklist Rápido Supabase

- [ ] RLS ativado em TODAS as tabelas
- [ ] Policies com `auth.uid() = user_id` (não `USING(true)`)
- [ ] Campos `role`/`plan`/`credits` protegidos contra UPDATE
- [ ] Functions sensíveis com `REVOKE FROM anon`
- [ ] GraphQL desabilitado (se não usar)
- [ ] Storage com policies adequadas
- [ ] Signup desabilitado (se não precisar)
- [ ] `.env` com anon key (não service_role no frontend!)
- [ ] Max Rows configurado
- [ ] Sem secrets no JavaScript (só anon key)
