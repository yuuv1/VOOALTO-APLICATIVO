#!/usr/bin/env bash
# ══════════════════════════════════════════════════════════════════════════
# conferir_publicacao.sh — provar que o que está no GitHub É o que o navegador
# dos clientes recebe.
#
# Publicar, neste projeto, é fazer push no `main`: a Edge Function `site` lê os
# arquivos de yuuv1/VOOALTO-APLICATIVO@main a cada requisição. Mas "subi o
# commit" nunca foi a mesma coisa que "chegou nas máquinas", e o cliente sentiu
# isso na pele ("no sistema não atualizou nada"). Este script fecha o buraco
# entre as duas frases: ele baixa o que está servido e compara byte a byte com
# o repositório.
#
# Uso:
#   SITE=https://…/functions/v1/site bash tools/conferir_publicacao.sh [pasta_do_repo]
#
# Saída:
#   0  = tudo o que o navegador receberia é o que está no commit
#   1  = pelo menos um arquivo publicado está DIFERENTE do repositório
#   2  = o site não respondeu / respondeu com o tipo errado
#
# O `raw.githubusercontent.com` guarda cada arquivo por alguns minutos. Depois
# de um push, é normal a primeira passada ver o conteúdo velho: por isso o
# script tenta várias vezes antes de acusar.
# ══════════════════════════════════════════════════════════════════════════
set -uo pipefail

SITE="${SITE:-https://eeurdquvrdmoyjgzgpac.supabase.co/functions/v1/site}"
REPO="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
APP="$REPO/ATUALIZACAO_V10"
TENTATIVAS="${TENTATIVAS:-4}"
ESPERA="${ESPERA:-45}"          # segundos entre tentativas
FALHAS=()
AVISOS=()

if [ ! -d "$APP" ]; then
  echo "::error title=Pasta do app não existe::esperava $APP"
  exit 2
fi

# --- helpers ------------------------------------------------------------
baixar() {                      # baixar <url> <arquivo> -> status http
  local url="$1" destino="$2"
  curl -sS -L --fail-with-body --max-time "${MAXTIME:-90}" -o "$destino" "$url" 2>/dev/null
  printf '%s' "$?"
}

sha() { sha256sum "$1" | cut -d' ' -f1; }

conferir_arquivo() {            # conferir_arquivo <rótulo> <rota> <arquivo_no_repo> <min_bytes> [opcional]
  local rotulo="$1" rota="$2" repo_file="$3" minimo="$4" opcional="${5:-}"            # "1"/"opcional": divergência vira AVISO, não FALHA
  local nome="$rotulo"
  if [ ! -f "$repo_file" ]; then
    FALHAS+=("$nome: não existe no repositório ($repo_file)")
    return
  fi
  local truncado=0
  local url="$SITE/$rota"
  local tmp; tmp="$(mktemp)"
  local tentativa=1 ok=0
  while [ "$tentativa" -le "$TENTATIVAS" ]; do
    local code; code="$(baixar "$url" "$tmp")"
    if [ "$code" != "0" ]; then
      AVISOS+=("$nome: tentativa $tentativa — a URL não respondeu (curl $code)")
    elif [ "$(stat -c%s "$tmp" 2>/dev/null || wc -c <"$tmp")" -lt "$minimo" ]; then
      truncado=1
      FALHAS+=("$nome: veio truncado ($(stat -c%s "$tmp" 2>/dev/null || wc -c <"$tmp") bytes, mínimo $minimo) — o push foi cortado no meio")
      break
    elif [ "$(sha "$tmp")" = "$(sha "$repo_file")" ]; then
      ok=1
      break
    else
      AVISOS+=("$nome: tentativa $tentativa — o servidor devolve outros bytes (cache do GitHub?)")
    fi
    tentativa=$((tentativa + 1))
    [ "$tentativa" -le "$TENTATIVAS" ] && sleep "$ESPERA"
  done
  rm -f "$tmp"
  if [ "$ok" = "1" ]; then
    echo "  ✓ $nome — idêntico ao commit"
  elif [ "$opcional" = "1" ] || [ "$opcional" = "opcional" ]; then
    AVISOS+=("$nome ($rota): ainda não está publicado (a função publicada ainda não conhece essa rota — republicar a Edge Function 'site')")
  elif [ "$truncado" != "1" ]; then
    FALHAS+=("$nome ($rota): o que está servido NÃO é o que está no main, mesmo após $TENTATIVAS tentativas")
  fi
}

echo "▸ conferindo $SITE contra $REPO"

# --- 1. a versão publicada ------------------------------------------------
ver_publicada=""
for tentativa in $(seq 1 "$TENTATIVAS"); do
  tmp_json="$(mktemp)"
  if [ "$(baixar "$SITE/version.json?_t=$(date +%s)" "$tmp_json")" = "0" ]; then
    ver_publicada="$(python3 -c '
