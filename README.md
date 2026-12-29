# VOOALTO — aplicativo de Ficha Técnica, Orçamento e Contrato

Sistema local (100% offline, roda no navegador) para produzir a **ficha técnica
de produção**, a **proposta de venda** e o **documento contratual** de uniformes.

## Versão em desenvolvimento: **V10**

```
VERSAO_10_0/                    ← única versão do app
  ATUALIZACAO_V10/              app (é esta pasta que o servidor local serve)
    index.html                  shell: barra do topo + 4 ferramentas em tela cheia
    criador_ficha_tecnica/      módulo 1 — folha(s) A4 de produção
    criador_orcamento/          módulo 2 — proposta de venda A4
    criador_recibo/             módulo 3 — recibo de pagamento A4 (versão de teste)
    criador_ficha_rapida/       módulo 1b — ficha de 1 página, ARQUIVO ÚNICO portátil
    criador_contrato/           módulo 4 — contrato em .docx/.pdf (ver abaixo)
    manual.html                 manual completo
    mockup/                     estúdio da peça (camiseta) + render vetorial
    limpar_cache.html           apaga só o cache do service worker
    zerar_dados.html            apaga os dados (duas confirmações)
    manifest.webmanifest        identidade PWA
    version.json                app + versão (fonte única, lida pelos 2 servidores)
    sw.js                       cache offline (GERADO pelo build)
    server.js / server.py       servidor local em 127.0.0.1:4800
    instalar_e_abrir_V10.bat    inicializador Windows
    assets/  icons/             bibliotecas, fontes, logos e ícones locais
  build_v10_pwa.py              gera o sw.js e o VOOALTO_V10_PWA.zip
  tools/atualizar_contrato.py   copia+corrige o motor de contratos para o app
  tests/                        suíte automatizada (jsdom + unittest)
  PLANO_V10.md                  arquitetura do sistema como ele é hoje
  PLANO_ESTUDIO_MOCKUP.md       plano de melhoria do estúdio do mockup
  CHANGELOG_V10.md              o que mudou em cada versão

documento-contratual/           projeto-fonte do motor de contratos (React + TS)
  Abrir_Sistema_Vooalto.html    artefato autônomo — é o que a V10 embarca
  web/  docs/  contratos/       código, build estático e contratos de exemplo
```

Para usar o app **não** é preciso instalar nada além de um navegador: o `.bat`
sobe o servidor com Node.js **ou** com Python 3.10+ (o que existir na máquina;
Node tem preferência). Node só é obrigatório para desenvolver e rodar os testes.

As pastas das versões V5, V6, V7, V8 e V9 foram removidas; o conteúdo da V9 é a
base da V10. A V10 usa o **mesmo endereço** (`http://localhost:4800/`) e as
**mesmas chaves de dados** — quem atualiza não perde ficha, rascunho, orçamento
nem o estado do contrato.

## Orientações ao cliente (página opcional)

A galeria `orientacoes/` apresenta **10 modelos A4**, com a logomarca Vooalto e
fundo totalmente branco e cinco lembretes curtos: tecidos e prazos, aplicações e
arte, tamanho das aplicações, grade de tamanhos e babylook/tradicional. Ela abre
pelo botão **Orientações** no aplicativo ou
pelo link **Ver modelos** na Ficha Técnica e no Orçamento. O **modelo 05 —
Passo a passo** já vem selecionado. A inclusão é independente em cada documento
e começa desligada; toda exportação de pedido (PDF ou PNG) pergunta se a página
deve ser adicionada. A resposta vale só para aquela exportação. A galeria também
permite comparar dois modelos e imprimir todos ou apenas um (no navegador,
escolha **Salvar como PDF**).

Para abrir a galeria diretamente na prévia de desenvolvimento:
`VOOALTO_PREVIEW_HOME=orientacoes python3 VERSAO_10_0/tools/servir_preview.py`.

## Opções salvas no Orçamento (V10.23)

