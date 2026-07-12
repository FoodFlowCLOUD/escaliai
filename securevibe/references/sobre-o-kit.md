# Sobre o Kit SecureVibe

> Fonte: SecureVibe v1.0, aula 00 (introdução) — kit de segurança para vibe coding, criado por
> pentester profissional com base em +20 auditorias reais.

## O que está incluso (mapeamento original → estrutura atual)

| # | Arquivo original | Conteúdo | Onde está agora |
|---|---|---|---|
| 01 | `01-mega-prompt-seguranca.md` | Mega Prompt de Segurança (300+ linhas) — cole na sua ferramenta de vibe coding | [mega-prompt.md](mega-prompt.md) |
| 02 | `02-checklist-auditoria.md` | Checklist de auditoria organizado por severidade (a aula anuncia "51 itens"; a enumeração real soma 58 — ver nota no arquivo) | [checklist-auditoria.md](checklist-auditoria.md) |
| 03 | `03-guia-supabase-seguro.md` | Guia específico para projetos com Supabase | [supabase-seguro.md](supabase-seguro.md) |
| 04 | `04-guia-edge-functions-api.md` | Templates de Edge Functions e APIs seguras | [edge-functions-apis.md](edge-functions-apis.md) |
| 05 | `05-scripts-teste.md` | Scripts curl prontos para testar seu próprio app | **Não veio no material recebido.** Os comandos curl de verificação (GraphQL, OpenAPI, Storage) estão no [guia Supabase](supabase-seguro.md) |
| 06 | `06-security-headers-template.md` | Templates de headers para Netlify, Vercel, Cloudflare | [security-headers.md](security-headers.md) |

## Por onde começar (ordem recomendada pelo autor)

### Passo 1 — Aplique o Mega Prompt (5 minutos)

1. Abra o [Mega Prompt](mega-prompt.md)
2. Copie TUDO entre `---INÍCIO DO PROMPT---` e `---FIM DO PROMPT---`
3. Cole no chat da sua ferramenta (Lovable, Cursor, Bolt, etc)
4. Peça: *"Salve essas regras na memória do projeto"*
5. Depois peça: *"Analise meu projeto inteiro com base nessas regras e liste todas as
   vulnerabilidades encontradas, organizadas por severidade"*

### Passo 2 — Rode o Checklist (30 minutos)

1. Abra o [Checklist de Auditoria](checklist-auditoria.md)
2. Percorra cada item, começando pelos CRÍTICOS
3. Marque o que já está OK
4. Para cada item que NÃO está OK, peça para a IA corrigir

### Passo 3 — Aplique o Guia Supabase (se usar Supabase)

1. Abra o [Guia Supabase Seguro](supabase-seguro.md)
2. Siga as instruções de RLS, RPCs e configurações
3. Use os templates SQL prontos

### Passo 4 — Teste seu app (15 minutos)

1. Use os comandos curl de verificação do [guia Supabase](supabase-seguro.md)
   (o arquivo original de scripts de teste não veio no material)
2. Configure as variáveis com dados do seu projeto
3. Execute cada teste no terminal
4. Corrija o que aparecer como CRÍTICO

### Passo 5 — Headers e API (quando for deployar)

1. Aplique os headers de [security-headers.md](security-headers.md)
2. Use os templates de [edge-functions-apis.md](edge-functions-apis.md) para suas APIs

## Dúvidas Frequentes

**"Preciso fazer tudo de uma vez?"**
Não. Comece pelo Passo 1 (Mega Prompt) — ele já resolve muita coisa automaticamente. Depois vá
progredindo nos outros passos.

**"E se a IA não corrigir direito?"**
Cole o item específico do checklist e peça para ela explicar e corrigir. Se persistir, consulte o
guia correspondente (Supabase, Edge Functions, etc).

**"Isso garante 100% de segurança?"**
Nenhuma ferramenta garante 100%. Mas cobre os problemas mais comuns e graves encontrados em
auditorias profissionais. Para proteção completa, considere contratar um pentest profissional.

**"Posso usar em mais de um projeto?"**
Sim! A licença é pessoal — use em todos os seus projetos.

## Contato e Suporte

Atualizações serão enviadas por email.

## Aviso Legal

Este material é para uso educacional e em seus próprios projetos. **Testar sistemas de terceiros
sem autorização é crime (Art. 154-A do Código Penal).** O autor não se responsabiliza por uso
indevido do material.

---

*SecureVibe v1.0 — Criado por pentester profissional com base em +20 auditorias reais.
Bom proveito e app seguro!*
