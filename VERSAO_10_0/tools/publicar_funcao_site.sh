#!/usr/bin/env bash
# ══════════════════════════════════════════════════════════════════════════
# publicar_funcao_site.sh — publica a Edge Function `site` (o servidor do app)
# e confere se o que está no ar é o que está no main.
#
# POR QUE ISTO É SEPARADO DO `git push`
#
# O app (HTML, JS, PDF de exemplo) é publicado pelo próprio `git push`: a
# função lê os arquivos do GitHub e os devolve. Mas a PRÓPRIA FUNÇÃO é código —
# a tabela de rotas (`ROTAS`) e o prefixo de pasta (`PREFIXOS`) vivem dentro
# dela. Mudou a tabela, é preciso **publicar a função de novo**; sem isso o
# app novo continua pedindo rota velha e o módulo não abre (é o que aconteceu
# com `/recibo/` na V9 e com `/postagem/` na V10.22).
#
# Uso:
#   bash tools/publicar_funcao_site.sh            # mostra o que falta e publica
#   bash tools/publicar_funcao_site.sh --sozinho   # só publica (sem conferir)
#
# Precisa de:
#   - a CLI do Supabase  (npm i -g supabase)
#   - o token da conta    (supabase login) — o script NÃO pede senha nenhuma
#     e NÃO guarda token: quem publica é a pessoa dona do projeto.
# ══════════════════════════════════════════════════════════════════════════
set -uo pipefail

REPO="${REPO:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
FUNCAO="$REPO/../supabase/functions/site"
REF="eeurdquvrdmoyjgzgpac"
SITE="https://${REF}.supabase.co/functions/v1/site"

echo "▸ função: $FUNCAO/index.ts"
echo "▸ projeto: $REF"

# 1 · a CLI está instalada?
if ! command -v supabase >/dev/null 2>&1; then
  echo
  echo "::error title=CLI do Supabase ausente::instale com 'npm i -g supabase'"
  echo "  (depois: 'supabase login' — é a sua conta, o script não pede token)"
  exit 2
fi

# 2 · a sessão está logada?
if ! supabase projects list >/dev/null 2>&1; then
  echo
  echo "::error title=Sem sessão do Supabase::rode 'supabase login' e tente de novo"
  exit 2
fi

# 3 · publica
echo "▸ publicando a função `site`…"
if ! supabase functions deploy site --project-ref "$REF" --no-verify-jwt; then
  echo
  echo "::error title=Publicação da função falhou::veja a mensagem acima"
  exit 1
fi
echo "  ✓ função publicada"

# 4 · confere se as rotas novas estão no ar
echo "▸ conferindo as rotas no ar…"
falhou=0
for rota in "postagem/" "postagem/etiqueta_engine.js" "dace/" "ficha/"; do
  code="$(curl -sS -o /dev/null -w '%{http_code}' --retry 3 --retry-delay 5 --max-time 45 \
    "$SITE/$rota" || echo 000)"
  if [ "$code" = "200" ]; then
    echo "  ✓ /$rota — 200"
  else
    echo "  ✗ /$rota — HTTP $code"
    falhou=1
  fi
done

if [ "$falhou" = "1" ]; then
  echo
  echo "::error title=Rota ainda fora do ar::a função foi publicada, mas o CDN/S3 pode"
  echo "  levar alguns minutos para repassar. Rode de novo em alguns minutos."
  exit 1
fi

echo
echo "  ✓ as rotas novas estão no ar"
if [ "${1:-}" != "--sozinho" ]; then
  echo
  echo "▸ conferindo o publicado contra o repositório…"
  bash "$REPO/tools/conferir_publicacao.sh"
fi