Os campos **Modelo**, **Tecido** e **Descrição** dos itens agora têm
**opções salvas**: ao clicar no campo, aparecem chips com os valores que você
usa — o sistema **aprende sozinho** (conta os usos e ordena pelos mais
frequentes, também nas células editáveis da folha A4 e no autosave/rascunho).
Você pode **adicionar** opções à mão (chip **+ Nova** ou o botão **✨ Opções
salvas**) e **remover** qualquer uma (✕ no hover) — a removida não volta por
conta própria, só se você adicionar de novo. As opções ficam neste navegador
(`vooalto_orc_sugestoes_v1`) e entram no backup completo do sistema.

## Visualizador de modelos do menu lateral (V10.27)

O menu da Ficha Técnica é **montável**: blocos (preenchimento rápido,
orientações, rascunho, minhas fichas, ajustes e rodapé de ações) combinados
em **10 estruturas reais** — ordem, agrupamento, hierarquia e rodapé mudam de
fato, não só o visual. O padrão é **10 · Zebra Vooalto** (escolha definida em
V10.27.1: papel, preto e rosa, a identidade da proposta de venda);
**01 · Fluxo guiado** (passos numerados) e **02 · Clássico** (o menu de
antes) continuam disponíveis no seletor. A troca acontece **dentro do app**:
botão **🎨** no pé do menu abre o seletor com prévias e **Aplicar** re-monta
na hora (a escolha fica salva no navegador, em `vooalto_menu_lateral_layout`).
Todas as funções continuam em todos os layouts (rascunho, busca, backup,
nuvem, undo/redo, temas) e os ids reais do menu são preservados um a um. A
galeria `menu_modelos/` mostra as mesmas 10 estruturas montadas pelos mesmos
blocos e abre pelo seletor ou por
`VOOALTO_PREVIEW_HOME=menu_modelos python3 VERSAO_10_0/tools/servir_preview.py`.

## Sistemas avulsos: DACE e Postagem (V10.23)

Os conversores **DACE → etiqueta ZD220** (`criador_dace_zd220/`) e **etiqueta
dos Correios → ZD220** (`criador_etiqueta_postagem/`) **saíram do sistema
principal** — não há mais aba, iframe ou rota no shell. Continuam no
aplicativo como ferramentas avulsas: abra o `index.html` de cada pasta
diretamente (offline, pelo navegador) quando precisar deles. Os testes dos
dois módulos seguem na suíte.

## As cinco ferramentas

| Aba | O que faz | Carrega |
|---|---|---|
| 📋 Ficha Técnica | cliente, modelos, cores, medidas, artes e o estúdio do mockup; sai em A4 (PDF/PNG) | na abertura |
| ⚡ Ficha Rápida | **arquivo único e portátil** com o desenho da Ficha Técnica: cliente, grade PP…7G e arte; sai em A4 (PDF/PNG) | ao abrir a aba |
| 💰 Orçamento | proposta com itens, totais, destaques e assinatura; sai em A4 | ao abrir a aba |
| 🧾 Recibo **(teste)** | preenchimento manual completo ou importação opcional de ficha/PDF; pagamento total ou parcial, numeração própria e “já recebido” por código de ficha | ao abrir a aba |
| 📄 Contrato | arrasta a ficha ou a proposta em PDF e gera o contrato em .docx e .pdf | ao abrir a aba (bundle de ~10 MB) |

### ⚡ Ficha Rápida (V10.28)

É a quinta aba **e** um arquivo autônomo. `criador_ficha_rapida/index.html` não
referencia nada fora de si mesmo — nenhum `assets/`, nenhuma fonte baixada,
nenhuma biblioteca. Dá para copiar esse único `.html` para outra máquina, abrir
em `file://` ou embutir em outro sistema, e ele funciona sozinho. Mesmo assim
obedece as leis do Vooalto: a folha é branca nos dois temas, o painel aceita
`vooalto-theme` e `vooalto-backup-restaurado`, e tudo vive em **uma** chave
(`vooalto_ficha_rapida_v1`), que por ter prefixo `vooalto_` entra no Backup
Completo sem que nada precise ser ligado.

