# Servidor do site no Supabase (`functions/v1/site`)

O app V10 é uma PWA de arquivos estáticos. O Supabase **não hospeda site
estático**: o Storage entrega `.html` como `text/plain` e o Edge Function não
devolve HTML. A função `site` resolve isso lendo o arquivo do Storage ou do
GitHub e devolvendo com o `Content-Type` certo.

## Endereço público

```
https://eeurdquvrdmoyjgzgpac.supabase.co/functions/v1/site/
```

- raiz → `index.html` (o app)
- `home` → capa de entrada (`entrar.html`) — usada para instalar o app/offline
- `version.json`, `sw.js`, `manifest.webmanifest`, `assets/…` → arquivos do app
- `postagem/` → `criador_etiqueta_postagem/` (etiqueta dos Correios → ZD220)

## De onde saem os arquivos

1. bucket `app` do Storage (envio imediato) — hoje **vazio**; o upload precisa de
   uma chave `service_role` (`node VERSAO_10_0/tools/publicar_supabase.mjs`);
2. GitHub `yuuv1/VOOALTO-APLICATIVO@main`, pasta `VERSAO_10_0/ATUALIZACAO_V10`
   — é o caminho em uso: `git push` na `main` já publica.

O cabeçalho `x-vooalto-origem` diz de qual fonte veio (`storage`, `github` ou
`shell`).

## Duas armadilhas do gateway (medidas em 2026-11-03)

| Situação | O que acontece | O que a função faz |
|---|---|---|
| `content-type: text/html` (minúsculo) | o gateway troca por `text/plain` | envia `Text/HTML; charset=utf-8` — a troca só pega o valor exato em minúsculas e o MIME é case-insensitive |
| URL terminada em `.html` | o gateway força `text/plain` pela extensão do caminho, ignorando o cabeçalho | a capa é servida em caminho **sem** extensão (`/site/home`) e o app inteiro na raiz (`/site/`) |

JS, CSS, JSON e `manifest.webmanifest` passam intactos (verificado).

## Atualizar a função

O código-fonte é este arquivo. Publique com a ferramenta do Supabase
(Edge Functions → `site` → colar o conteúdo) ou pela CLI:

```bash
supabase functions deploy site --project-ref eeurdquvrdmoyjgzgpac --no-verify-jwt
```

Ou, em um comando só (publica e confere as rotas no ar):

```bash
cd VERSAO_10_0 && bash tools/publicar_funcao_site.sh
```

## Checklist ao publicar (já mordeu uma vez)

1. `ROTAS` precisa ter **`ficha`, `orcamento`, `recibo`, `contrato`, `dace` e
   `postagem`** — o shell abre `/site/<rota>/`. Se a rota não existir na função
   publicada, o iframe recebe 404 e mostra o próprio app (foi o que aconteceu
   com `/recibo/` na versão 9: a rota estava no repositório, mas não no ar).
   Desde a V10.22 o shell se recupera sozinho: ele confere o que carregou
   (cada módulo marca o `<body>` com `data-modulo`) e, se vier o app no lugar
   do módulo, refaz a carga pelo **caminho real da pasta**
   (`/site/criador_etiqueta_postagem/`), que a função serve pelo fallback
   genérico. A rota limpa continua sendo a preferida — ela só passa a existir
   quando a função for republicada.
2. Depois de publicar, confira o módulo novo com o `pg_net` (abaixo):
   `/site/recibo/` tem de voltar **200** com `Text/HTML; charset=utf-8`.
3. O corpo publicado pode estar condensado em relação ao arquivo do
   repositório (mesma lógica, sem os comentários longos). Se mexer na lógica,
   **publique de novo** — mudar o arquivo no GitHub não muda a função, que é
   código e não arquivo servido.

## Como conferir sem navegador

Do próprio banco (o `bash` do ambiente não alcança `*.supabase.co`):

```sql
select net.http_get(url := 'https://eeurdquvrdmoyjgzgpac.supabase.co/functions/v1/site/');
select status_code, headers::jsonb->>'content-type', headers::jsonb->>'x-vooalto-origem'
  from net._http_response order by id desc limit 1;
```