import json,sys
try:
    print(json.load(open(sys.argv[1])).get("version",""))
except Exception:
    print("")
' "$tmp_json")"
  fi
  rm -f "$tmp_json"
  [ -n "$ver_publicada" ] && break
  sleep "$ESPERA"
done

ver_repo="$(python3 -c 'import json;print(json.load(open("'"$REPO"'/package.json"))["version"])')"
if [ -z "$ver_publicada" ]; then
  echo "::error title=version.json não respondeu::GET $SITE/version.json"
  exit 2
fi
if [ "$ver_publicada" = "$ver_repo" ]; then
  echo "  ✓ version.json — $ver_publicada (igual ao package.json)"
else
  FALHAS+=("version.json: o site diz $ver_publicada, o repositório diz $ver_repo")
fi

# --- 2. arquivos que o navegador realmente baixa --------------------------
#               rota servida        arquivo no repo                     bytes mínimos
conferir_arquivo "shell (index.html)" ""                 "$APP/index.html"                        5000
conferir_arquivo "sw.js"              "sw.js"            "$APP/sw.js"                             500
conferir_arquivo "contrato"           "contrato/"        "$APP/criador_contrato/index.html"       1000000
conferir_arquivo "ficha"              "ficha/"           "$APP/criador_ficha_tecnica/index.html"  5000
# Postagem (V10.22). O caminho REAL da pasta é o que o app usa enquanto a
# Edge Function publicada não conhece a rota limpa — é o que o shell carrega
# quando /site/postagem/ devolve o próprio app. A rota limpa é conferida como
# AVISO: ela só passa a existir quando a função for republicada.
conferir_arquivo "postagem"           "criador_etiqueta_postagem/" "$APP/criador_etiqueta_postagem/index.html" 5000
conferir_arquivo "motor da etiqueta"  "criador_etiqueta_postagem/etiqueta_engine.js" "$APP/criador_etiqueta_postagem/etiqueta_engine.js" 10000
conferir_arquivo "postagem (rota limpa)" "postagem/"      "$APP/criador_etiqueta_postagem/index.html" 5000 opcional
conferir_arquivo "motor (rota limpa)"   "postagem/etiqueta_engine.js" "$APP/criador_etiqueta_postagem/etiqueta_engine.js" 10000 opcional

# --- 3. o carimbo dos módulos tem de bater --------------------------------
# O shell carimba o endereço de cada iframe com o hash dos módulos. Shell
# estampado + módulos novos é o par que faz a máquina abrir a versão nova sem
# ninguém clicar em nada.
tmp_shell="$(mktemp)"
if [ "$(baixar "$SITE/" "$tmp_shell")" = "0" ]; then
  carimbo_servido="$(sed -n "s/.*__VOOALTO_CARIMBO_MODULOS__='\([0-9a-zA-Z@_-]*\)'.*/\1/p" "$tmp_shell" | head -1)"
  carimbo_repo="$(sed -n "s/.*__VOOALTO_CARIMBO_MODULOS__='\([0-9a-zA-Z@_-]*\)'.*/\1/p" "$APP/index.html" | head -1)"
  if [ -z "$carimbo_servido" ] || [ -z "$carimbo_repo" ]; then
    FALHAS+=("carimbo: shell servido='${carimbo_servido:-?}' repo='${carimbo_repo:-?}' — falta o carimbo")
  elif [ "$carimbo_servido" != "$carimbo_repo" ]; then
    FALHAS+=("carimbo: shell servido usa '$carimbo_servido', o repo tem '$carimbo_repo'")
  elif printf '%s' "$carimbo_servido" | grep -q '@'; then
    FALHAS+=("carimbo: o shell publicado ainda traz o token do fonte ('$carimbo_servido'); rode npm run build")
  else
    echo "  ✓ carimbo dos módulos — $carimbo_servido"
  fi
else
  FALHAS+=("carimbo: não consegui baixar o shell publicado")
fi
rm -f "$tmp_shell"

# --- veredito -------------------------------------------------------------
for a in "${AVISOS[@]:-}"; do [ -n "$a" ] && echo "  ⚠ $a"; done
if [ "${#FALHAS[@]}" -gt 0 ]; then
  echo
  for f in "${FALHAS[@]}"; do echo "::error title=Publicação divergente::$f"; done
  echo
  echo "O que fazer:"
  echo "  1) o commit está no main?   git log origin/main --oneline -1"
  echo "  2) o bundle é do fonte atual? cd $(basename "$REPO") && python3 tools/atualizar_contrato.py"
  echo "  3) regerar sw.js e carimbo?  npm run build && git commit -am 'build' && git push"
  echo "  4) o CI passou?              gh run list --branch main"
  exit 1
fi
echo "  ✓ publicação confere com o repositório"