O visual é o da **Ficha Técnica**, de propósito, para não fugir do padrão: a
mesma folha `.sec` / `.sec-h` / `.sec-dot` com a barra degradê e o ponto rosa, os
mesmos campos `.dc-cell` / `.dc-lbl` / `.dc-inp` editáveis na folha, a mesma grade
`.gt` / `.gi` (célula preenchida vira chip escuro) e o mesmo menu lateral
`.sb-logo` / `.sb-section-title` / `.sb-btn` / `.sb-footer` / `.sb-save`. Os
**valores** dessas regras estão copiados para dentro do arquivo — inclusive a
logo e a Poppins do sistema, embutidas em base64 — porque importar a CSS do
vizinho acabaria com a portabilidade. O teste `test_ficha_rapida_v10.js` compara
classe por classe e token por token com `criador_ficha_tecnica/index.html` e com
`assets/tema-v10.css`, para que "fugir do padrão" passe a falhar em teste.

Tem três coisas e só: **cliente** (o campo é a própria folha), **grade de
tamanhos** (as 10 colunas PP P M G GG 3G 4G 5G 6G 7G × as linhas Masculino ·
Baby look fem. · Infantil, com total por linha, por tamanho e geral) e **área da
arte** (a imagem fica presa dentro do retângulo: conter/preencher, tamanho,
arraste e ⊕ Centro; entra por botão, arrastar-e-soltar ou Ctrl+V). Imagem é
reduzida para no máximo 1400 px e recomprimida antes de guardar; se não couber no
armazenamento, a arte fica naquela sessão e o texto é guardado mesmo assim — e
quando não há armazenamento nenhum (arquivo aberto sem servidor) o menu diz
"sem armazenamento aqui" em vez de fingir que guardou. PDF pela impressão do
navegador e **PNG desenhado à mão em `<canvas>`** (sem `html2canvas`), a
1588×2246, com as seções, os chips e o fio rosa do rodapé reproduzidos.

Não tem — de propósito — tecido, cor, paleta, tabela de medidas, observações,
prazo, aviso, separador, número na nuvem, CEP, assinatura nem orientações.

O Recibo é o módulo de **versão de teste** (V10.6.5): permite iniciar sem ficha
pelo botão **✍️ Preencher manualmente** e digitar o código da ficha, cliente,
itens, total e pagamento. O PDF/.json é apenas um atalho; o recibo não altera
ficha nem orçamento. O pé da folha leva a **assinatura da empresa** (Ésio
Francisco / VOOALTO UNIFORMES), a mesma imagem usada no Contrato; a faixa
preta mostra o código da ficha quando informado, ou o número do recibo.
Detalhes em `VERSAO_10_0/CHANGELOG_V10.md` (V10.6.5).

O módulo de contrato é o app `documento-contratual/` embarcado: leitura de PDF e
OCR acontecem **no navegador**, nada é enviado para fora. Ele **não** é copiado à
mão — `tools/atualizar_contrato.py` copia e aplica a correção obrigatória do
limpador de cache (sem ela, o contrato apagaria o precache da V10 na primeira
abertura). Detalhes em `VERSAO_10_0/PLANO_V10.md` §13.

## Onde mexer no projeto

| Pasta | O que editar nela |
|---|---|
| `VERSAO_10_0/ATUALIZACAO_V10/` | Módulos do app, recursos compartilhados e servidores locais. Os caminhos são usados pelo instalador e pelo site publicado. |
| `VERSAO_10_0/tests/` e `VERSAO_10_0/tools/` | Testes e ferramentas de manutenção da V10. |
| `VERSAO_10_0/demos/` | Demonstrações avulsas, fora do aplicativo e do ZIP de distribuição. |
| `documento-contratual/web/` | Código-fonte, testes e build do motor de contratos. |
| `supabase/` | Função que serve o site e migrações do banco. |

