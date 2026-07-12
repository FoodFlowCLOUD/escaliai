# Exemplo — Aplicação pontual de security headers

**Pedido do usuário:**

> "Meu app tá no ar na Netlify e o securityheaders.com deu nota F. Como arrumo isso?"

## Passo 1 — Identificar a plataforma de deploy

A escolha do template depende de onde o app está hospedado
([security-headers.md](../references/security-headers.md)):

| Plataforma | Mecanismo |
|---|---|
| Netlify | Arquivo `_headers` na raiz (ou `public/`) |
| Vercel | `vercel.json` com bloco `headers` |
| Cloudflare Pages | `_headers` na pasta de output |
| Sem acesso ao servidor | Meta tags no `<head>` (menos eficaz — último recurso) |
| Servidor próprio | Bloco `server` do Nginx + `server_tokens off` |

Neste caso: **Netlify** → arquivo `_headers`.

## Passo 2 — Levantar as origens externas que o app usa

O template de CSP precisa refletir a stack real. Verificar no projeto quais serviços aparecem:

- Supabase (API + Realtime) → `https://*.supabase.co` e `wss://*.supabase.co` em `connect-src`
- Stripe → `https://js.stripe.com` em `script-src`, `connect-src` e `frame-src`
- Google Fonts → `fonts.googleapis.com` (style) e `fonts.gstatic.com` (font)
- Cloudflare Turnstile → `https://challenges.cloudflare.com`

Se o app não usa algum desses serviços, remover a origem correspondente do CSP.

## Passo 3 — Criar o arquivo `_headers` na raiz do projeto

Usar o template Netlify completo de [security-headers.md](../references/security-headers.md)
(X-Content-Type-Options, X-Frame-Options, X-XSS-Protection, Referrer-Policy, Permissions-Policy,
Strict-Transport-Security e Content-Security-Policy), ajustando o CSP às origens do Passo 2.

## Passo 4 — Deploy e verificação

1. Commit do `_headers` e redeploy na Netlify
2. DevTools → Network → clicar no primeiro request (o HTML) → aba "Headers" → Response Headers
3. Confirmar que os 7 headers estão presentes
4. Rodar https://securityheaders.com de novo — a nota deve sair de F

## Passo 5 — Se algo quebrar depois do CSP

Sintoma clássico: um script/estilo externo para de carregar (erro de CSP no console). A correção é
**adicionar a origem específica** na diretiva certa (`script-src`, `style-src`, `connect-src`,
`frame-src`) — nunca relaxar para `*`.
