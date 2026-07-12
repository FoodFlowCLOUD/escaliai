# Checklist de Auditoria de Segurança

> Fonte: SecureVibe v1.0, aula 02 — para apps feitos com vibe coding. Criado por pentester
> profissional com base em +20 auditorias reais de apps vibe-codados.

## Como usar

1. Abra o projeto do usuário
2. Percorra cada item abaixo, verificando **no código e na configuração reais** (nunca marcar sem evidência)
3. Marque `[x]` quando verificado
4. Itens **CRÍTICO** — corrija antes de lançar
5. Itens **ALTO** — corrija em seguida
6. Itens **MÉDIO/BAIXO** — implemente quando possível

---

## CRÍTICO — Corrigir ANTES de ir pro ar

### Controle de Acesso

- [ ] RLS (Row Level Security) está ATIVADO em todas as tabelas do Supabase
- [ ] Cada tabela tem policies de SELECT que filtram por `auth.uid()`
- [ ] Cada tabela tem policies de INSERT que verificam `auth.uid()`
- [ ] Cada tabela tem policies de UPDATE com USING e WITH CHECK
- [ ] Cada tabela tem policies de DELETE que verificam ownership
- [ ] Campos sensíveis (`role`, `plan`, `credits`, `balance`) NÃO são editáveis pelo usuário
- [ ] Não existe nenhuma policy com `USING (true)` em tabela com dados de usuários
- [ ] Testei: outro usuário NÃO consegue ler meus dados trocando o ID

### Autenticação

- [ ] Usando provedor maduro (Supabase Auth, Auth0, Clerk) — não implementação própria
- [ ] Senhas com hash seguro (bcrypt/argon2 — o Supabase Auth já faz isso)
- [ ] Mensagens de erro genéricas no login ("Credenciais inválidas")

### Dados Financeiros

- [ ] Operações de crédito/saldo usam UPDATE atômico (`SET x = x - valor WHERE x >= valor`)
- [ ] Webhooks de pagamento validam assinatura HMAC do gateway
- [ ] Preços e valores são validados no servidor (não confiar no frontend)

### Secrets

- [ ] Nenhuma API key (Stripe, OpenAI, etc) está no código frontend
- [ ] `.env` está no `.gitignore`
- [ ] Verificado: abri DevTools → Sources e procurei por `"sk_"`, `"secret"`, `"password"`

---

## ALTO — Corrigir antes de ter usuários reais

### RPCs e Functions

- [ ] Functions sensíveis têm `REVOKE EXECUTE FROM anon`
- [ ] Functions SECURITY DEFINER verificam `auth.role() != 'anon'`
- [ ] Nenhuma function aceita `user_id` como parâmetro sem validar ownership
- [ ] Functions financeiras (créditos, plano) são SECURITY DEFINER com validação

### Edge Functions / API

- [ ] Toda Edge Function verifica JWT de autenticação
- [ ] Toda Edge Function valida input (tipos, tamanhos, ranges)
- [ ] Rate limiting implementado em rotas sensíveis (login, pagamento, cupom)
- [ ] Erros retornam mensagem genérica (sem stack traces, sem SQL, sem paths)
- [ ] CORS configurado apenas para domínios permitidos (não wildcard `*`)

### Proteção contra Ataques

- [ ] Cupons: constraint `UNIQUE(user_id, coupon_code)` impede uso duplo
- [ ] Upload: validação de tipo (magic bytes), tamanho máximo, renomear com UUID
- [ ] Paginação: page_size máximo definido (ex: 100)
- [ ] Inputs de texto: sanitização contra HTML/JavaScript (XSS)

### Supabase Específico

- [ ] GraphQL desabilitado (se não estiver usando)
- [ ] Max Rows configurado nas settings da API
- [ ] Realtime: verificado quais tabelas estão expostas
- [ ] Storage: buckets com policies RLS adequadas

---

## MÉDIO — Boas práticas de segurança

### Headers HTTP

- [ ] Content-Security-Policy configurado
- [ ] X-Content-Type-Options: nosniff
- [ ] X-Frame-Options: DENY
- [ ] Strict-Transport-Security (HSTS)
- [ ] Referrer-Policy: strict-origin-when-cross-origin

### Logging

- [ ] Logando tentativas de login (sucesso e falha)
- [ ] Logando operações financeiras
- [ ] Logando acessos negados
- [ ] Logs NÃO contêm senhas, tokens ou dados pessoais (CPF, etc)

### LGPD

- [ ] Política de Privacidade publicada
- [ ] Coletando apenas dados necessários
- [ ] Usuário pode ver e deletar seus dados
- [ ] Dados sensíveis (CPF, saúde) criptografados em repouso
- [ ] Cookie banner (se usar cookies de terceiros)

### Infraestrutura

- [ ] HTTPS obrigatório (sem HTTP)
- [ ] Ambientes separados (dev/staging/prod) com secrets diferentes
- [ ] Dependências atualizadas (`npm audit`)
- [ ] `.env.example` com valores fictícios commitado para documentação

---

## BAIXO — Nice to have

### Defesa em Profundidade

- [ ] Signup desabilitado (se não precisar de cadastro público)
- [ ] MFA (autenticação multifator) disponível para admin
- [ ] Refresh token com rotação
- [ ] Honeypot routes (`/admin`, `/wp-admin`) para detectar scanners
- [ ] Subresource Integrity (SRI) para scripts de CDN
- [ ] Permissions-Policy restringindo câmera, microfone, geolocalização

---

## RESULTADO

Conte os itens marcados:

| Severidade | Total | Marcados | % |
|---|---|---|---|
| CRÍTICO | 17 | ___/17 | ___% |
| ALTO | 17 | ___/17 | ___% |
| MÉDIO | 18 | ___/18 | ___% |
| BAIXO | 6 | ___/6 | ___% |
| **TOTAL** | **58** | ___/58 | ___% |

> Nota de fidelidade: o PDF original anuncia "51 itens" (14/17/14/6), mas a enumeração real das
> quatro seções soma 58 itens (17/17/18/6). Todos os itens do original foram preservados; apenas a
> contagem da tabela foi corrigida.

**Interpretação:**

- **CRÍTICO < 100%** → NÃO lance o produto. Corrija TODOS antes.
- **ALTO < 80%** → Lance com cuidado. Corrija o mais rápido possível.
- **MÉDIO/BAIXO** → Melhore gradualmente. Não bloqueia lançamento.