Não edite manualmente os artefatos do motor de contratos: `documento-contratual/docs/`,
`documento-contratual/Abrir_Sistema_Vooalto.html` e
`VERSAO_10_0/ATUALIZACAO_V10/criador_contrato/index.html`. Depois de alterar o
código-fonte do motor, rode `npm run build` em `documento-contratual/web/`.
Em seguida, rode `python tools/atualizar_contrato.py` e `npm run build` em
`VERSAO_10_0/` para atualizar o módulo embarcado e o cache offline.

## Rodar

Windows (uso normal): dois cliques em `instalar_e_abrir_V10.bat` dentro de
`ATUALIZACAO_V10/`.

Desenvolvimento:

```bash
cd VERSAO_10_0
npm install            # Node 20+ (jsdom é a única dependência)
npm test               # suíte JS (jsdom) — 32 suítes
npm run test:python    # build, contrato, identidade e servidor (Python 3.10+)
npm run build          # regenera sw.js e o ZIP de distribuição

# uma suíte só, enquanto trabalha num módulo:
node tests/test_contrato_v10.js

# atualizar o motor de contratos depois de mexer em documento-contratual/:
python3 tools/atualizar_contrato.py && npm run build

# preview no navegador (0.0.0.0:8080):
python3 tools/servir_preview.py
```

**`sw.js` e o ZIP são gerados**, não editados à mão. Mudou qualquer arquivo de
`ATUALIZACAO_V10/`, rode `npm run build`: o hash do conteúdo muda, o service
worker novo assume e quem já usa o app recebe a atualização. O CI
(`.github/workflows/ci.yml`) falha se o `sw.js` commitado estiver fora de
sincronia. O ZIP não é versionado (sai como artefato de release).

O bundle do contrato entra no precache em **segunda fase** (`PRECACHE_PESADOS`,
arquivos acima de 2 MB): `cache.addAll()` é atômico e uma falha em 10 MB
derrubaria a instalação inteira do service worker.

## No ar (PWA instalável)

O app também fica publicado, sem depender de nenhum computador ligado:

```
https://eeurdquvrdmoyjgzgpac.supabase.co/functions/v1/site/        ← o app
https://eeurdquvrdmoyjgzgpac.supabase.co/functions/v1/site/home    ← capa para instalar
```

A publicação é a Edge Function `site` (fonte em `supabase/functions/site/`), que
lê os arquivos do GitHub `main` — **`git push` na `main` publica**. O servidor
local (`127.0.0.1:4800`) continua funcionando igual; é o mesmo app.

Duas armadilhas do Supabase medidas e contornadas (estão em
`supabase/functions/site/README.md`): `text/html` minúsculo vira `text/plain`
(sai como `Text/HTML`) e URL terminada em `.html` é forçada a `text/plain` (a
capa é servida em `/site/home`).

O **número da ficha** é único entre máquinas: a reserva vive no Supabase
(`vooalto_numeros`), começa em **3388** e nunca repete — se o número estiver em
uso ou em backup de outro aparelho, o app pega o próximo livre. Sem internet ele
reserva localmente e sincroniza depois.

## Documentos

- `VERSAO_10_0/PLANO_V10.md` — como o sistema é por dentro (módulos, dados,
  temas, PWA, servidor, testes, integração do contrato) e o que **não** fazer.
- `VERSAO_10_0/PLANO_ESTUDIO_MOCKUP.md` — plano do **sistema de modificação da
  peça** (área do mockup + Estúdio da Peça): o que existe, as lacunas em
  relação às ferramentas do Canva e o backlog priorizado.
- `VERSAO_10_0/CHANGELOG_V10.md` — o que mudou, com a causa de cada correção.
- `VERSAO_10_0/ATUALIZACAO_V10/README.txt` — guia rápido do usuário final.
- `documento-contratual/INTEGRACAO.md` — como o motor de contratos se integra.

## Licença

O repositório ainda **não tem licença definida** (sem `LICENSE`): o código está
sob copyright do autor, todos os direitos reservados. Se o app for distribuído
a clientes, vale escolher uma licença antes disso.
