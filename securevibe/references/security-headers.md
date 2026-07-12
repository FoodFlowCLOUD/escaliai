# Templates de Security Headers

> Fonte: SecureVibe v1.0, aula 06 — copie e cole na sua plataforma de hospedagem.

## Netlify (`_headers`)

Crie um arquivo `_headers` na raiz do projeto (ou na pasta `public/`):

```
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  X-XSS-Protection: 1; mode=block
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://js.stripe.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://js.stripe.com; frame-src https://challenges.cloudflare.com https://js.stripe.com
```

## Vercel (`vercel.json`)

```json
{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "X-XSS-Protection", "value": "1; mode=block" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" },
        { "key": "Strict-Transport-Security", "value": "max-age=31536000; includeSubDomains; preload" }
      ]
    }
  ]
}
```

## Cloudflare Pages (`_headers`)

Mesmo formato do Netlify — crie `_headers` na pasta de output:

```
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
```

## HTML (meta tags — quando não tem acesso ao servidor)

Adicione no `<head>` do seu `index.html`:

```html
<meta http-equiv="X-Content-Type-Options" content="nosniff">
<meta http-equiv="X-Frame-Options" content="DENY">
<meta http-equiv="Content-Security-Policy"
      content="default-src 'self';
               script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com;
               style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
               font-src 'self' https://fonts.gstatic.com;
               img-src 'self' data: https:;
               connect-src 'self' https://*.supabase.co wss://*.supabase.co;">
```

> **NOTA:** Meta tags são menos eficazes que headers HTTP reais. Use quando não tiver opção.

## Nginx (para quem usa servidor próprio)

```nginx
server {
  # Security headers
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-Frame-Options "DENY" always;
  add_header X-XSS-Protection "1; mode=block" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
  add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co;" always;

  # Ocultar versão do servidor
  server_tokens off;
}
```

## O que cada header faz

| Header | Proteção |
|---|---|
| `X-Content-Type-Options: nosniff` | Impede que o navegador "adivinhe" o tipo do arquivo (previne ataques via upload) |
| `X-Frame-Options: DENY` | Impede que seu site seja carregado em iframe (previne clickjacking) |
| `Strict-Transport-Security` | Força HTTPS mesmo se o usuário digitar HTTP |
| `Referrer-Policy` | Controla quanta informação da URL é enviada para sites externos |
| `Permissions-Policy` | Bloqueia acesso a câmera, microfone, GPS pelo site |
| `Content-Security-Policy` | Controla de onde scripts, estilos e imagens podem ser carregados (previne XSS) |

## Como verificar se está funcionando

1. Abra seu site no Chrome
2. DevTools → Network → clique no primeiro request (o HTML)
3. Vá na aba "Headers" → Response Headers
4. Verifique se os headers estão presentes

Ou use: **https://securityheaders.com** — cole sua URL e veja a nota.
