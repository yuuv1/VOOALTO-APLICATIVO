## V10.28.0 — Ficha Rápida: um arquivo portátil com a cara da Ficha Técnica (2026-12-29)

**O pedido:** “criar um módulo Ficha Rápida em arquivo HTML único e portátil”
— cliente, grade de tamanhos e um retângulo de arte, e nada mais. Depois, a
correção que manda neste registro: *“precisava ser num layout bem semelhante ao
da ficha técnica normal, pra não fugir do padrão.”*

É a quinta aba do sistema (`criador_ficha_rapida/index.html`), com uma promessa
que nenhum outro módulo faz: **o arquivo é ele próprio**. Nada de `../assets/`,
nada de fonte baixada, nada de biblioteca. Copie o `index.html` para uma mesa,
abra em `file://` ou embuta em outro sistema — funciona, e sem erro no console.

### 1. O desenho é o da Ficha Técnica, classe por classe

A folha e a barra lateral não foram inventadas: elas reproduzem o vocabulário do
`criador_ficha_tecnica`, com os **valores copiados** (importar a CSS do vizinho
quebraria a portabilidade).

- **Tokens** — `--v10-*` do `assets/tema-v10.css` (os dois temas), os aliases
  `--sb-*` do menu e as variáveis da folha `--az #1E2937`, `--ro #D4187A`,
  `--bd #D1D5DB`, `--bg #F9FAFB`, `--tx #1a1a2e`.
- **Cabeçalho da folha** — `.header` de 56 px com a logo (182×52), `.hdr-titulo`
  em caixa alta com `letter-spacing:2px` e a coluna `.info-lbl` +
  `.info-box` / `.info-box.dest` (aqui: Data de Emissão e Peças).
- **Seções** — `.sec` / `.sec-h` (o degradê `--azc`→`#F1F5FB`) / `.sec-dot`
  (o ponto rosa) / `.sec-title` / `.sec-body`, com as folgas da Ficha:
  `2,5mm` depois do cabeçalho e `2mm` entre seções. São três: **Dados do
  Cliente**, **Área da Arte**, **Grade da Produção**.
- **Campos** — `.dc-grid-r1` / `.dc-cell` / `.dc-lbl` / `.dc-inp`, o
  contenteditable com `data-ph` (o placeholder some na impressão, como lá).
- **Grade** — `.grade-wrap` / `.grade-tables` / `.gt` / `.gi`, com as **mesmas
  10 colunas PP P M G GG 3G 4G 5G 6G 7G** e as **mesmas três linhas** da Ficha
  (Masculino · Baby look fem. · Infantil). Célula preenchida vira chip escuro
  (`.gi.v`), linha tem total, coluna tem total, o rodapé da tabela fecha tudo.
- **Pé da folha** — `.rodape` / `.rod-marca` / `.rod-linha` / `.rod-num`, o fio
  rosa degradê no meio, 5,5 px de tinta clara.
- **Barra lateral** — `#sidebar`, `.sb-logo*`, `.sb-scroll`, `.sb-section(-title
  /-desc)`, `.sb-btn`, `.sb-pair`, `.sb-export-row`, `.sb-divider`, `.sb-field`,
  `.sb-busca`, `.sb-hint`, `.sb-footer`, `.sb-footer-btn`, `.sb-save` e a caixa
  de número grande `.sb-conta`, com os mesmos números da `.nuvem-conta` da Ficha.
- **Tipografia** — a Poppins do sistema (`assets/fonts/poppins-latin-*.woff2`,
  pesos 400/500/600/700) vem **embutida em base64**. Mesmos bytes, sem download.
- **Logo** — os mesmos `data:image/svg+xml;base64,…` da Ficha Técnica, inline.

**Isso agora é travado por teste.** A suíte lê `criador_ficha_tecnica/index.html`
e `assets/tema-v10.css` e confere, para cada classe e cada token, que ele existe
nos dois arquivos. Fugir do padrão deixa de ser algo que alguém tem de reparar.

### 2. O que tem na folha (e o que não tem)

- **Cliente** — o campo é a própria folha (`#fCliente`, `.dc-inp`
  contenteditable); o menu só espelha. Guarda **texto puro**, nunca HTML.
- **Grade de tamanhos** — linhas editáveis (⊕ adiciona, ✕ remove, teto de 12) ×
  10 colunas fixas, com total por linha, por tamanho e geral (“1 peça” no
  singular). Negativo e letra viram 0, decimal é truncado.
- **Área da arte** — uma `.sec` com o retângulo flexível dentro; a imagem fica
  presa **dentro** dele: Conter · Preencher, tamanho em %, arraste para
  posicionar e ⊕ Centro. Entra por botão, arrastar-e-soltar na folha ou **Ctrl+V**.

Não tem — de propósito — tecido, cor, paleta, tabela de medidas, observações,
prazo, aviso, separador, número na nuvem, CEP, assinatura nem orientações. Os
campos com dado da interface são exatamente três ids (`fCliente`, `iCliente`,
`iTheme`); há teste que conta.

### 3. As duas leis que o módulo não fere

- **A folha é papel.** `background:var(--v10-paper)` (`#ffffff`) e
  `color:var(--tx)`, com `color-scheme:light`; `--v10-paper` não é redefinido no
  tema escuro. Nenhuma regra `[data-theme]` alcança o interior da `.folha`. O
  `@media print` esconde `#sidebar`, toast, overlay e controles da folha, desfaz
  o `scale()` do palco e põe a folha em `210mm×296mm` com `@page{size:A4;margin:0}`
  (na tela são 794×1123 — a medida da Ficha).
- **Uma chave só:** `vooalto_ficha_rapida_v1` com `{cliente, grade,
  imagemDataUrl, imgConfig, atualizadoEm}`. O prefixo `vooalto_` faz ela entrar
  no Backup Completo e no *zerar dados* **sem tocar em nada** — nem no shell,
  nem na Ficha, nem no Orçamento. Nenhuma chave alheia é lida ou escrita.

### 4. Imagem: otimizar antes de guardar (a cota manda)

A foto é redimensionada para **no máximo 1400 px** no lado maior e recomprimida
(WebP quando o navegador sabe; senão JPEG com fundo branco, que não tem alfa), e
só re-codificada se isso realmente reduzir. Se ainda assim o `setItem` estourar,
**a arte fica só nesta sessão** e texto e grade são guardados do mesmo jeito —
com aviso na tela que **não é mais engolido** pela mensagem de sucesso.

Quando não há armazenamento nenhum (arquivo aberto sem servidor, origem nula), o
módulo não finge que guardou: o menu diz **“sem armazenamento aqui”** e o aviso
manda usar o PDF para não perder a folha.

### 5. PNG sem biblioteca

Sem `html2canvas` (seria arquivo externo), o PNG é **desenhado à mão** em
`<canvas>` a 2× da folha, reproduzindo o padrão novo: `.sec` com barra degradê e
ponto rosa (`arc`), `.dc-*` no campo de cliente, `.gt` com os chips escuros das
células preenchidas, o `tfoot` em fundo `--az` e o fio rosa do rodapé. A planta da
folha mora num lugar só (`geometriaFolha()`), e a arte usa a **mesma** `dimsArte()`
que a posiciona na tela — muda uma, mudam os dois. Como `letter-spacing` não
existe no canvas 2D, o texto espaçado é desenhado letra a letra (`espacar`).
Há um teto de 1,5 s: se uma imagem não disparar `load` nem `error`, o PNG sai sem
ela e avisa, em vez de deixar o botão mudo.

### 6. Integrado, mas independente

`data-modulo="ficha_rapida"` no `<body>` (o shell confere e cai no caminho real
da pasta se a rota publicada ainda não existir); `vooalto-theme` e
`vooalto-backup-restaurado` aceitos, **nenhuma outra mensagem**; trocar o tema
no módulo avisa o pai — e **só** se houver pai. Carrega sob demanda como os
outros (`data-src`). Em `file://` o `origin` é `null`: o `postMessage` usa `'*'`
nesse caso, e **todo** acesso a `localStorage` está dentro de `try`.

### Arquivos

`criador_ficha_rapida/index.html` (novo, arquivo único, ~137 KB com a logo e a
Poppins embutidas) · `index.html` (`PROJECTS`, botão, iframe) ·
`supabase/functions/site/index.ts` (rota `ficha-rapida`) ·
`tests/test_ficha_rapida_v10.js` · `CHANGELOG_V10.md` · `README.md`.

### Testes

`test_ficha_rapida_v10.js` — **242 verificações** em onze frentes: portabilidade
(nenhum `../`, nenhum `<script src>`, todo `url(` do CSS é `data:`, nenhuma URL
remota), **paridade com a Ficha Técnica e com o `tema-v10.css`**, cidadania do
V10 (folha-papel, A4, uma chave, só as duas mensagens), primeiro abrir, a conta
da grade, o guarda com autosave e cota, o *normalizar* de dado velho/corrompido,
a matemática do `contain`/`cover`, o tema e o backup restaurado, a impressão, o
PNG (desenhado de fato no canvas forjado, conferido call a call) e a abertura em
`file://` sem storage. A varredura de escopo roda numa vista **sem a CSS**, para
`border-color` não virar falso positivo de “campo de cor”.

`test_shell_v10.js` e `test_contrato_v10.js` contam **5 abas / 5 iframes**, e a
prova de `data-modulo` percorre as cinco pastas por um mapa `chave → pasta`.

Suítes JS: 48 (exit 0). Suíte Python: 18 OK. `sw.js` regenerado —
`criador_ficha_rapida/index.html` entra no precache (76 itens) e o carimbo dos
módulos acompanha; rodar o build duas vezes seguidas devolve `sw.js` e shell
byte por byte idênticos.

> **Depois de publicar:** a rota limpa `/site/ficha-rapida/` só vale quando a
> Edge Function for republicada (`tools/publicar_funcao_site.sh`). Até lá a aba
> funciona do mesmo jeito — o `conferirModuloCarregado` cai no caminho real da
> pasta. É o mecanismo da V10.22, feito para exatamente isto.

---

## V10.27.3 — Orçamento e Ficha: menos botão na tela, mais item à vista (2026-12-28)

**O pedido:** “atualiza pra mim essa área, diminui esses botões pra melhorar a
visualização dos itens” (os quatro botões abaixo da lista de itens) e o mesmo
critério aplicado na Ficha Técnica.

- **Uma linha no lugar de duas.** `Adicionar Item`, `Rascunho`,
  `Imagem na folha` e `Opções salvas` eram `.btn` normais (11px de padding,
  13,5px de letra) em duas linhas — cerca de 90px que empurravam a lista de
  itens para fora da barra lateral. Agora formam **uma faixa de 28px** com
  mini-botões (`➕ Novo item` · `💾 Rascunho` · `🖼 Imagem` · `✨ Opções`),
  no mesmo visual das ferramentas do acordeão (`+ Pág` / `Duplicar`).
- **Nada foi removido**: os quatro continuam chamando exatamente as mesmas
  funções (`addTableRow`, `salvarRascunhoOrcamento`, `orcImgEscolher`,
  `sugAbrirGestao`) e o `input#orcImgInput` segue no lugar.
- **O texto completo virou dica** (`title`) de cada botão, inclusive a dica do
  `Enter` no último campo, que continua criando o próximo item.
- Acessibilidade/impessão: a faixa ganha `:focus-visible` rosa e continua fora
  do PDF (a barra lateral inteira já é `display:none` no `@media print`).

**Ficha Técnica — o mesmo critério no rodapé e no par de backup.**

- **`Gerar recibo` + `Copiar mensagem` dividem a última fileira** (eram duas de
  32px) e **`Importar backup (.json)` + `Exportar só esta ficha` ficam lado a
  lado** (o `.sb-pair` estava empilhado). Volta ~70px de barra lateral para a
  lista de **Minhas fichas** e para o conteúdo de cima.
- Vale para os **11 menus** do seletor de layouts (a regra é do rodapé, não de
  um layout só). `Salvar ficha`, `Baixar (escolher páginas)` e a fileira
  `PDF | PNG` continuam inteiros; os invólucros próprios do Compacta
  (`.sb-foot-grid`) e do Duplo (`.sb-foot-barra`) seguem como estavam.
- Nenhum rótulo, `id` ou função mudou — só o arranjo. Na miniatura da galeria
  (`.mm-prev`, ~150px) o par continua empilhado, porque não comportaria os dois
  rótulos.
- Testes: `test_orc_v10.js` agora verifica a faixa compacta (4 mini-botões,
  mesmas funções, dicas preservadas, CSS 28px/10,5px e nenhum `.btn` grande
  sobrando na aba) e `test_menu_layouts_v10.js` verifica o rodapé em grade de
  duas colunas, o par de backup lado a lado e a prévia da galeria empilhada.

---

## V10.27.2 — Orientações: nada de perguntar a cada exportação; na ficha, 1ª ou última página (2026-12-28)

**O pedido:** tirar a página que pede pra incluir da parte do orçamento; na
ficha técnica, um botão pra alternar a página de orientações entre a primeira
e a última página, e um lugar fixo pra decidir manter a página ou não — sem
ficar perguntando a toda exportação.

- **Sem pergunta nos dois módulos.** O diálogo “Adicionar a página de
  orientações?” (Sim/Não a cada PDF/PNG) foi removido da Ficha e do Orçamento.
  O que vale agora é o **interruptor fixo** de cada módulo (“Incluir
  orientações no PDF”, no topo da barra lateral), salvo neste navegador:
  ligado, a página entra na exportação; desligado, não entra. O que está na
  tela é o que sai no arquivo.
- **Orçamento:** a exportação não pergunta mais; vale o interruptor fixo do
  orçamento e a página continua saindo **por último**, como antes.
- **Ficha técnica:** logo abaixo do interruptor, o botão segmentado
  **Posição: 1ª página | Última página** alterna onde a página sai — na
  prévia, no PDF (impressão) e nos PNGs (em 1º, o arquivo vira
  `Pag1_Orientacoes` e as folhas são renumeradas). A escolha fica salva
  (`fichaPosicao` em `vooalto_orientacoes_v1`, padrão **última página**, o
  comportamento de sempre) e os botões ficam desabilitados com a página
  desligada.
- A galeria de orientações teve os textos ajustados (“nada é perguntado ao
  exportar”; na ficha dá pra escolher 1ª/última) e o status agora mostra
  “Ficha técnica (1ª página)” ou “(última página)”.
- Testes: `test_orientacoes_v10.js` reescrito para o novo comportamento
  (exportação imediata sem diálogo nos dois módulos, interruptor fixo sem
  alteração pela exportação, botões de posição com persistência, página
  antes do rótulo da 1ª folha na ficha e regra de impressão sem página em
  branco).

---

## V10.27.1 — O menu padrão agora é o 10 · Zebra Vooalto (2026-12-17)

**Escolha do usuário** (“o 10 eu achei bacana, implementa ele”): a Ficha
Técnica abre com a estrutura **10 · Zebra Vooalto** — papel claro, cabeçalho
preto com corte diagonal rosa, seções em etiquetas pretas, botões “adesivo”
com contorno e sombra dura, rodapé preto. A identidade visual da proposta de
venda agora é a do menu, em qualquer tema do sistema (o Zebra tem paleta
própria).

- `partida()` do renderizador usa `'zebra'` como padrão (era `'fluxo'`);
  quem já escolheu outro modelo no 🎨 fica com a sua escolha.
- O seletor marca o Zebra como “✓ aplicado” quando não há escolha salva.
- As outras 9 estruturas continuam disponíveis — **02 · Clássico** devolve o
  menu de antes, **01 · Fluxo guiado** continua com os passos numerados.
- Testes atualizados (`test_menu_layouts_v10.js`), banner da galeria e README
  conferem o novo padrão; suíte verde.

---

## V10.27.0 — O menu lateral muda de estrutura de verdade: 10 layouts aplicáveis dentro do app (2026-12-17)

**O pedido:** a galeria da V10.26 mostrava 10 modelos, mas todos com a mesma
estrutura de sempre — “não quero só alterar o design, mas o geral em si”. Esta
versão refaz o menu da Ficha Técnica como um sistema **montável**: os blocos
(Preenchimento rápido, Orientações, Rascunho, Minhas fichas, Ajustes + rodapé
de ações) viram peças que **10 estruturas diferentes** combinam de formas
distintas — mudando ordem, agrupamento, hierarquia, textos e rodapé, não só
o visual.

### Como funciona

- **Padrão novo:** ao abrir, o menu vem na estrutura **01 · Fluxo guiado**
  (passos numerados: Preencher → Conferir → Guardar; rodapé em dois grupos
  rotulados, Entregar e Cobrar). Quem preferir, aplica **02 · Clássico**,
  que é exatamente a estrutura de antes.
- **Troca na hora, dentro do app:** o botão **🎨** no pé do menu abre o
  seletor com as 10 estruturas e prévias vivas; **Aplicar** re-monta o menu
  sem recarregar nada. A escolha fica em `vooalto_menu_lateral_layout`
  (navegador local) e o menu abre assim nas próximas vezes.
- **Nada quebra:** todos os ids reais (`#v8DraftBox`, `#v8FichasList`,
  `#cfgProxNum`, `#numNuvemBox`, `#fichaReadiness`, `#btnUndo`…) existem
  exatamente uma vez em **todos** os layouts; o estado vivo do menu (hora do
  rascunho, busca, lista, prontidão, undo/redo, pasta) é reaproveitado na
  troca; o controle de orientações é **re-inserido como nó vivo** (o módulo
  guarda a referência dele).
- **Largura acompanha:** o layout 07 · Painel duplo usa 430 px; os outros,
  296 px.

### As 10 estruturas

01 **Fluxo guiado** (padrão) · 02 **Clássico** (o de hoje) · 03 **Painel de
status** (hero do rascunho + grade 2×2 de saídas + ajustes recolhidos) ·
04 **Abas curtas** (Ações/Fichas/Ajustes — abas funcionam de verdade) ·
05 **Compacta densa** (tudo numa tela, rodapé em grade) · 06 **Assistente**
(conversa + barra de progresso) · 07 **Painel duplo** (duas colunas) ·
08 **Listão** (todas as ações numeradas na ordem de uso) · 09 **Cartões
didáticos** (cada ação com explicação) · 10 **Zebra Vooalto** (preto + rosa,
identidade da proposta).

Cada estrutura tem também **identidade visual própria** — não compartilham a
mesma roupa: trilha rosa com passos grandes (01), hero degradado rosa→preto
com tiles coloridos (03), segmentos grandes com painéis animados (04), cantos
retos com réguas (05), acento violeta com bolhas redondas (06), faixa de
cabeçalho e colunas divididas (07), linhas com régua e números quadrados
(08), tiles de ícone com explicação (09) e papel/preto/rosa com botões
“adesivo” (10). Essas variações valem igualmente no app e nas prévias da
galeria — o que se vê é o que se aplica.

### Arquivos

- **NOVO** `criador_ficha_tecnica/menu_layouts.js` — os blocos, os 10
  layouts, o CSS compartilhado e o motor de montagem (com modo AMOSTRA para
  prévias: ids trocados por `data-amostra`, cliques sem ação).
- `criador_ficha_tecnica/index.html` — renderizador + seletor no app; o HTML
  estático continua no lugar como layout Clássico e fallback sem JS.
- `menu_modelos/index.html` — a galeria agora monta as prévias com os
  mesmos blocos do app (o que se vê é o que se aplica) e grava a mesma chave.
- Testes: **NOVO** `tests/test_menu_layouts_v10.js` (os 10 layouts preservam
  todos os ids, descrições, botões e o rodapé; troca ao vivo; abas; largura;
  persistência) e `tests/test_menu_modelos_v10.js` refeito. Suíte completa
  verde.

---

## V10.26.0 — Opções salvas no Orçamento, DACE/Postagem avulsas e o Visualizador do menu lateral (2026-12-17)

Três melhorias em uma versão: as sugestões que o Orçamento aprende sozinho, a
separação das etiquetas DACE/Postagem do sistema principal e a galeria com 10
modelos para escolher o novo estilo do menu da Ficha Técnica.

### 1. Opções salvas nos campos Modelo · Tecido · Descrição (Orçamento)

Os três campos de texto dos itens ganharam **opções salvas** — chips que
aparecem embaixo do campo quando ele está focado:

- **O sistema aprende por conta própria:** cada valor terminado de digitar
  entra na lista com contagem de usos (ao sair do campo, ao editar a célula
  da folha A4, ao salvar rascunho e no autosave). Os mais usados aparecem
  primeiro; enquanto você digita, as chips filtram sozinhas.
- **Adicionar à mão:** chip **+ Nova** (aproveita o que já está digitado) ou
  a janela **✨ Opções salvas** (no painel de itens) com as três listas lado a
  lado, adicionar, remover e “limpar aprendidas” (mantém as fixas).
- **Remover:** o ✕ no hover apaga a opção e ela **não volta por conta
  própria** (fica banida); só reaparece se você adicionar de novo. Cada uso é
  contado uma vez por minuto, para não inflar com digitação devagar.
- **Semeadura inicial:** na primeira abertura a lista já vem com as opções da
  proposta padrão (GOLA O MANGA CURTA RAGLAN · MALHA FRIA PV · SILK DIGITAL
  FRENTE), todas removíveis.
- Guardadas em `vooalto_orc_sugestoes_v1` (navegador local); o autosave da
  abertura grava a lista semeada — nunca um `null`. Testes:
  `tests/test_orc_sugestoes_v10.js` (34 verificações).

### 2. DACE e Postagem saíram do sistema principal

Por decisão de organização, os dois conversores de etiqueta para a ZD220 não
fazem mais parte do shell:

- Sem aba, iframe, entrada no `PROJECTS`, item de ajuda ou tour — o topo agora
  tem **quatro ferramentas** (Ficha, Orçamento, Recibo, Contrato).
- As pastas `criador_dace_zd220/` e `criador_etiqueta_postagem/` **continuam
  no aplicativo**, completas e funcionando offline como sistemas avulsos: é
  só abrir o `index.html` de cada pasta pelo navegador.
- `sw.js` continua gerado pelo `build_v10_pwa.py`, que varre a pasta inteira —
  os avulsos seguem no pacote offline.
- Testes atualizados: `test_shell_v10.js`, `test_contrato_v10.js` e
  `test_etiqueta_postagem_v10.js` agora **exigem** que o shell NÃO tenha as
  abas; os motores continuam com toda a prova de regressão.
- Bônus de robustez: `tools/conferir_regressao_dace.js` pulava mal quando o
  commit-baseline não existe no clone (a prova caía para o HEAD e comparava
  o motor com ele mesmo); agora detecta o caso e marca a verificação como
  SKIP em vez de falhar.

### 3. Visualizador de modelos do menu lateral

Nova página autônoma `menu_modelos/index.html` com **10 modelos prontos**
para substituir o menu da Ficha Técnica:

01 Cartões didáticos · 02 Trilha numerada · 03 Abas compactas · 04 Painel de
status · 05 Duotone pastel · 06 Neon vidro · 07 Compacta densa · 08
Assistente amigável · 09 Painel duplo · 10 Zebra Vooalto.

- Cada cartão é uma **prévia viva e rolável** do menu inteiro, com o mesmo
  conteúdo de sempre (preenchimento rápido, nova ficha, orientações,
  rascunho, minhas fichas, ajustes, salvar/baixar/PDF/PNG/recibo/mensagem) e
  o mesmo nível de acessibilidade (foco visível, títulos explicativos).
- A página tem tema claro/escuro próprio, modal **Ver grande** (Esc fecha) e
  o botão **✓ Escolher este modelo**, que registra a escolha em
  `vooalto_menu_lateral_modelo` e mostra o selo “Escolhido” no cartão.
- A abas do modelo 03 **funcionam dentro da prévia** (clique troca de painel).
- Abre pelo **botão 🎨 no pé do menu** da Ficha Técnica
  (`abrirModelosMenu()`, com fallback para a mesma aba) ou direto pelo
  arquivo. A substituição de verdade do menu é aplicada depois da escolha.
- Testes: `tests/test_menu_modelos_v10.js` (21 verificações), incluso no
  `npm test`.

### 4. Ferramentas

`tools/servir_preview.py` aceita agora `VOOALTO_PREVIEW_HOME=<qualquer pasta>
com index.html` (era fixo em `orientacoes`) — `menu_modelos` abre a galeria
na raiz da prévia.

---

## V10.25.2 — Postagem: a etiqueta que chega só desenhada agora sai igual ao papel (2026-12-09)

**O que aconteceu:** a etiqueta dos Correios nem sempre vem com **texto**.
Quando o transportador entrega o arquivo com o desenho já pronto (o
endereço, a chave e os códigos em vetor), não existe uma linha de texto
para ler — e o motor, que trabalha lendo o texto e redesenhando, **recusava
o arquivo**.

Agora essa etiqueta é **reproduzida**: a região da folha é desenhada na
folha de 100×150 mm, no mesmo tamanho e no mesmo lugar. O que sai é o que
o transportador desenhou — o papel vai para o pacote como veio.

### 1. O modo retrato

Uma caixa da folha **sem nenhum texto**, mas com desenho (imagens ou
códigos), é tratada como etiqueta:

- o motor **rasteriza a região** da folha (203 dpi, a resolução da ZD220);
- o **PDF** recebe essa imagem no tamanho original (99 mm de largura, os
  136,5 mm do papel);
- o **ZPL** recebe o mesmo desenho como campo gráfico `^GFA` — 792×1091
  pontos, 108009 bytes, exatamente o bitmap da etiqueta.

O `^GFA` foi conferido **lido de volta**: o hexadecimal que vai para a
impressora, decodificado, dá a etiqueta desenhada — não um campo em
branco nem um borrão.

### 2. A DACE desenhada ao lado

Na folha normal a DACE é achada pelo **título** ("DACE RESUMIDA"). Na
folha desenhada não há título: a DACE é a **caixa ao lado** da caixa da
postagem, na mesma altura. É essa caixa que vira a etiqueta seguinte (do
tipo `dace`), e ela sai como página própria — igual à DACE separada de
antes.

### 3. A chave de acesso sai do código

Sem texto, a chave de 44 dígitos vem do **QR** (dentro da URL
`...qrcode?chDCe=<44 dígitos>&tpAmb=1`) ou do **código de barras** da
DACE. A chave é a informação fiscal da etiqueta — sem ela a postagem
perdia o valor.

> Esse recurso é **só do modo retrato**. Numa etiqueta com texto, a chave
> continua vindo do texto: se ela não estiver lá, é porque a folha não tem
> DACE, e não se inventa uma a partir do QR (aí a etiqueta de postagem
> perderia a reserva de ficar sem chave).

### 4. Bug corrigido: as imagens saíam no lugar errado

A composição das matrizes do PDF estava **invertida**. No PDF, um `cm`
novo entra pela **direita** (`CTM' = M × CTM`) — ou seja, ele age no
ponto *antes* da matriz já acumulada. Feito ao contrário, a escala e o
espelho do desenho (`0,75 0 0 -0,75 0 841,92 cm`) eram aplicados antes da
escala da imagem, e o QR e os códigos saíam em um lugar absurdo (y = 81327
numa página de 841). Era esse o defeito que impedia a etiqueta desenhada
de ser lida.

### O que NÃO mudou

O modo padrão, os códigos, as margens, a resolução (203/300 dpi), a
inversão de 180°, a DACE separada e o caminho da Zebra: **nada**. A prova
de não-regressão do modo padrão continua verde (10 verificações) e a
etiqueta com texto continua saindo **remontada a partir do texto** —
com nome, endereço e chave.

### As provas

| suíte | verificações |
|---|---|
| etiqueta com texto (a de sempre) | 58 OK |
| multi/separada | 83 OK |
| **modo retrato (nova)** | **57 OK** |
| Zebra | 63 OK |
| navegador (harness) | 50 OK |
| não-regressão do modo padrão | 10 OK |

A amostra do modo retrato (`samples/exemplo_desenhado.pdf`) é
**sintética** — feita pelo `tools/gerar_exemplo_desenhado.py`, sem nenhum
dado de cliente no repositório.

### Como conferir no papel

1. Abra a etiqueta dos Correios que vem **só desenhada**.
2. A tela deve mostrar **duas** páginas: a postagem e a DACE.
3. O ZPL sai como `^GFA` (o desenho vai como bitmap) e cabe na folha de
   100×150 mm.
4. Na ZD220, a etiqueta tem que sair **do mesmo tamanho do papel** — 99 mm
   de largura, não encolhida nem centralizada.

---

## V10.25.1 — Zebra: a conexão agora é pela interface certa, e o erro diz o que fazer (2026-12-09)

**O que aconteceu:** a V10.25.0 foi publicada, a pessoa testou na ZD220
de verdade e a conexão **falhou**. A tela mostrava só isto:

```
Não conectado: Failed to execute 'requestPort' on 'Serial': No port selected by user.
```

Duas causas, uma por cima da outra.

### 1. O erro que aparecia não era o erro real

O fluxo antigo tentava a USB e, se ela falhasse, abria a janela da porta
COM. Ao **cancelar** essa janela, a mensagem do cancelamento **sobrescrevia**
o erro técnico da USB. O resultado era uma tela que accuse a pessoa de
ter cancelado, escondendo o motivo real: o driver da Zebra estava com a
impressora presa.

Agora o erro técnico tem **precedência**: se a USB falhou por um motivo
de verdade, é esse erro que aparece — o cancelamento da porta COM não
mascara mais nada.

### 2. A ZD220 é um dispositivo USB COMPOSTO

A ZD220 não é uma impressora USB simples. Ela tem **duas** interfaces:

| interface | classe | quem usa |
|---|---|---|
| 0 | 7 (USB Printer) | **o driver da Zebra no Windows** |
| 1 | 255 (específica do fabricante) | **a Zebra — é por aqui que entra o ZPL** |

O código pegava a **primeira** interface com endpoint de saída — a da
impressora — e o Windows respondia *"access denied"*, porque o driver
dela já estava com ela. A etiqueta nunca saía.

Agora o módulo:

- levanta **todas** as interfaces com endpoint de saída;
- põe a da **Zebra (classe 255) na frente**;
- reivindica uma por uma, até uma dar certo;
- e, na hora de enviar, se a interface escolhida recusar, **tenta as
  outras** (com o `alternate` certo, quando a impressora tem).

### 3. Botões separados, e a porta COM com velocidade

- **Conectar por USB** — abre só a janela da USB.
- **Conectar pela porta COM** — abre só a janela da porta COM.

Não é mais uma janela atrás da outra. E a **velocidade** da porta COM
entrou na tela (9600 é o padrão de fábrica da Zebra — se alguém mudou
no menu da impressora, é só trocar) e fica guardada, para a impressão
automática usar a mesma.

### 4. A reconexão volta pelo mesmo caminho, e a Zebra vem primeiro

- O **modo que funcionou por último** (USB ou porta COM) fica guardado: a
  impressão automática reconecta nele, sem trocar de porta por baixo dos
  panos.
- Se houver **mais de um aparelho autorizado** no navegador, a **Zebra é
  a escolhida** — não um teclado ou outro pendrive que esteja na lista.

### 5. Bug corrigido: a reconexão automática estava quebrada

Ao abrir o app, o botão "Imprimir na Zebra assim que gerar" reconecta
sozinho na impressora já autorizada. Esse caminho chamava uma função
que **não existia mais** — então o reconectar automático **nunca**
funcionou, e o "só jogar o arquivo e imprimir" nunca chegou a rodar.

### 6. As mensagens agora são frases

| antes | agora |
|---|---|
| `Failed to execute 'claimInterface' on 'USBDevice': Access denied` | *"O Windows está com a interface da impressora presa pelo driver da Zebra. Use a porta COM (botão "Conectar pela porta COM") ou mande o ZPL pelo Zebra Setup Utilities."* |
| `Failed to execute 'requestPort' on 'Serial': No port selected by user` | *"A janela de escolha foi cancelada. Nada foi conectado."* |
| `NetworkError: the device was disconnected` | *"A impressora não respondeu (cabo solto, ela desligou ou a porta mudou). Reconecte o cabo e aperte "Conectar" de novo."* |

### O que NÃO mudou

O modo padrão, o conteúdo dos documentos, os códigos, as margens, a
resolução (203/300 dpi), a inversão de 180° e a DACE separada: **nada**.
A prova de não-regressão do modo padrão continua verde (10 verificações),
e a da Zebra ganhou **19 verificações** (63 no total — as novas provam a
interface da Zebra, a precedência do erro, o cancelamento, a reconexão e a
velocidade da porta COM).

A prova de não-regressão do modo padrão foi **fixada** no commit da
V10.24.0: antes ela comparava com o `HEAD`, que depois da publicação
passou a ser o próprio novo — e a prova perdia o sentido.

---

## V10.25.0 — Zebra: a etiqueta sai do tamanho e do ângulo certos, e dá para imprimir sozinho (2026-12-09)

**O pedido:** *"dessa forma passa pra fazer despachos sem problemas? e é
possível automatizar de só jogar e ele imprimir de maneira correta na
zebra? ele imprime e tal mas fica totalmente errado na impressão — fica
pequeno e no ângulo errado"*.

A ZD220 é 4 polegadas, 203 dpi — a bobina de 100×150 mm cabe
perfeitamente. O que estava errado era o **caminho**.

### 1. Por que a etiqueta saía pequena e deitada

O PDF dos Correios aberto no **Zebra Designer** é *redesenhado* por ele:
o Designer precisa saber a escala, a resolução e a posição do conteúdo na
folha, e adivinhar isso dá etiqueta pequena e deitada. Quem imprime pelo
navegador (Ctrl+P) cai no mesmo problema — o navegador também escala.

O **ZPL** não tem esse problema: é a linguagem **nativa** da Zebra. Cada
comando diz exatamente onde cada coisa é desenhada, **em pontos**. Não há
escala a adivinhar nem ângulo a adivinhar.

### 2. O ZPL agora sai do mesmo tamanho que o PDF

O ZPL tinha dois defeitos que se somavam ao do caminho errado:

- a etiqueta de postagem ocupava só **110 mm** dos 150 mm da folha
  (faltava 40 mm no rodapé) — ela saía "pequena" de verdade;
- o bloco da chave media 24 mm no ZPL e 19,5 mm no PDF: os dois formatos
  usavam contas diferentes e iam saindo diferentes.

Agora a **medição dos blocos é uma só**, compartilhada entre o PDF e o ZPL
(`medirPostagem`). O mesmo desenho, a mesma altura, o mesmo lugar. As
provas:

| | PDF | ZPL |
|---|---|---|
| uma etiqueta | 128,9 mm | **129,3 mm** |
| postagem (DACE separada) | 134,2 mm | **134,5 mm** |
| DACE (DACE separada) | 142,5 mm | **141,3 mm** |

O PDF **não mudou** — a prova de não-regressão (`tools/conferir_regressao_dace.js`)
compara o PDF com o do commit anterior: mesmas páginas, mesmo texto nas
mesmas posições, mesmos desenhos.

### 3. O cabeçalho do ZPL ficou completo

Cada comando que muda o resultado agora está explícito:

```
^CI28      UTF-8 (os acentos do endereço)
^PW799     largura de impressão: 100 mm em 203 dpi
^LL1199    comprimento da etiqueta: 150 mm
^LH0,0     a origem (0,0) é o canto superior esquerdo
^LS0       sem deslocamento
^PON       orientação normal  (^POI = invertida, 180°)
^PQ1       uma cópia
^PR4       velocidade (4 ips = 102 mm/s, o padrão da ZD220)
^MD10      escurecimento
^CF0       fonte padrão escalável
```

O antigo `^M N` não é um comando do ZPL II — a impressora o ignorava.
Tirou.

### 4. Automatizar: soltar o arquivo e a etiqueta sai

A tela da Postagem ganhou o painel **🖨️ Zebra**:

- **Conectar a Zebra** — o navegador abre a lista de impressoras. É só
  na primeira vez; depois disso a permissão fica guardada;
- **Enviar para a Zebra** — o ZPL vai **cru** para a impressora: sem PDF,
  sem Zebra Designer, sem janela de impressão, sem driver instalado;
- **Imprimir na Zebra assim que gerar** — marca e pronto: é só soltar o
  PDF dos Correios que a etiqueta sai sozinha;
- **Etiqueta de teste** — uma folha com a borda da etiqueta, a palavra
  "CIMA" e uma régua de 20 mm. Em 5 segundos dá para conferir se a
  etiqueta saiu do tamanho certo e na orientação certa;
- **Inverter 180°** — para quando a bobina está montada de cabeça pra
  baixo;
- **Resolução** — 203 dpi (ZD220/ZD420) ou 300 dpi (ZD621/ZD420 300).

Duas portas, e as duas são tentadas: **WebUSB** (não precisa de driver) e
**Web Serial** (a porta COM da Zebra). As duas existem no Chrome e no
Edge; no Firefox e no Safari não existem — aí o caminho é baixar o ZPL e
mandar pelo Zebra Setup Utilities.

### 5. Despacho com duas etiquetas

Em **Como imprimir → Duas etiquetas** saem duas folhas por etiqueta: a de
postagem (endereço e códigos) e a da DACE (chave de acesso e QR). Uma e
uma, para o pacote — é o que o Correios pede.

### Provas

- `tests/test_etiqueta_zebra_v10.js` — **44 verificações** novas: o
  cabeçalho do ZPL, a igualdade de altura com o PDF, a resolução, a
  inversão, o painel da tela e o envio pela USB e pela porta serial (com
  as peças da Zebra falsificadas);
- harness de navegador: **52 verificações** (era 39);
- **1897 verificações JS** e **18 testes Python** verdes.

## V10.24.0 — Postagem: a DACE pode sair em etiqueta separada (2026-12-09)

**O pedido:** *"tem como gerar 2 etiquetas em páginas separadas? uma com a
postagem/endereço e códigos e outra com a DACE"*.

Até aqui a etiqueta de postagem saía **numa folha só**: o endereço do cliente
e a DACE (chave de acesso e QR) juntos, no rodapé da mesma etiqueta. Quem
entrega pelos Correios costuma precisar das **duas etiquetas separadas** — uma
é a etiqueta de endereço que vai no pacote, a outra é a DACE, o documento
fiscal.

### 1. A opção "Duas etiquetas"

A tela da Postagem ganhou um controle **Como imprimir**, logo abaixo do botão
de gerar:

- **Uma etiqueta** — o formato de sempre: endereço e DACE na mesma folha.
  É o **padrão**, e nada mudou nele;
- **Duas etiquetas** — uma folha de postagem (endereço e códigos) e outra
  folha com a DACE (chave de acesso, QR, remetente, destinatário,
  transportadora, modalidade e protocolo).

A escolha é **explícita**: o modo padrão continua sendo o de uma etiqueta, e
a divisão só acontece quando a pessoa marca a opção. A tela diz quantas
páginas saíram ("✓ 4 páginas de 100×150 mm (postagem + DACE) · 2 etiquetas").

### 2. O que muda em cada etiqueta

- A etiqueta de **postagem** sai **sem a chave e sem o QR** (eles vão para a
  etiqueta da DACE). O lugar que eles ocupavam não fica vazio: o símbolo 2D
  cresce, as barras crescem com ele e o texto ganha corpo — a etiqueta fica
  **maior** do que a de uma folha só (134,2 mm usados contra 128,9 mm);
- A etiqueta da **DACE** é desenhada do zero, com o **QR**, a **chave de
  acesso** em blocos de 11 dígitos (é assim que ela é lida), o remetente, o
  destinatário, a transportadora, a modalidade do transporte e o protocolo de
  autorização. O conteúdo é medido e depois desenhado no tamanho que cabe na
  folha — a etiqueta sai cheia, sem a metade de baixo vazia.

### 3. A reserva: se o PDF não tiver chave de DACE

Marcar "duas etiquetas" num PDF **sem chave de acesso** não pode fazer a chave
sumir do papel. Nesse caso:

- a etiqueta de postagem **continua com a chave dela**, exatamente igual à do
  modo de uma etiqueta só;
- **não** sai etiqueta de DACE (não há o que colocar nela);
- a tela **avisa**: *"Este PDF não tem chave de DACE, então saiu só a etiqueta
  de postagem."*

### 4. Nada do formato aprovado mudou

A prova é automática (`tools/conferir_regressao_dace.js`): o PDF do modo
padrão é comparado com o do commit anterior — **mesmas páginas, mesmo texto
nas mesmas posições, mesmos desenhos, mesmo ZPL**. O que mudou de verdade só
aparece quando a pessoa pede.

### Como usar

1. Abra a aba **Postagem** e solte o PDF da etiqueta;
2. Em **Como imprimir**, escolha **Duas etiquetas**;
3. **Gerar etiqueta 100×150**;
4. Baixe o PDF (ou use **Imprimir**): saem duas folhas de 100×150 mm por
   etiqueta — a de postagem e a da DACE.

O ZPL também sai: uma etiqueta por etiqueta, com a DACE em QR nativo
(`^BQN`), pronta para a ZD220.

## V10.23.0 — Postagem: várias etiquetas na folha, várias páginas no arquivo e impressão no tamanho certo (2026-12-09)

**O pedido:** *"tem como fazer um sistema que pegue mais de uma etiqueta
por folha? e também tem arquivo que vem com várias páginas"* e, logo depois:
*"ao clicar em imprimir não pega certo na etiqueta"*.

A V10.22.0 pegava **uma etiqueta por arquivo**. As duas falhas agora são
corrigidas, e a impressão deixou de depender do visualizador de PDF do
navegador.

### 1. Várias etiquetas na MESMA folha

Uma folha pode ter duas etiquetas empilhadas (é o que sai quando se pede
mais de uma via). O motor agora **separa** as etiquetas em vez de tratar a
folha inteira como uma só:

- a **moldura** de cada etiqueta é achada pelo desenho, e as que estão na
  faixa de cima e na de baixo viram **duas etiquetas distintas**;
- cada uma leva os **seus próprios dados**: DACE, destinatário, remetente,
  contrato, rastreio, CEP, chave de acesso e **QR próprio**;
- a **DACE resumida** (que fica ao lado, no painel dos Correios) é lida do
  lado certo: a de cima é da etiqueta de cima, a de baixo é da de baixo;
- o PDF gerado sai com **uma página por etiqueta**, cada uma de
  **100×150 mm**, na ordem em que apareceram na folha.

Dois defeitos apareceram só quando as duas etiquetas foram conferidas lado a
lado, e os dois estão corrigidos:

- **o QR da segunda etiqueta saía por cima do da primeira.** A causa era um
  laço interno de desenho que reaproveitava e sobrescrevia a variável de
  deslocamento vertical da etiqueta; o QR da de baixo era desenhado no lugar
  do da de cima. As duas imagens agora ficam em posições distintas
  (`y=238..292` e `y=1030..1084` na folha) e cada uma decodifica para a sua
  chave;
- **o motor tinha DUAS funções `converter`** — a segunda, antiga, sobrescrevia
  a implementação nova e fazia o PDF final sair com uma página só,
  repetindo a primeira etiqueta. A duplicata foi removida.

### 2. Várias PÁGINAS no mesmo arquivo

Existe arquivo dos Correios que vem com uma etiqueta **por página**. O motor
agora percorre **todas** as páginas do PDF de entrada, junta as etiquetas de
cada uma e gera a saída na ordem original — uma página de 100×150 mm por
etiqueta.

A ordem não depende mais do momento em que a validação de cada etiqueta
termina: cada uma devolve o próprio resultado e o conjunto é montado na
ordem da lista. (Empurrar o resultado para uma lista compartilhada dentro
do `then` misturava as etiquetas.)

### 3. A impressão sai no tamanho da etiqueta

O botão de imprimir abria o PDF gerado no **visualizador de PDF do
navegador**, que **ignora o `@page`**: encolhe a etiqueta para caber na
folha do papel e a centraliza. Daí o "não pega certo".

Agora a impressão monta uma **folha de dentro** (um iframe próprio, fora da
tela) com:

- `@page { size: 100mm 150mm; margin: 0 }` — a página é a etiqueta;
- cada etiqueta numa **`<div class="folha">`** de 100×150 mm, com
  `page-break-after` entre elas — **uma etiqueta por página impressa**;
- o conteúdo é a **imagem da etiqueta rasterizada** (300 dpi) do mesmo PDF
  gerado — e **não** o PDF no visualizador, que é justamente o que dava
  errado;
- o resto da tela é escondido na hora de imprimir, por precaução.

**Um detalhe que só apareceu olhando a imagem:** o PDF usa as fontes padrão
do PDF (Helvetica), que não vêm embutidas no arquivo. Na *leitura* isso não
importa (ali só interessam os códigos, que são vetores), mas na *impressão* o
texto tem que aparecer — e com a configuração de fonte que a leitura usava,
a imagem saía com as barras, o QR e as faixas pretas, **sem uma única
letra**. A impressão usa as fontes do sistema (que é o padrão do pdf.js no
navegador) e o texto sai.

### 4. Provas permanentes

- `tests/test_etiqueta_postagem_multi_v10.js` (nova, entra no `npm test`):
  **58 verificações** — a folha com duas etiquetas é lida como duas, com
  dados e QRs próprios; o arquivo de várias páginas é lido página a página;
  o PDF gerado tem uma página de 100×150 mm por etiqueta, na ordem certa;
  a impressão sai no tamanho exato; e a imagem impressa tem **texto** (o
  teste conta os pixels escuros do cabeçalho — foi ele que pegou o defeito
  das fontes).
- `tools/conferir_postagem_navegador.js`: a conferência no navegador passou a
  conferir a impressão (a folha de dentro, o `@page`, uma página por
  etiqueta) e roda com as **três** amostras: a de uma etiqueta, a de duas
  etiquetas na folha e a de várias páginas.
- duas amostras novas no repositório:
  `samples/exemplo_multi_postagem.pdf` (duas etiquetas na mesma folha) e
  `samples/exemplo_multipagina.pdf` (uma etiqueta por página) — as duas
  entram no precache do app.

## V10.22.0 — Postagem: a etiqueta dos Correios vira ZPL pronto pra ZD220 (2026-12-09)

**O pedido:** *"como eu faco pra imprimir a etiqueta de postagem?"* — a etiqueta
que o Correios entrega (o PDF do "Pesquisar Pre-Postagem", com a DACE resumida
do lado) é um A4 cheio de campos, e a impressora da empresa é uma **Zebra
ZD220** de 100×150 mm. Entre os dois há um buraco: ou a pessoa abre o PDF
esperando a página inteira, ou tenta imprimir na térmica e sai cortado.

O módulo **Postagem** (sexta aba do app) fecha esse buraco: você joga o PDF
do Correios no app e ele devolve a **mesma etiqueta em 100×150 mm** — em PDF
(para conferir e reimprimir) e em **ZPL** (para mandar direto pra ZD220 pela
rede). Tudo offline, com as bibliotecas locais.

### 1. O motor lê o PDF do Correios (e não o DACE inteiro)

O DACE completo tem um parser próprio (`criador_dace_zd220/`), mas o PDF da
etiqueta de postagem é o **DACE resumido**: os mesmos campos, em outra
disposição, sem o XML. O `etiqueta_engine.js` faz a leitura estrutural do
documento:

- **texto** por posição (faixa, alinhamento e proximidade), com rótulos
  tolerantes — "Nº:", "NÚMERO", "DACE Nº" são a mesma coisa;
- **códigos**: as barras 1D (rastreio `AP 869 914 923 BR` e CEP) são
  **decodificadas** pelo ZXing; o QR fiscal é lido; o **símbolo 2D dos
  Correios** não decodifica em lugar nenhum — ele é **copiado** como imagem
  (é o que a impressora precisa: o mesmo desenho, não uma reinterpretação);
- **chave de acesso**: sai do QR e vira o texto de 44 dígitos na etiqueta.

O motor devolve um modelo (`dace`, `postal`, `codigos`, `destino`,
`remetente`, `cabecalho`) e **desenha** a etiqueta — não copia trechos do
PDF: o desenho é refeito na medida, com os códigos **regenerados** (Code 128
novinho, QR novo a partir da URL lida) e conferidos depois pela auditoria,
que **decodifica de novo** o que gerou e compara com o original.

### 2. A etiqueta sai em 100×150 mm, com o ZPL no mesmo desenho

O `jsPDF` desenha na folha de 100×150 mm (a ZD220 é 203 dpi: 799×1199
pontos). O ZPL saiu com o **mesmo desenho** — cabeçalho, símbolo 2D +
rastreio, destinatário + CEP, remetente, faixa de entrega, chave + QR e
assinaturas:

- **Code 128 nativo** (`^BC`), com a largura do módulo calculada para caber
  no espaço (largura fixa estouraria a etiqueta);
- **QR nativo** (`^BQN`) com ampliação **3** (módulo de 0,375 mm — o que a
  ZD220 lê com folga), calculado a partir do número de módulos do QR;
- o **símbolo 2D dos Correios** vai como bitmap (`^GFA`, 1 bit por ponto),
  porque ele é um símbolo proprietário: não há comando ZPL que o desenhe;
- negrito por **impressão dupla** com 1 ponto de deslocamento (a fonte `A0`
  da ZPL não tem versão negrito) e texto branco na faixa preta com `^FR`.

Duas correções que só apareceram quando a etiqueta foi renderizada de
verdade: o **jsPDF usa a origem no canto superior** (a primeira versão
invertia a etiqueta inteira), e o **texto é posicionado pela linha de base**
(nomes e endereços invadiam as faixas pretas).

### 3. Integrado ao app, offline e publicado

- Sexta aba do shell (`index.html`), com a rota limpa **`/site/postagem/`**
  e o prefixo `postagem/` na Edge Function (o módulo carrega o motor e o
  pdf.js da própria pasta);
- tudo no **precache** do service worker (63 itens): o módulo, o
  `pdf.min.js`, o `pdf.worker.min.js` e o PDF de exemplo;
- `tools/conferir_publicacao.sh` passa a conferir a rota da Postagem e o
  motor publicado — publicado ≠ repositório é justamente o defeito que fez
  o cliente dizer "no sistema não atualizou nada".

### 4. A rota no site publicado — e o shell que se recupera sozinho

A rota limpa (`/site/postagem/`) só existe na **Edge Function publicada**: o
código da função tem a tabela de rotas, e ela é publicada separadamente do
app. Com a função anterior, `/site/postagem/` não acha o arquivo e devolve o
**próprio app** — o módulo some do iframe e aparece o sistema inteiro dentro
dele (já aconteceu com `/recibo/` na V9).

- cada módulo passou a marcar o próprio `<body>` com `data-modulo`;
- o shell confere o que carregou e, se não for o módulo, **refaz a carga pelo
  caminho real da pasta** (`/site/criador_etiqueta_postagem/`), que a função
  serve pelo fallback genérico — **funciona sem republicar nada**;
- quando a função for republicada, a rota limpa volta a ser a usada e o
  reserva nunca chega a disparar;
- `tools/conferir_publicacao.sh` confere o caminho real (obrigatório) e a rota
  limpa (aviso, até a função ser republicada).
- `tools/publicar_funcao_site.sh`: publica a Edge Function `site` e confere as
  rotas no ar — é o passo que só a pessoa dona do projeto pode rodar (ele usa
  a sua sessão do Supabase; o script não pede nem guarda senha).

### Testes

- `tests/test_etiqueta_postagem_v10.js`: **58 verificações** — parsing,
  códigos, desenho, auditoria, ZPL e a tela do módulo.
- `tools/conferir_postagem_navegador.js`: **27 verificações** rodando a
  **tela real** num jsdom com canvas de verdade (`@napi-rs/canvas`) e o
  pdf.js local: arrasta o PDF, gera a etiqueta, valida, baixa o PDF, baixa o
  ZPL e imprime. `DUMP=1` grava os artefatos para conferência visual;
  `ARQUIVO=<caminho>` confere **qualquer** etiqueta (inclusive uma real dos
  Correios) em vez do exemplo.
- `tools/gerar_exemplo_postagem.{js,py}`: geram o PDF de exemplo (matriz do
  QR e barras do Code 128 reais, para o ZXing ler de verdade).
- `tests/test_site_publicado_v10.js`: a rota da Postagem e os arquivos que
  ela aponta existem no app.
- `tests/test_shell_v10.js`: cada módulo marca o `<body>`; com o módulo
  carregado o endereço não muda; se vier o app no lugar do módulo, o shell
  refaz a carga pelo caminho real.
- Suítes: **39/39 `npm test` OK** · **18 `test:python` OK**.

### Limites (dizados, não escondidos)

- O **símbolo 2D dos Correios** é copiado, não gerado: a etiqueta nova tem o
  mesmo desenho, mas os bytes não são os mesmos (a impressão sai igual, o
  arquivo não é idêntico).
- O **ZPL** foi conferido no papel (larguras, alturas, coordenadas e o que
  cabe em 799×1199 pontos), mas **não** foi impresso numa ZD220 de verdade:
  isso ainda precisa de um teste físico.
- O **QR fiscal** sai do código lido no PDF; se o PDF vier sem QR legível, a
  etiqueta sai sem QR (e a tela avisa).

## V10.21.0 — A versão passa a sair dos ARQUIVOS (e o contrato para de se apagar sozinho) (2026-12-08)

**O pedido:** *"alguma sugestão do que podemos melhorar?"* — e a resposta foi
fechar os três buracos que ainda podiam fazer "subi" ≠ "chegou nas máquinas".

### 1. O `?v=` dos módulos é o hash do build, não a versão do localStorage

O endereço do iframe vinha `...?v=<vooalto_versao_em_uso>` — ou seja, a máquina
carimbava os módulos com a versão que **ela mesma achava** que estava rodando.
Uma máquina parada na 10.19.0 pedia `index.html?v=10.19.0`, a resposta não era a
10.20.0, e a própria correção ficava presa atrás do problema que tentava
resolver. Agora:

- `build_v10_pwa.py` calcula `carimbo_modulos()` — o hash de tudo o que o shell
  endereça, **exceto o próprio shell** (senão o valor injetado entraria no hash
  que o injeta e o build nunca convergiria) — e grava
  `window.__VOOALTO_CARIMBO_MODULOS__` no `index.html` no lugar da marca
  `@@CARIMBO_MODULOS@@`.
- `enderecoModulo()` usa esse carimbo. Push novo ⇒ carimbo novo ⇒ o navegador
  abandona o HTML velho sozinho, sem botão "atualizar" e sem limpar cache.
- A versão do localStorage continua mandando para o `version.json` (é dali que
  sai o aviso "tem atualização"); só não decide mais endereço de arquivo.
- `file://` continua **sem** `?v=`: query em URL de arquivo faz o Chrome
  procurar outro nome de arquivo e o ZIP baixado pararia de abrir. Quem atualiza
  a cópia local continua sendo o botão "Atualizar agora".

### 2. CI e o watch de 6h agora comparam o SERVIDO com o COMMIT

`tools/conferir_publicacao.sh` baixa `version.json`, o shell, o `sw.js`, o
`contrato/` e o `ficha/` e confere **byte a byte** com o `main`, mais o carimbo
dos módulos. Ele existe porque a Edge Function lê `Storage → GitHub → local`: um
espelho velho no bucket `app` faz o site servir a versão anterior enquanto tudo
parece vivo (HTTP 200, content-type certo) — exatamente o "no sistema não
atualizou nada" que não aparecia em lugar nenhum.

- `manter_no_ar.yml` ganhou `actions/checkout` + o step da conferência (3
  tentativas, 60 s de espera: o `raw.githubusercontent.com` segura cada arquivo
  por alguns minutos depois do push).
- Sai com `1` quando publicado ≠ repositório e diz o que fazer (commite no main,
  rode `atualizar_contrato.py`, `npm run build`, veja o CI).
- O step de build do `ci.yml` passou a exigir que **nem** `sw.js` **nem** o
  carimbo do shell mudem ao rodar o build — se alguém editar um módulo e esquecer
  de regerar, o CI pega.
- À mão: `npm run conferir:publicacao`.

### 3. Autosave do contrato: cota estourada não apaga mais o trabalho

O `localStorage` tem ~5 MB por origem **compartilhados** com as chaves `vooalto_*`
do shell, e os croquis vão para o estado como base64 — dois croquis de celular
passam disso. A gravação vivia dentro de um `catch` que só tinha um comentário
"ignore quota": quando estourava, o `setItem` não gravava nada, nenhum aviso
aparecia, e o F5 devolvia o contrato em branco. Agora, em
`src/utils/armazenamento.ts`:

- tenta guardar tudo; se a cota estourar, **guarda o contrato sem as imagens**
  (texto, itens e valores continuam protegidos) e avisa quantas imagens ficaram
  de fora;
- se nem o texto couber, diz "nada foi guardado — baixe o contrato";
- navegador sem `localStorage` (modo privado, `file://` travado) recebe aviso
  próprio em vez de falha silenciosa;
- o estado em memória não é mutilado: só a cópia gravada perde o base64;
- o autosave ganhou debounce de 500 ms — serializar vários MB a cada tecla
  travava o campo de texto em máquina simples.

### Testes

- `test_build_v10.py`: 15 → 18 (carimbo cobre todos os módulos, ignora o shell,
  shell commitado está carimbado com o hash atual).
- `test_site_publicado_v10.js`: o shell publicado tem de trazer um carimbo de
  12 hex (não o token `@@CARIMBO_MODULOS@@`); `localhost` mantém `index.html?v=`;
  `file://` continua sem query.
- `test_contrato_v10.js` / `test_shell_v10.js`: passaram a esperar o src
  carimbado (e a conferir que o carimbo é hex de build, não versão salva).
- `test_standalone_e2e.ts`: **TESTE 7** — 4 croquis de 2 MB contra uma cota de
  5 MB salva o texto, avisa, não toca na tela; e regressão contra o catch
  silencioso voltar.
- Suítes: 39/39 `npm test` OK · 18 `test:python` OK · 7/7 e2e do contrato OK.

## V10.20.0 — Contrato grande continua nas FOLHAS SEGUINTES (e chega sozinho nas máquinas) (2026-12-08)

**O pedido:** *"ele não consegue encaixar tudo em 1 folha. Quando não der pra
encaixar, não tem problema passar pra outras folhas, só preciso que seja
funcional"* + *"no sistema não atualizou nada… tem que atualizar online pras
máquinas"*.

### O contrato deixa de espremer a folha 1

- **Nada mais é desenhado fora da folha.** `ensurePdfSpace()` exigia espaço
  para o bloco inteiro; se não houvesse, o texto ia para baixo do rodapé e
  **desaparecia do PDF**. Agora cada linha dos quadros de itens e de grades é
  dividida em partes: cabe aqui, desenha aqui; cabe numa folha nova, pula de
  folha; é maior que uma folha, continua na seguinte com o cabeçalho do quadro
  repetido e a marcação "continuação do item / da grade".
- **Folha extra se identifica sozinha:** toda folha depois da primeira ganha
  cabeçalho de CONTINUAÇÃO com logo, título, CNPJ da contratada e nome do
  cliente. Quem imprime e solta as folhas na mesa não perde a referência — e
  uma folha sem identificação não tem valor de contrato.
- **Fim da reserva que espremia tudo:** o fechamento (pagamento + assinaturas)
  era "reservado" junto dos croquis; em pedido grande o sistema comprimia a
  folha 1 em vez de abrir a folha 2. O fechamento agora é um bloco que não se
  parte, mas que PODE ir inteiro para a folha seguinte.
- **Croquis com o tamanho que a arte pede:** a altura de cada linha de croqui
  sai da proporção real da imagem (até 230 pt), em vez do quadro fixo de ~1,9 cm
  que deixava o bordado ilegível. O quadro só cresce se o fechamento continuar
  cabendo na mesma folha — senão a linha de croquis segue para a próxima.
- **Dinheiro com cara de dinheiro:** entrada e saldo impressos na ficha
  chegavam ao contrato como "6604.20" / "6720.00" (número puro do estado). Agora
  saem "R$ 6.604,20" / "R$ 6.720,00" (`moneyDisplay()`); texto já escrito à mão
  ("a combinar", "R$ 1.200") é preservado.
- **Margem inferior honesta:** o limite do corpo passou de 38 para 42 pt, e a
  impressão em HTML do A4 (`window.print`) deixou de usar o flex elástico que
  cortava blocos — agora com `break-inside` nas linhas e cabeçalho de tabela
  repetido, o que não coube continua na folha seguinte também na impressão.
- **`TESTE 6` novo na suíte:** 8 itens × grades de 12 cores × 8 croquis →
  exige ≥3 folhas, as 96 linhas de grade no PDF, nenhum texto fora da área útil
  (verificado pelas coordenadas reais do `getTextContent()`), "CONTINUAÇÃO" em
  cada folha extra, pagamento/assinaturas na última e nenhum valor cru.
  6/6 testes aprovados, inclusive os 5 anteriores sem mudança de resultado.

### A atualização publicada chega nas máquinas

Publicar é subir o commit no `main`: a Edge Function `site` lê os arquivos do
GitHub em cada requisição. Mas a máquina que deixa o app aberto o dia inteiro
vivendo do service worker antigo não via nada mudar.

- Verificação de versão a cada **5 minutos** (era 30) e `reg.update()` sempre
  que a aba volta a ficar visível.
- Ao detectar versão nova, o shell já **dispara o download do pacote novo**
  (o bundle do Contrato tem ~10 MB) — o clique em "Atualizar" passa a trocar de
  versão na hora.
- A barra de aviso **pulsa e reforça o texto** se for ignorada por 2 minutos.
- Cada módulo passa a ser aberto com carimbo `?v=<versão>`, para o cache do
  navegador não devolver o módulo de ontem depois de uma publicação.
- `package.json`/`package-lock.json`/`version.json` alinhados em 10.20.0.

## V10.19.0 — Contrato a partir da FICHA TÉCNICA IMPRESSA (2026-12-08)

**O pedido:** *"temos uma nova ficha técnica de produção (Nº 3443, MPTO, 6
páginas) para ler e gerar contrato; ela é impressa, sem texto selecionável"*.

- **Leitor por zonas do template** (`web/src/utils/fichaTemplate.ts`): a ficha
  impressa em 300 dpi passa a ser lida caixa a caixa — cabeçalho, tabela
  comercial, grade, painéis de cor/tecido, pagamento — em vez de um OCR da
  página inteira. Cada campo é recortado do próprio pixel da folha, o OCR lê só
  aquela região e a soma é conferida contra o que a ficha imprime.
- **A folha manda no OCR, não o contrário:** célula sem tinta é zero (não
  "ilegível"); a linha de grade só fecha se a atribuição for ÚNICA; e quando uma
  célula não foi lida, o valor vem do total impresso da linha, com aviso. É o
  fim do "1" que engolia o "36" e do número inventado para fechar a conta.
- **Rótulo ≠ valor:** as barras azul-marinho ("CORES DO TECIDO", "TIPO DE
  TECIDO") são reconhecidas pela cor exata do título; a caixa de valor é o
  primeiro bloco abaixo delas (preta "PRETO", azul "AZUL MARINHO", amarela
  "PIQUET PV"). Antes, o valor do campo virava o nome do campo.
- **Dinheiro lido onde está impresso:** total, entrada e restante saem das
  faixas da tabela (com leitura por palavras quando o dígito falha) e viram
  `entrada_valor`/`saldo_valor`; 50/50 só é aplicado quando a ficha confirma o
  percentual. Nada de divisão silenciosa.
- **Linha de reposição (R$ 0,00 × N) entra no contrato:** peça produzida, não
  cobrada — antes o filtro de preço `> 0` a descartava.
- **Divergência é aviso, nunca correção muda o preço:** quando as folhas somam
  mais peças do que a ficha cobra, o contrato segue a QUANTIDADE E O VALOR
  COBRADOS na tabela e o aviso explica as páginas envolvidas.
- **Ficha de outro layout não é forçada:** se o dinheiro não sai ou falta
  croqui, o leitor de template devolve `null` e o OCR genérico assume (fichas
  3374 e 3371 continuam com zero avisos).
- **Colheitadeira comum** (`web/src/utils/fichaText.ts`): nomes de cor, tecido,
  valores e títulos agora são normalizados por uma função só, compartilhada
  entre os dois leitores — o que corrigiu a razão social do MPTO (entrava com
  "CPF /" no meio) e "Palmas TO -" → "Palmas - TO".
- **Validado na ficha real:** 3443 → 01 polo R$ 57,90 × 181 = 10.479,90; 02
  gola redonda R$ 49,90 × 57 = 2.844,30; reposição 5 × R$ 0,00; total impresso
  13.324,20; entrada 6.604,20 e restante 6.720,00; grades 36/17 (caixa 53),
  31/25 (56), 46/30 (76), 12/18 (30), 9/13 (22), 6 — cores Preto/Branco/Azul
  Marinho, tecidos Piquet PV e 100% algodão, prazo 30 dias, vendedor Gabriel.
- `package.json`/`version.json` alinhados em 10.19.0 (o `test_identidade_unica`
  comparava 10.18.0 com 10.17.0).

## Correção — Entrada do orçamento por página (2026-11-26)

- Cada página é um orçamento independente: total do painel e entrada usam
  somente os itens da página selecionada, sem somar outras folhas.
- O sinal aparece em todas as folhas, calculado com o percentual daquela
  página (50% por padrão) ou com seu valor fixo, inclusive na impressão.
- Percentual, modo e valor fixo são preservados por página no autosave,
  rascunho e JSON; duplicar copia a condição sem vincular as duas folhas.
- Arquivos antigos continuam abrindo: percentual antigo é aplicado por página;
  um valor fixo global antigo fica na primeira página, sem repeti-lo nas demais
  (que iniciam em 50%).

## V10.18.0 — Mensagem pro cliente: resumo automático da ficha (2026-12-04)

**O pedido:** *“notamos que eles SEMPRE APROVAM A FICHA TÉCNICA SEM OLHAR O
CONTEUDO — precisamos adicionar uma função de copiar uma mensagem pronta com
todos os dados da ficha resumidos … mensagem bonitinha e resumida de forma
automática pra eu só copiar e colar na conversa junto”* (base: ficha nº 3407 —
Maysa Alves, 12/11/2026).

- **Novo botão “Copiar mensagem”** no pé da barra lateral da Ficha Técnica,
  logo abaixo de “Gerar recibo”.
- **Resumo 100% automático** dos dados da ficha aberta: nº, itens da
  produção, tecido e cores (paleta de cada página), grade detalhada por
  cor/página (folha 1 + páginas extras), total/entrada/restante e prazo com
  a data de emissão.
- **Pagamento inteligente**: entrada igual ao total mostra “saldo R$ 0,00
  (pedido quitado)”; com saldo, mostra “entrada + restante”; sem entrada
  registrada, avisa o restante a pagar.
- **Só o que a ficha prova**: bordado/silk/local da estampa ficam de fora
  (é arte, não campo da ficha) — a mensagem não promete o que os dados não
  trazem. Sem saudação e sem emoji (modelo A ajustado com o cliente).
- **Modal de revisão**: pré-visualização editável antes de copiar; “📋 Copiar
  mensagem” copia o que está na caixa, fecha e mostra “✔ Mensagem copiada”.
  Texto em negrito de WhatsApp (`*asteriscos*`) e fechamento com checklist +
  pedido de resposta “APROVADO”.
- **Teste**: `tests/test_mensagem_cliente_v10.js` — monta a ficha da Maysa,
  duas páginas com cores/grade próprias, pagamento parcial, grade vazia,
  modal e cópia (27 asserções).

# VOOALTO V10 — Registro de alterações

## V10.17.0 — Sistema DACE → Etiqueta ZD220 dentro do app (2026-12-02)

**O pedido:** *“é pra você adicionar o sistema junto do aplicativo da vooalto
igual todos os outros sistemas”*. O conversor DACE saiu da raiz do repositório
e entrou dentro do app Vooalto, como mais um sistema da barra de navegação.

- **Novo sistema “🏷️ DACE”** na barra superior, junto de Ficha, Orçamento,
  Recibo e Contrato. Abre como aba em iframe, carregada sob demanda, igual
  aos demais.
- **Motor Python integrado** (`criador_dace_zd220/dace_engine.py`): converte
  uma DACE (PDF) em etiqueta **100×150 mm** para a **Zebra ZD220**. Decodifica
  o código de barras 1D (Code 128) e o QR-CODE do original e os regenera
  nítidos (escaneáveis).
- **Validação obrigatória preservada** (o “cuidado extremo”): todo campo
  crítico deve estar presente, os códigos da saída devem bater com o original
  e a chave chDCe deve coincidir entre barras, QR e texto. Se algo falha, o
  sistema **aborta e não entrega arquivo** — o produto não volta atrás.
- **Endpoint local** `POST /__dace_convert` no servidor (Node `server.js` e
  fallback Python `server.py`), que roda o motor e devolve o PDF da etiqueta.
  O PDF da DACE só vai para o servidor local, nunca para a internet.
- **Página do sistema** (`criador_dace_zd220/index.html`) com arrastar/soltar
  do PDF, geração, preview da etiqueta e download, seguindo o tema do app.
- **Dependências** listadas em `criador_dace_zd220/requirements.txt`
  (pypdf, reportlab, qrcode, python-barcode, zxing-cpp, pymupdf).
- **Testes**: regressão do motor (converter direto + modo stdin/stdout +
  fail-safe), roteamento do endpoint no servidor (Node e Python) e paridade
  do cabeçalho `Allow`.

## V10.15.0 — Atualizar a data de emissão da Ficha Técnica (2026-12-01)

**O pedido:** *“se caso eu fizer alguma alteração na ficha e precise clicar lá
pra atualizar a data do documento”*.

- Um botão compacto **Hoje** fica ao lado da data de emissão em cada folha da
  Ficha Técnica. Ao clicar, a data passa para o dia atual no fuso local e é
  sincronizada entre todas as páginas, inclusive as adicionadas.
- A alteração entra no histórico de desfazer/refazer e no salvamento automático.
- O telefone ganhou espaço no cabeçalho dos dados do cliente e permanece em uma
  linha, sem dividir o número entre duas linhas.
- O botão é apenas um controle do editor: **não aparece na impressão, no PDF
  nem no PNG**. A data atualizada continua no cabeçalho do documento.
- Teste da Ficha cobre o botão em todas as folhas, a atualização da data para
  hoje e a exclusão do controle dos documentos exportados.

## V10.14.0 — O “R$” do Valor Unitário não sai mais do orçamento (2026-11-30)

**O pedido:** *“toda vez que eu repasso pra parte do valor tem vez que excluo
essa sigla e fica zoado de identificar no final. ele não pode ser removido, tem
que ser fixo ali”*.

- O **R$ do Valor Unitário da folha** virou parte fixa da célula: é desenhado
  pelo próprio layout (`.celula-com-cifrao`), fora do texto editável. Apagar
  com Backspace/Delete, selecionar tudo (Ctrl+A) e apagar, ou colar por cima
  não consegue mais remover o cifrão — ele continua aparecendo na tela e na
  impressão.
- A célula passou a guardar **só o número** (`47,87`, `1.500`), com o valor já
  em formato brasileiro; antes o texto era “R$ 47,87” e virava parte editável
  (por isso a sigla se perdia ao repassar o valor).
- **Colar “R$ 1.234,56”** aproveita só o número, sem duplicar o cifrão; sair do
  campo vazio deixa `0` (nunca célula em branco) e **Enter** confirma o valor e
  recalcula a barra do total na hora.
- Orçamentos **antigos** com “R$” dentro da célula são normalizados sozinhos ao
  reabrir, mantendo o valor certo (12,34 continua 12,34, não 1.234).
- A conta da linha, a barra **TOTAL** e a barra do **SINAL** continuam sempre com
  o “R$” em toda reconstrução da folha (recalcular, trocar de página, reabrir).
- Teste novo `tests/test_moeda_fixa_orc_v10.js` (20 verificações) cobre a
  célula, colar, Enter, célula vazia, página nova e impressão.

## V10.13.0 — Backup por cliente e ficha igual em todas as páginas (2026-11-30)

**O pedido:** *“sistema de backup de ficha técnica deve me permitir salvar
backups diferentes baseados no nome do cliente. assim posso criar varias
fichas com o mesmo numero de pedido porém mudando só o nome”* e *“tudo que eu
alterar dentro dessas informações DEVE atualizar pra todas as paginas
simultaneamente”*.

### 1. Backup POR CLIENTE (lista “Minhas fichas”)

- O backup agora é identificado pelo **nome do cliente**, não pelo id da ficha
  aberta nem pelo número do pedido.
  - **mesmo cliente + Salvar** → **atualiza** o backup dele (não duplica);
  - **outro cliente + Salvar** → **cria outro backup**. O número do pedido
    pode repetir entre clientes — é exatamente o caso pedido: várias fichas
    com o nº 3433, mudando só o nome;
  - abrir o backup do “Cliente A”, trocar o nome para “Cliente B” e salvar
    **não sobrescreve o A**: nasce o B ao lado, e o A continua como estava
    (era o risco do comportamento antigo, que reaproveitava o registro).
- Cada linha da lista mostra o **cliente** e, embaixo, **nº do pedido · data**
  — dois clientes com o mesmo nº ficam distinguíveis de relance.
- **⧉** na linha do backup faz uma **cópia** (outro cliente / outra versão) sem
  tocar no original; **lápis** renomeia; **✕** exclui.
- Nova caixa **Buscar por cliente ou nº** filtra a lista (sem caixa/acento),
  e o filtro sobrevive ao próximo salvamento.
- O prompt de salvar explica a regra (“o mesmo nome atualiza; outro nome cria
  um backup novo”) e avisa quando o nome é diferente do backup aberto.
- A nuvem de fichas salvas não sobrescreve mais **a ficha que está aberta na
  tela** com uma versão vinda de outro aparelho (o que está em edição vence).

### 2. O dado da ficha vale para TODAS as páginas, ao mesmo tempo

- Já era espelhado da folha 1 para as páginas extras; agora também vale **no
  sentido contrário**. Editar **nº, data de emissão, previsão de entrega,
  aviso, separador (texto e tamanho), produção, entrada** ou o cliente direto
  numa página extra leva o valor para a folha 1 e, de lá, para **todas as
  outras páginas** na hora. A última edição manda — a ficha impressa nunca sai
  com um dado diferente por folha.
- `sincTodasPaginas` passou a levar também **nº, data, previsão, aviso e
  separador** (antes só os dados do cliente), então a sincronia é imediata, sem
  esperar o espelho de 150 ms.
- Uma ficha com 2, 3… páginas, reaberta do `.json`/backup, sai com os dados
  iguais em todas as folhas.
- **O que continua sendo de cada página** (decisão confirmada com o usuário):
  **cor, tipo de tecido, grade de tamanhos e arte**. São características da
  peça daquela página; a página nova continua nascendo sem cor, sem tecido,
  com a grade vazia e sem arte (o botão **Mesma grade** copia a grade quando as
  duas folhas usam a mesma).

### 3. Testes

- Nova suíte `tests/test_backup_por_cliente_v10.js` (36 verificações): um
  backup por cliente, mesmo nº em clientes diferentes, atualizar × criar,
  trocar o nome preservando o anterior, ⧉, busca, espelho nos dois sentidos
  (cliente, nº, data, previsão, aviso, separador, produção, entrada), cor/
  tecido/grade independentes e a ficha de 3 páginas reaberta.
- Suítes antigas da ficha (`test_espelho_p1`, `test_pagina_nova`,
  `test_minhas_fichas`, `test_texto_rico`) seguem passando sem mudança.

## V10.12.0 — Imagens na folha do Orçamento: arraste, solte, e sai no PDF/PNG (2026-11-23)

**O pedido:** *“a gente joga a imagem la e onde ela ficar ela sai no pdf final
(ou png)”* — ou seja, a imagem tem que **entrar na folha** e **sair no arquivo
final no mesmo lugar**, não ser uma miniatura nem uma galeria separada.

### 1. Arrastar e soltar na folha A4

- **Arraste um arquivo de imagem do computador** (PNG, JPG, WEBP…) e solte
  em cima da folha A4: a imagem **nasce exatamente onde foi solta** (o
  cantinho superior esquerdo fica no ponto do cursor, sempre dentro da
  folha).
- Sem arrastar? Três caminhos: o botão **🖼 Imagem na folha** (no painel de
  itens e no rodapé do editor), **Ctrl+V** com a imagem copiada, ou o
  próprio **arrastar do desktop**.
- A folha pisca com um contorno **rosa** enquanto o arquivo está sobre ela,
  e a imagem é **reduzida** sozinha se for maior demais (no máximo 45% da
  largura e 70% da altura da folha), **sempre mantendo a proporção**.

### 2. Mexer na imagem depois de colocar

- **Arrastar a imagem** = mover (a posição é a da folha, não da tela — o
  zoom de visualização não interfere).
- **Cantinho rosa** (canto inferior direito) = **redimensionar**, e a
  **proporção nunca é esticada**.
- **✕** na imagem (ou a tecla <kbd>Delete</kbd>) = **remover**.
- **⤒ / ⤓** = **trazer para a frente / enviar para trás**, quando há mais de
  uma imagem na mesma folha.
- Os botões e o cantinho **só aparecem com a imagem selecionada** e
  **nunca saem no arquivo final**.

### 3. A imagem sai no PDF e no PNG no lugar certo

Esta é a parte que realmente importa, e foi feita assim:

- A folha A4 é desenhada em **794 × 1120 px** (A4 a 96dpi). Cada imagem
  guarda a posição **em pixels dessa folha** (`x`, `y`, `w`, `h`).
- Na hora de desenhar, essa posição vira **porcentagem da folha**
  (`left/top/width/height` em `%`). Como o PDF sai em **A4 sem margens**
  (≈793,7px de largura, o `@page` do app já é `size: A4; margin: 0`), a
  diferença entre a tela e o papel é de meio pixel — a imagem sai **no
  mesmo lugar** da tela.
- O **PNG** (html2canvas) e o **PDF** (impressão do navegador) usam a
  mesma folha, então os dois batem entre si **e** com a tela.
- A folha tem `overflow: hidden`: nada invade a página ao lado.

### 4. Várias imagens, e elas sobrevivem a tudo

- **Várias imagens por folha**, cada uma com a sua posição — e cada folha
  tem a sua lista (a página 2 não repete as imagens da página 1).
- As imagens entram no **autosave**, no **rascunho**, no **`.json`** e no
  **backup completo**; voltam nos mesmos lugares ao reabrir.
- **Duplicar página** leva as imagens junto (com ids novos, para as duas
  folhas poderem ser mexidas separadamente).
- **Orçamento novo** limpa tudo.
- As imagens passam pelo **otimizador** do sistema (`assets/imagem.js`),
  então uma foto de celular não enche a memória do navegador.
- Se a memória do navegador encher, o autosave guarda o orçamento **sem as
  imagens** (em vez de não guardar nada) e avisa.

**Teste novo (`npm test`):** `test_orc_imagens_v10.js` — 66 verificações
(camada dentro da folha, posição posicional em px e em %, conversão do
ponto da tela com zoom, várias imagens por folha, mover, redimensionar sem
esticar, remover, ordem, UI escondida no PNG e no PDF, autosave/rascunho/
`.json`, estado malformado, orçamento novo e duplicar página).

---

## V10.11.1 — A faixa de páginas agora fica realmente pequena e encaixada no rodapé (2026-11-24)

**O pedido (depois de ver a V10.11):** *“ficou feio, ficou do tamanho que tava
antes”* e *“ele tem que encaixar literalmente grudado no rodapé, aí ao passar o
mouse ele expande pro normal”*.

**O que estava errado:** na V10.11 a faixa só encolhia **na largura**. A
**altura** continuava sendo a da miniatura (92px), então o que aparecia no
rodapé era uma **caixa preta alta e vertical** — do mesmo tamanho da faixa
antiga — em vez de uma plaquinha baixa. Além disso ela ficava com uma folga
de `bottom:10px` acima da borda inferior da tela.

**O que mudou:**

- **A altura também é recolhida.** O conteúdo da faixa (miniaturas e botões)
  passa a ter `height:0` / `max-height:0` com `overflow:hidden` quando
  fechada. Recolhida, sobra só a **plaquinha** (ícone de páginas + nº de
  páginas), com ~38px de altura.
- **Encaixada no rodapé de verdade.** A faixa passou de `bottom:10px` para
  `bottom:0px`, sem folga, com a borda de baixo removida e o canto de baixo
  reto — ela se apoia na borda da tela (vale também na regra do celular,
  que estava em `bottom:8px`).
- **Ao passar o mouse ela sobe e abre no tamanho normal**, com as miniaturas
  e os botões **＋** (adicionar) e **🗋** (adicionar em branco), como
  antes. A altura é **animada**, então ela cresce a partir do rodapé em vez
  de “pular”.
- **A lista de miniaturas não cria barra de rolagem**, para não empurrar a
  altura da faixa.

**Continua funcionando como antes:** toque no celular, foco pelo teclado,
clique que deixa a faixa fixa, contador de páginas, exclusão, duplicação e
reordenação por arrasto.

**Teste novo (`npm test`):** `test_faixa_paginas_v10.js` — 54 verificações
(agora incluindo as novas: faixa colada em `bottom:0`, sem folga, canto de
baixo reto, conteúdo recolhido com **altura** zero e abertura com a altura
completa).

---

## V10.11.0 — A faixa de páginas fica escondida no rodapé (2026-11-24)

**O pedido:** *“coloque essa parte de adicionar novas páginas em formato
minimizado bem no rodapé, aí ao passar o mouse ele expande pra ficar dessa
forma. assim fica mais fácil e incomoda menos na hora de mexer.”*

### 1. A faixa de páginas (Ficha Técnica)

A faixa que ficava **sempre aberta** no rodapé — com todas as miniaturas e
os botões `＋` e `🗋` — agora fica **recolhida**:

- **Fechada**, sobra apenas uma **plaquinha discreta** no rodapé: o ícone
  de páginas (`🗂`) e a **quantidade de páginas** da ficha. Ela não cobre a
  folha e não atrapalha enquanto se digita.
- **Passando o mouse por cima**, a faixa **abre sozinha** (com transição
  suave) mostrando a **miniatura da página** e os botões **＋** (adicionar
  página normal) e **🗋** (adicionar página em branco) — exatamente no
  formato da imagem pedida. Ao tirar o mouse, ela fecha de novo.
- **No celular** (onde não existe “passar o mouse”) um **toque na plaquinha**
  abre e deixa a faixa aberta; um toque fora dela fecha.
- **No teclado** (`Tab` até a plaquinha) a faixa também abre — o recurso não
  depende só do mouse.
- **Um clique na plaquinha** deixa a faixa **fixa** aberta, para dar tempo de
  escolher a página com calma; clicar fora fecha.

**O que continua igual:** navegar pelas miniaturas, arrastar para
reordenar, excluir (`✕`) e espelhar as páginas. A contagem da plaquinha
acompanha a ficha (1, 2, 3…).

**Teste novo (`npm test`):** `test_faixa_paginas_v10.js` — 43 verificações
(estrutura recolhida, regra de hover, contagem, clique que fixa, teclado,
`aria-expanded`, fechamento ao clicar fora, tela de toque, faixa aberta
durante o arrasto e o tamanho calculado da abertura).

---

## V10.10.0 — Endereço mais rápido, Recibo na ordem pedida e edição de texto em toda a ficha (2026-11-24)

**Os pedidos:**

1. *“só quero que seja mais rápido de preencher o endereço da ficha
   técnica”*;
2. *“a exportação do Recibo deve começar por **RECIBO**, seguida pelo nome
   do cliente e pela data”*;
3. *“a edição de texto disponível para o tipo de tecido deve existir em
   todas as partes digitáveis”* e *“as opções de formatação devem ser um
   pouco mais discretas”*.

---

### 1. Endereço mais rápido (Ficha Técnica)

O preenchimento por CEP já existia (V10.9.0). Agora o caminho é **mais
curto**:

- **Botão 🔍 ao lado do CEP** (`dcCepBtn`): consulta **na hora**, sem
  esperar a pessoa terminar de digitar. O botão mostra “…” enquanto a
  consulta está em andamento e volta ao normal no fim.
- **Colar o endereço inteiro** no campo **Endereço** (é o que se copia do
  site do cliente, do e-mail ou do WhatsApp): o **CEP é separado** do
  texto, a **cidade** (“Goiânia - GO”) vai para o campo dela e o resto do
  endereço fica exatamente como veio. A consulta dispara na hora e completa
  o que falta (bairro, logradouro).
- **Colar só o CEP**: ele vai para o campo **CEP** e o endereço e a cidade
  aparecem.
- A espera antes de consultar caiu de **700 ms para 450 ms** — o endereço
  já está pronto quando a pessoa termina de digitar o CEP.
- Dica na tela: *“Digite o CEP ou cole o endereço inteiro: o resto se
  preenche sozinho.”* (a dica e o botão **não** saem na impressão nem no
  PNG da folha).

O módulo `assets/cep.js` ganhou `extrairCep()` e `tirarCep()`:

- o CEP é achado no meio de um texto maior (`Rua X, 120, Goiânia - GO,
  74000-000`);
- um **telefone de 10 dígitos não vira CEP** (`9812345678` e `(11)
  98123-4567` são ignorados) — o CEP precisa ter 8 dígitos e terminar ali.

**O que continua igual:** o número e o complemento que a pessoa escreveu
nunca são apagados; CEP inexistente, sem internet e CEP inválido só
avisam; o Ctrl+Z desfaz o preenchimento; as páginas extras recebem o mesmo
endereço.

### 2. Recibo: `RECIBO → cliente → data`

O nome do arquivo do recibo (PDF, PNG e JSON — e o título sugerido na
impressão) tem **sempre** a mesma ordem:

```
RECIBO - Oficina São João Pinturas - 24-11-2026
```

A garantia agora está **escrita no código e travada em teste**: o nome
começa com `RECIBO - `, o nome do cliente vem no meio e a data (DD-MM-AAAA,
a data do download) fecha o nome — inclusive quando o cliente tem “ - ”
no nome. Sem cliente, entra `SEM CLIENTE` no lugar.

### 3. Edição de texto em **todas** as partes digitáveis

A edição que existia no “tipo de tecido” agora está em **todo** campo
digitável da Ficha Técnica:

| Parte | Onde |
|---|---|
| Dados do cliente | nome, CPF/CNPJ, vendedor, telefone, endereço, cidade, CEP |
| Tipo de tecido | folha 1 e páginas extras |
| Nº da ficha, data, previsão | topo da folha |
| Valor de entrada | bloco financeiro |
| Separador e títulos das seções | “Detalhes do Modelo”, “CORES DO TECIDO”, “TIPO DE TECIDO” |
| Aviso | rodapé da folha |
| Grade e medidas | células da produção e tabelas de medidas |
| Linhas de produção | modelo, valor e quantidade |

- Em **texto editável** (`contenteditable`, como o tipo de tecido) a
  formatação continua valendo para o **trecho selecionado**.
- Em **campo simples** (`<input>`) o navegador não guarda HTML dentro do
  texto — então a formatação vale para o **campo inteiro**, e a mini barra
  mostra a dica **“campo”** para não haver dúvida.
- O botão **⌫ (Limpar)** devolve o campo exatamente ao jeito que estava
  (inclusive a cor e o destaque de fábrica).
- A formatação **sobrevive**: ao **Ctrl+Z/Ctrl+Y**, ao **salvar** (`.json`
  e “Minhas fichas”), ao **reabrir** a ficha e ao **espelho** das páginas
  extras (a folha 1 é a configuração: as páginas saem iguais na
  impressão).
- O **separador** continua com o seu controle de tamanho próprio: o
  tamanho escolhido na barra vai para ele, para os dois não brigarem.

### 4. A barra de formatação ficou discreta

A barra era uma faixa pesada com os rótulos “Formato:”, “Tamanho:”,
“Cor:” e “Marcador:”. Agora é uma **mini barra**: só os botões, pequenos,
com fundo quase transparente e cantos de 9 px. Ganhou também o botão de
**itálico**, e o **⌫** substituiu o texto “Limpar”.

**Testes** — novos arquivos no `npm test`:

- `VERSAO_10_0/tests/test_endereco_rapido_v10.js` (29 verificações): achar
  o CEP num texto colado, não confundir telefone com CEP, tirar o CEP do
  texto, o botão que consulta na hora, o endereço colado preenchendo CEP,
  cidade e endereço, e número/complemento preservados;
- `VERSAO_10_0/tests/test_texto_rico_v10.js` (32 verificações): a barra
  discreta, a barra abrindo em todas as partes digitáveis, negrito,
  itálico, tamanho, cor, destaque, “Limpar”, o formato sobreviving ao
  Ctrl+Z, ao `.json`, ao reabrir e ao espelho das páginas extras;
- `VERSAO_10_0/tests/test_recibo_nome_arquivo_v10.js` (novas
  verificações): a **ordem** `RECIBO → cliente → data` do nome do recibo.

## V10.9.0 — Endereço por CEP: digita o CEP e o endereço se preenche (2026-11-23)

**O pedido:** *“implementar um sistema de preenchimento automático de
endereço por CEP: o usuário informa o CEP, o sistema busca e preenche os
dados de endereço disponíveis, os dados preenchidos podem ser corrigidos
manualmente, o preenchimento não deve destruir número, complemento ou
outra informação que não veio da consulta, e erros de rede, CEP inválido e
CEP não encontrado devem ser tratados de forma clara.”*

**Módulo novo — `assets/cep.js`** (sem nenhuma biblioteca externa, funciona
no app, em página `file://` e nos testes):

- **Dois provedores, um atrás do outro:** BrasilAPI
  (`/api/cep/v1/{cep}`) e ViaCEP (`/ws/{cep}/json/`). Se um estiver fora do
  ar — ou bloqueado pelo navegador — o outro responde. O CORS do ViaCEP não
  é garantido em todos os clientes, então **não há dependência de um serviço
  só**.
- **Tempo limite** na consulta (7 s por provedor): o app **nunca trava**
  esperando a rede.
- **Cache no aparelho** (`localStorage`, até 400 CEPs): repetir o mesmo CEP
  é instantâneo e **funciona offline** — o app é offline-first e a consulta
  é um extra, não um requisito.
- **Erros claros:** `invalido`, `nao-encontrado`, `rede`, `tempo`,
  `sem-rede` — cada um com uma mensagem que fala com a pessoa
  (“CEP não encontrado. Confira o número.”, “Não consegui consultar o CEP
  (sem internet?). Preencha o endereço à mão.”).

**A mesclagem (a parte que protege o que já estava escrito)**

`VooaltoCep.mesclarEndereco()` decide o que fazer com o texto do campo:

| O que já estava no campo | O que o CEP faz |
|---|---|
| vazio | escreve o endereço inteiro (logradouro, complemento, bairro) |
| só o número (`250`) | coloca o logradouro **na frente** e o 250 fica |
| número + complemento (`250 - Apto 12`) | idem: o complemento fica |
| já com o logradouro (`Rua X, 250`) | mantém tudo e só acrescenta o bairro que faltava |
| outro endereço escrito | **não mexe** — só completa o bairro |

`VooaltoCep.mesclarCidade()` faz o mesmo com a cidade: campo vazio vira
“Cidade - UF”; cidade já escrita **não é trocada**; a UF é acrescentada só se
faltar. A comparação ignora acento e pontuação, e `GO` não casa dentro de
`GOIÂNIA`.

**Ficha Técnica**

- O campo **CEP** (`dc_cep`) consulta ao completar os 8 dígitos (700 ms de
  espera, ou ao sair do campo, ou ao apertar <kbd>Enter</kbd>) e preenche
  **Endereço** (`dc_end`) e **Cidade** (`dc_cidade`).
- O **Preenchimento rápido** (`v4qCep`) faz o mesmo dentro da janela
  (`v4qEnd` / `v4qCidade`).
- Depois de preencher, `sincTodasPaginas()` leva o endereço para as páginas
  extras e `snapAplicar()` grava o estado na hora — o **Ctrl+Z desfaz o
  preenchimento**.
- O que o CEP preencheu é **texto comum**: continua editável à mão.

**Recibo**

- Novo campo **CEP** no bloco do cliente (`f-cep`), com máscara
  `00000-000` ao sair do campo.
- O CEP preenche **Endereço** e **Cidade** do cliente e entra no estado do
  recibo (`estado.cliente.cep`), junto com o que veio da ficha
  (`dc_cep` → `dadosDoCliente`).
- O CEP **sai impresso** no recibo, na linha de dados do cliente.

**Erros**

- **CEP inválido** (menos de 8 dígitos): nem chega à rede; avisa “O CEP
  precisa ter 8 dígitos.”
- **CEP não encontrado** (404 nos dois provedores): avisa “CEP não encontrado.
  Confira o número.”
- **Sem internet / CORS bloqueado**: avisa e **não apaga nada** — o endereço
  e a cidade escritos à mão continuam intactos.

**O “complemento” do CEP é a faixa da rua, não o complemento do cliente**

Os provedores devolvem no campo `complemento` a **faixa de numeração
coberta pelo CEP**, não o complemento (sala/apto/bloco) de quem mora lá:

| Provedor | O que devolve no `complemento` |
|---|---|
| ViaCEP | `de 612 a 1510 - lado par`, `até 653 - lado ímpar` |
| BrasilAPI / OpenCEP | `de frente com o número 1000` |

Escrever isso no endereço deixaria o campo impróprio (“Avenida Paulista, de
612 a 1510 - lado par, 250”). Então o módulo **descarta a faixa** e só
aproveita o que é complemento de verdade (`Bloco A`, `Sala 12`,
`Apto 301`). O complemento que a **pessoa escreveu** no campo nunca é
apagado — essa parte é intocável.

**Trocar de CEP também troca o endereço e a cidade**

Se a pessoa digita um CEP, e depois corrige e digita outro, o endereço **e**
a cidade passam a ser os do CEP novo — mas o **número** e o **complemento**
que ela escreveu continuam lá. Para isso o módulo guarda o que o CEP
preencheu (por logradouro e por cidade) e reconhece esse texto quando o
encontra de novo no campo; o que sobra é da pessoa e fica intacto.

Detalhe que só aparece na prática: o painel de **Preenchimento rápido**
**copia** o endereço da folha 1 para os campos dele. Por isso o registro do
que o CEP preencheu é compartilhado entre os campos — senão o painel não
saberia que aquele logradouro veio do CEP e não trocaria o endereço.

**Testes** — `VERSAO_10_0/tests/test_cep_v10.js` (59 verificações, novo
arquivo no `npm test`): normalização e máscara, a mesclagem que preserva
número e complemento, o descarte da faixa de rua, a queda do primeiro
provedor para o segundo, o cache offline, CEP inválido/inexistente/sem
rede, a troca de CEP, a ficha (folha 1 e Preenchimento rápido) e o recibo.

## V10.8.0 — Estúdio do mockup: alinhar, copiar/colar/desfazer e ampliar sem a arte sumir (2026-11-23)

**O pedido:** *“organizar separadamente o planejamento das melhorias do
sistema de modificação/modelagem de camisetas, aproximando o fluxo das
ferramentas padrão do Canva. Na etapa atual, implementar as correções
concretas relatadas: alinhar objetos de forma confiável (inclusive várias
camadas), Ctrl+C/Ctrl+V/Ctrl+Z com as funções esperadas, ampliar/redimensionar
a imagem com facilidade, e a imagem não deve sumir nem ficar fora da tela
durante o redimensionamento. As demais ferramentas também precisam ter menos
dificuldades de uso.”*

**Planejamento** — `VERSAO_10_0/PLANO_ESTUDIO_MOCKUP.md` (documento separado,
ligado pelo `README.md`): diagnóstico da distância até o Canva, 14 lacunas
(L1–L14), três frentes de trabalho e backlog priorizado.

**Estúdio do mockup (área de artes da Ficha Técnica)**

- **Alinhar ficou confiável — e agora dá para escolher a referência.** Antes
  não havia escolha: com 2+ camadas o botão “alinhar à esquerda” encostava
  todas na mais à esquerda do grupo e **parecia não fazer nada**. Agora a aba
  **Alinhar** tem o seletor **⏹ Automático / ▣ Área / ⧉ Objetos**:
  - *Automático* — 1 objeto alinha na **área** do mockup; vários alinha
    **entre eles** (é o comportamento do Canva);
  - *Área* — todas encostam na borda da área, sempre;
  - *Objetos* — todas encostam na mais à esquerda do grupo, sempre.
  A escolha fica guardada (`vooalto_v10_mke_alvo`) e o botão **⇹** da barra da
  arte abre a aba direto.
- **O alinhamento usa a caixa visível de cada objeto** (`mkeCaixaCamada()` /
  `mkeMoverParaCaixa()`): uma arte **girada** alinha pela borda que aparece na
  tela (não pelo `xp` cru) e a **seta** alinha pelas duas pontas. O painel
  **avisa** o que foi feito (“3 camadas alinhadas à esquerda na área”) — o
  silêncio era o que fazia o botão parecer quebrado.
- **“Objetos” com uma camada só** explica o motivo em vez de não fazer nada.
  Camadas **travadas** não se mexem no alinhamento nem na distribuição.
- **Distribuir** passou a usar a mesma caixa visível: as peças ficam com o
  mesmo espaço entre elas mesmo estando tortas.
- **Ctrl+C copia TUDO que está marcado.** Antes o Ctrl+C levava só a última
  camada clicada: com duas artes na tela, copiar e colar trazia uma delas e a
  outra ficava para trás. Agora o clipboard interno aceita um grupo
  (`{__varios:true,itens:[…]}`, guardado em `vooalto_v8_layer_clip`), o
  **Ctrl+V** cola todas — **cada uma um degrau abaixo da outra**, para não
  caírem uma em cima da outra — e o **Ctrl+X** recorta todas.
- **Ctrl+Z desfaz NA HORA.** O `snap()` tinha 800 ms de atraso: quem mexia
  rápido apertava Ctrl+Z e não acontecia nada. Agora `snapAplicar()` grava
  o estado na hora e o `undo()` joga o que está pendente no histórico antes
  de desfazer (o `redo()` **não** descarta a pilha de refazer).
- **O primeiro Ctrl+Z depois de abrir a ficha tem o que desfazer**
  (`v8SemearHistorico()`): a ficha aberta/criada passa a ser o estado
  “antes” do próximo gesto.
- **Ampliar a imagem não faz mais a arte sumir.** Puxar a alça para fora criava
  uma arte **4× maior que a área** (ela sumia, recortada pela área, sem
  volta). Agora `mkeLimiteResize()` trava: a arte **nunca passa do tamanho da
  área nem sai dela**, e continua dentro dela ao arrastar.
- **Arrastar para fora sempre deixa um pedaço visível** — `mkeLimite()` agora
  garante pelo menos 10% da área e 20% da arte dentro, **para qualquer
  tamanho** (antes o limite era fixo e uma arte grande saía quase toda da
  tela). Vale para a folha 1, para as páginas extras, para o grupo arrastado
  e para a seta (as duas pontas ficam dentro).
- **Alças maiores e mais fáceis de acertar**: as 4 alças de canto passaram de
  12 px para 14 px e ganharam uma área de clique maior (pseudo-elemento
  transparente de 7 px) — no dedo, o clique parava de “errar” a arte.
- **Barra rápida de alinhamento**: o botão **⇹** da barra da arte abre a aba
  Alinhar sem precisar abrir o painel.

- `version.json`, `package.json`/`package-lock.json` → **10.8.0**.
- Testes: nova suíte `tests/test_mockup_atalhos_v10.js` (**29 verificações**)
  — alinhar com 1 e com várias camadas, os três alvos, seta e camada girada,
  Ctrl+C/V/X com várias camadas, Ctrl+Z imediato, primeiro Ctrl+Z depois de
  abrir, ampliar sem sumir, proporção travada e limite de arraste.
  `test_mockup_v10.js` foi de 291 para **292 verificações**.
  Suíte completa: **29 suítes, tudo OK**.

## V10.7.4 — Ficha Técnica: as páginas adicionadas têm as mesmas opções de alteração de texto (2026-11-18)

**O pedido:** *“a opção de alteração/modificação de texto que tem no tipo de
tecido da primeira página não acontece nas páginas adicionadas”*.

**Ficha Técnica**

- **A barra de formatação (negrito, tamanho, cor, marcador e limpar) agora
  aparece e funciona no campo “tipo de tecido” de TODAS as páginas.** Ela
  estava escondida por dois defeitos:
  - **A barra é `position:fixed` (posição da tela), mas era posicionada com
    `window.scrollY + rect.top` (posição da página).** A rolagem era contada
    duas vezes: na folha 1 (rolagem ~0) a barra aparecia; na página
    adicionada, lá embaixo (rolagem de ~1200 px), a barra caía fora da tela e
    o usuário nunca via as opções.
  - **O botão de formatação só reconhecia a seleção quando o nó da seleção
    era um texto dentro do campo.** Com o **Ctrl+A** dentro do campo (que
    seleciona o campo inteiro), o nó era o próprio campo e a barra não
    abria. Agora o Ctrl+A também abre a barra — e ela fecha sozinha quando a
    seleção não está em um campo editável.
- **O título das seções (“CORES DO TECIDO”, “TIPO DE TECIDO”) é de cada
  página.** Antes o espelho da folha 1 sobrescrevia o título da página extra:
  a alteração de texto que a pessoa fazia na página adicionada era
  revertida. A página nova continua nascendo com o mesmo título da folha 1,
  mas **depois cada uma tem o seu**.
- **A formatação do texto do “tipo de tecido” sobrevive ao salvamento.** Na
  folha 1 o HTML era salvo (negrito, cor, tamanho); na página extra só o
  texto simples — a formatação se perdia ao reabrir a ficha. Agora as duas
  pages salvam do mesmo jeito.
- **O título da seção e o tipo de tecido da página extra entram no `.json`**
  e voltam com a página, no rascunho automático e no desfazer/refazer.
- **O resto não mudou:** a página nova continua nascendo limpa (sem cor, sem
  tipo de tecido e sem imagem da anterior) e o ⧉ Duplicar continua copiando
  tudo.

- `version.json`, `package.json`/`package-lock.json` → **10.7.4**.
- Testes: `test_pagina_nova_v10.js` passou de 34 para **48 verificações**
  (alteração de texto na página adicionada, título por página, formatação
  que sobrevive ao `.json`, barra que abre e que fica na tela) e ajuste da
  suíte do espelho (58 verificações).

## V10.7.3 — Ficha Técnica: a página nova nasce limpa (2026-11-18)

**O pedido:** *“quando clica pra criar uma nova pagina ele não pode copiar a
cor, o tipo de tecido e nem a imagem anterior. garanta pra mim que isso não
ocorra de novo”*.

**Ficha Técnica**

- **A página nova (＋ “Adicionar página”) não copia mais a cor, o tipo de
  tecido nem a imagem (arte) da página anterior.** Ela nasce limpa: paleta
  vazia, tipo de tecido vazio e nenhuma arte no quadro — só o convite para
  inserir a imagem.
- **O espelho da folha 1 também parou de mexer nisso.** Era ele que trazia
  a cor de volta: 150 ms depois de criada a página, qualquer mexida na folha 1
  devolvia a paleta e o tipo de tecido antigos. Agora **cor e tipo de tecido
  são de cada página** (o mesmo caminho que a grade de produção, desde a
  V10.7).
- **O resto da ficha continua espelhado** — nº, data, previsão, separador
  (texto e tamanho), títulos das seções, aviso, dados do cliente, medidas e
  produção. Nada se perdeu.
- **Apagar uma cor na página 2 apaga só na página 2** (antes apagava a mesma
  cor da folha 1, porque a paleta era espelhada).
- **A cor e o tipo de tecido de cada página agora sobrevivem ao salvamento**:
  entram no `.json` da ficha, no rascunho automático e no desfazer/refazer.
  Sem isso, a cor da página 2 se perderia ao reabrir a ficha.
- **⧉ Duplicar continua copiando tudo** (campos, grade, medidas, produção,
  cores, tipo de tecido e artes) — é a cópia de propósito. O manual e a ajuda
  da Ficha Técnica explicam a diferença entre “adicionar” e “duplicar”.
- `paginaNovaLimpa()` é a garantia final: se um dia alguém voltar a copiar
  cor, tecido ou arte na criação da página, essa chamada limpa a página.

- `version.json`, `package.json`/`package-lock.json` → **10.7.3**.
- Testes: nova suíte `test_pagina_nova_v10.js` (34 verificações — página
  nova limpa, espelho que não devolve cor, cor por página, duplicar que copia
  tudo, ida e volta no `.json` e no desfazer) e ajuste da suíte do espelho.

## V10.7.2 — Recibo sem página dobrada, recibo que se identifica como RECIBO e barra lateral enxuta (2026-11-18)

**Recibo**

- **O botão “🧾 Gerar recibo” (barra lateral da Ficha Técnica) não inventa mais
  item nem total.** O problema: na ficha técnica toda página extra nasce como
  **espelho da folha 1** (mesma produção) e continua espelhando quando a folha 1
  muda. O recibo somava a folha 1 **e** cada página extra — numa ficha de 2
  páginas o total saía **dobrado** (R$ 13.152 em vez de R$ 6.576) e o valor
  recebido sugerido nascia errado.
- Agora o Recibo reconhece a página que é **espelho** da folha 1 e não a conta
  de novo. Página em branco nunca entra; página com produção **própria**
  (fichas antigas) **entra** normalmente.
- A mesma regra vale para o **.json** importado (mesma porta de entrada) — o
  PDF nunca teve o problema porque lê só a primeira tabela.
- **A folha do recibo passa a se identificar como RECIBO**: a faixa preta
  mostra **“RECIBO · FICHA Nº 3418”** — o número é o da ficha anexada (o nº
  interno do recibo, 0001/0002…, continua só na lista de **Recibos salvos** e
  no “já recebido”) e a ficha também aparece no rodapé e no “Referente a”,
  como antes.
- **A palavra “FICHA TÉCNICA” saiu da folha**: no “Referente a” a origem
  agora entra como **“Ficha nº 3418”** — o documento inteiro (faixa, texto e
  rodapé) fala em RECIBO e em ficha só como referência.

**Ficha Técnica**

- **Saiu da barra lateral a seção “Páginas”** (os cartões de cada página com
  Imagem/Texto/Seta/Retângulo/Círculo/Camadas/Estúdio/Cor e os botões
  “Adicionar página”/“Página em branco”) — nunca era usada e ocupava metade
  da tela.
- **Nada se perde**: as ferramentas de cada folha já estavam na **régua ao
  lado da página** (a que mostra “Pág. 2”) e o “adicionar página” está na
  **faixa de miniaturas** (o **＋** e o **🗋**). O **⧉** (duplicar) e o **✕**
  (remover) da página em foco foram para o fim dessa régua.
- **Barra lateral mais estreita** de volta ao tamanho de antes (444px → 296px)
  e o par “Importar/Exportar backup” voltou a ter um botão por linha.
- Manual e ajuda da Ficha Técnica atualizados.

- `version.json`, `package.json`/`package-lock.json` → **10.7.2**.
- Testes: nova suíte `test_recibo_gerar_v10.js` (o botão da Ficha até o
  recibo, o espelho que não duplica e a faixa “RECIBO”).

## V10.7.1 — O sinal de 50% agora aparece NA FOLHA do Orçamento (2026-11-16)

O pedido: *"não aparece automaticamente os 50% no orçamento como pedi"*. Na
V10.7.0 o sinal existia só no painel do editor — a folha A4 da proposta não
mostrava nada.

- **Barra “SINAL DA PRODUÇÃO (50%)” na folha A4**, logo abaixo do TOTAL:
  aparece e se atualiza sozinha com os itens, e **sai na impressão/PDF**.
- Mostra **exatamente 50% do Total geral** (todas as páginas). Em orçamentos
  de várias páginas, a barra fecha a proposta: aparece só na **última página**.
- A **porcentagem** mudada no painel reflete na folha na hora — o rótulo
  acompanha (30% → “SINAL DA PRODUÇÃO (30%)”).
- **Valor digitado por cima** (caso raro): a folha mostra
  “SINAL DA PRODUÇÃO: R$ …” com uma faixa rosa na base da barra, também
  atualizando enquanto digita.
- Editar quantidade/valor **direto na folha** atualiza o sinal junto.
- Margens do layout denso encolheram um pouco para a barra caber sem estourar
  a A4 (assinatura e rodapé continuam presos no pé da folha).
- `version.json`, `package.json`/`package-lock.json` → **10.7.1**.
- Testes: a suíte do sinal passou a travar a folha (43 verificações: barra
  presente, 50/30/fixo, edição in-place, multi-página e impressão).

## V10.7.0 — Grade independente por página, sinal de 50% no Orçamento e barra lateral maior (2026-11-16)

**Ficha Técnica**

- **Página nova nasce com a grade VAZIA.** Até a V10.6.6 a grade de produção
  (tamanhos × quantidades) era copiada da folha 1 e continuava espelhando
  qualquer mudança dela. Agora a grade é de **cada página**: quem adiciona
  página para uma peça com grade diferente não precisa mais apagar os números
  herdados um a um. Os demais dados — **dados do cliente, linhas de produção,
  entrada e o número da ficha** — continuam espelhados da folha 1 em todas as
  páginas, como eram.
- **Botão “Mesma grade” na lateral da grade** das páginas extras: para os
  casos raros em que a página usa a mesma grade de tamanhos da anterior, um
  clique copia os números da página que vem antes dela (folha 1 para a
  página 2, página 2 para a 3…; páginas brancas são puladas). O botão não
  aparece na folha 1, não sai na impressão nem no PNG.
- Duplicar página (⧉) continua copiando a grade preenchida, como antes.
- Desfazer/refazer (Ctrl+Z/Ctrl+Y) agora devolve também a grade de cada página
  (antes só a da folha 1 — a das extras era sempre cópia).
- Salvar/rascunho/backup (.json) já guardavam a grade por página; o
  comportamento não muda para fichas salvas.
- **Barra lateral 50% mais larga** (296px → 444px) e botões redistribuídos:
  ferramentas de página em 3 colunas, “Adicionar página” e “Página em branco”
  lado a lado, e “Importar backup” + “Exportar só esta ficha” dividindo a
  mesma linha.

**Orçamento**

- **Sinal da produção**: cartão abaixo do Total geral mostrando **exatamente
  50% do total** dos itens (todas as páginas), atualizando junto com eles.
- A **porcentagem é editável** (padrão 50%; muda e recalcula na hora) e, nos
  casos raros, o **valor pode ser digitado por cima** — vira valor fixo, não
  acompanha mais o total até o botão **↺** (ou uma mudança de porcentagem)
  voltar ao cálculo. O valor digitado é formatado ao sair do campo
  (“350” → “350,00”; aceita “R$ 1.234,56”).
- O modo (percentual/fixo), a porcentagem e o valor entram no autosave, nos
  rascunhos, no .json e no desfazer/refazer do orçamento. “Novo orçamento”
  volta ao padrão (50% calculado). Não aparece na folha impressa.
- `version.json`, `package.json`/`package-lock.json` → **10.7.0**.
- Testes: nova suíte `test_orc_sinal_v10.js` (32 verificações) e a suíte do
  espelho da folha 1 passou a travar o novo comportamento da grade
  (57 verificações).

## V10.6.6 — Nome do arquivo do Recibo com cliente e data de hoje (2026-11-11)

- Exportação PNG e JSON: `RECIBO - Nome do cliente - DD-MM-AAAA` (data local de hoje, independente da data do pagamento).
- Imprimir/Salvar PDF: título temporário com o mesmo nome para sugestão do diálogo de salvar; título original volta após a impressão.
- Nome é saneado para Windows/macOS/Linux; cliente vazio vira `SEM CLIENTE`. Testes cobrem formatos e impressão.

## V10.6.5 — Recibo manual sem ficha ou PDF (2026-11-11)

- Botão de preenchimento manual em destaque e campo editável para número/código da ficha.
- Cliente, itens, total e pagamento podem ser informados sem importação; o PDF/.json fica opcional.
- Alterar o código de uma ficha importada desvincula o arquivo antigo e atualiza o valor já recebido pelo novo código.
- Um recibo manual em branco não é substituído automaticamente pela ficha ativa após recarregar a tela.
- Testes cobrem criação, pagamento total/parcial, salvamento, reabertura e correção manual após importação.

## V10.6.4 — OCR local no Recibo para PDF de ficha sem camada de texto (2026-11-11)

- PDFs digitalizados/gerados por impressão em imagem passam por OCR português
  local no navegador; PDFs com texto continuam no leitor nativo.
- Antes de criar o recibo por OCR, confirma nº da ficha, cliente, itens e total
  conciliado com quantidades × preços. Se falhar, mantém o recibo anterior.
- Inclui o motor OCR e o idioma português nos assets offline; teste de regressão
  cobre ficha escaneada, OCR incompleto, PDF digital e variações de pontuação.

## V10.6.3 — A faixa do recibo leva o nº da FICHA anexada (2026-11-06)

O pedido: *"se for colocar algum número de recibo aqui, coloque o número da
ficha técnica anexada."*

A faixa preta do recibo mostrava o **nº do recibo** (0001, 0002…). Agora ela
mostra o **número da ficha técnica** que originou o recibo:

| Situação | Faixa preta | Rodapé |
|---|---|---|
| recibo vindo de uma ficha | **FICHA Nº 3371** | “Ficha nº 3371 · CNPJ · emitido em …” |
| recibo digitado sem ficha | **RECIBO Nº 0001** (como antes) | “Recibo nº 0001 · CNPJ · …” |

- A etiqueta “Ficha nº …” que ficava pendurada em “Referente a …” saiu (o
  número agora está na faixa, uma vez só).
- O nº interno do recibo continua existindo em **Recibos salvos** (numeração,
  “já recebido por ficha” e aviso de repetido) — ele só não estampa mais a
  folha quando há ficha.
- `version.json`, `package.json`/`package-lock.json` e o selo do módulo foram
  para **10.6.3**.
- Testes: 3 verificações atualizadas (faixa com nº da ficha, rodapé sem “Recibo
  nº” e saída da etiqueta antiga).

## V10.6.2 — Assinatura da empresa no pé do recibo (2026-11-06)

O pedido: *"o recibo não precisa de assinatura do cliente, só a assinatura aqui
da empresa, tem uma assinatura com o nome Ésio Francisco, é dela que preciso no
recibo."*

O pé do recibo era só uma linha com o texto “VOOALTO UNIFORMES / Responsável
pelo recebimento”. Agora ele traz a **assinatura em imagem**, a mesma do
Contrato, com o nome do responsável embaixo:

| Antes | Agora |
|---|---|
| linha + “VOOALTO UNIFORMES” + “Responsável pelo recebimento” | **assinatura (imagem)** acima da linha, **Ésio Francisco** e **VOOALTO UNIFORMES** embaixo |

- A imagem é **a mesma do Contrato**, byte a byte (PNG 1039×199 embutido no
  módulo, 46 px de altura na folha): recibo e contrato saem com a assinatura
  idêntica. Vale para a tela, para a impressão/Salvar PDF e para o PNG.
- **Sem assinatura de cliente** no recibo.
- O campo **Responsável (assinatura)** continua editável; vazio mostra
  “Ésio Francisco”.
- `version.json`, `package.json`/`package-lock.json` e o selo do módulo foram
  para **10.6.2**.
- Testes: 6 verificações novas (imagem no pé da folha, nome/cargo, mesmo PNG do
  contrato, PNG válido e nítido, CSS do bloco).

## V10.6.1 — Recibo automático a partir da ficha, agora lendo o PDF (versão de teste) (2026-11-06)

O pedido: *"precisamos fazer uma versão de teste adicionando mais uma função no
sistema, o de criador de recibo automático baseado na ficha técnica pronta. Aí
com as opções de pagamento parcial ou total da produção (podendo ser alterada
de maneira manual)."*

Entrou a quarta aba, **🧾 Recibo** (marcada como **TESTE**), com um módulo novo
`criador_recibo/`. Ele **não altera** a ficha, o orçamento nem o contrato: lê a
ficha pronta e monta um recibo A4.

| Pedido | O que ficou |
|---|---|
| recibo automático **baseado na ficha pronta** | cliente (nome, CPF/CNPJ, telefone, endereço, cidade), nº da ficha, itens (modelo, qtd, unitário) e o total saem da ficha escolhida em **Minhas fichas**, da **ficha em edição** ou do botão **🧾 Gerar recibo** dentro da própria Ficha (postMessage). Também importa ficha/backup `.json` |
| **pagamento total ou parcial** | botão segmentado **Total** (quita; valor = total − desconto − já recebido) e **Parcial** (valor recebido + saldo devedor). A folha mostra total da produção, desconto, valor deste recibo, já recebido antes, saldo devedor e carimbo **QUITADO** quando fecha |
| **alterável de maneira manual** | total da produção (com aviso “ajustado à mão” e **recalcular pelos itens**), desconto, valor deste recibo, já recebido, cliente, itens, forma de pagamento, data, nº, referente, observações, responsável e cabeçalho da empresa. Digitar um valor menor no modo Total **passa sozinho para Parcial** |

Outros pontos que fizeram o recibo funcionar como documento:

- **Jogar a ficha e o recibo nascer pronto**: arraste o **PDF da ficha** (ou o
  `.json`/backup) para qualquer lugar da aba e o recibo é montado na hora. O
  PDF é lido pelo **pdf.js 3.11 vendorizado** em `assets/pdf/` (377 KB + worker
  de 1,1 MB, carregados só quando alguém solta um PDF); o texto passa por um
  interpretador do layout da ficha (rótulos espaçados, tabela “modelo × qtd =
  total”, total e entrada) e alimenta o mesmo `aplicarFicha` do .json. Selecionar
  na lista também carrega sem clique extra; com o recibo em branco, a ficha
  aberta na Ficha Técnica entra sozinha. PDF digitalizado (sem texto) e foto
  são recusados com aviso, sem perder o recibo em edição.
- **Numeração própria** (`vooalto_recibo_numero_v1`) que avança ao salvar;
  salvar de novo **atualiza** o recibo aberto em vez de duplicar, e nº repetido
  pede confirmação.
- **Histórico por ficha**: “já recebido antes” soma os recibos salvos com o
  mesmo nº de ficha (`vooalto_recibos_v1`); ao reabrir a ficha, o valor
  sugerido é o **saldo restante** e o total recebido fica visível.
- **➕ Outro (parcelas)**: salva o recibo atual e já prepara o próximo da mesma
  ficha — cliente, itens e valores continuam, o número avança e o valor
  recebido já vem com o saldo que sobrou.
- A folha imprime os **dados do cliente** da ficha (CPF/CNPJ, telefone,
  endereço e cidade) numa linha discreta abaixo do texto, quando existirem.
- **Valor por extenso** em português (`R$ 1.234,56` → “mil duzentos e trinta e
  quatro reais e cinquenta e seis centavos”), com centavos, milhões e bilhões.
- Saída **A4 vetorial** (imprimir/PDF), **PNG** (html2canvas) e **copiar texto**
  para WhatsApp; zoom só da folha reaproveita o `assets/zoom-folha.js`.
- **Fim da faixa branca no topo do PDF**: a marca d'água era um `<div class="wm">`
  com 470px de altura dentro da folha; a regra `.page > *{position:relative}`
  (mesma especificidade, escrita depois) anulava o `position:absolute` dela e o
  bloco entrava no fluxo do flex, empurrando o recibo ~290px para baixo no
  PDF/PNG. Agora a marca d'água é um **pseudo-elemento** `.page::after`, que
  nunca participa do layout: o recibo começa no topo (10mm) e a assinatura fica
  no pé da folha. `test_recibo_v10.js` confere que não existe mais elemento
  `.wm` e que `.page::after` é `position:absolute`.
- **Recibo no site publicado**: a Edge Function `site` que estava no ar
  (versão 9) não tinha a rota `/recibo/` — o shell abria `/site/recibo/`,
  a função respondia 404 e o iframe caía no próprio app. Função
  republicada (versão 10, mesma lógica de `supabase/functions/site/index.ts`):
  `/site/recibo/` agora devolve o módulo (200, `Text/HTML`). Conferido do
  banco com `pg_net`: `/`, `/home`, `/ficha/`, `/orcamento/`, `/contrato/`,
  `/recibo/`, `assets/pdf/pdf.min.js` e `version.json` (10.6.1) respondendo,
  caminho inexistente em 404. O `README.md` da função ganhou checklist de
  publicação (rota nova só vale depois de publicar a função).
- **Atualização chega na hora**: o service worker entregava o HTML do cache
  mesmo ao recarregar, então correção publicada parecia não ter entrado. Agora
  **navegação é rede-primeiro** (4 s de espera) e só cai no cache sem internet;
  CSS, JS e imagens continuam cache-first. `version.json` foi para **10.6.1**,
  o que faz o shell mostrar o aviso de nova versão.
- Rascunho do recibo em edição salvo sozinho (`vooalto_recibo_autosave_v1`) e
  cabeçalho da empresa em `vooalto_recibo_empresa_v1`. Tudo com prefixo
  `vooalto_`, então entra no **Backup Completo**; a mesclagem de backup une os
  recibos por id e mantém o maior número (feito nos três módulos que sabem
  restaurar backup: shell, Ficha e Orçamento).
- No site publicado, a rota limpa é `/recibo/` (adicionada ao `ROTAS` da Edge
  Function `site`).

Testes novos: `tests/test_recibo_v10.js` (118 verificações: extenso, leitura de
valores, ficha → recibo, total x parcial, alteração manual, itens, numeração,
já recebido, recibos salvos, parcelas, rascunho, importação, arrastar e soltar,
mesclagem de backup, impressão e tema). `tests/test_recibo_pdf_v10.js` prova a
leitura num PDF real do repositório (`Ficha_Tecnica_ALTERNATIVE_3371.pdf`):
número, cliente, CPF/CNPJ, telefone, endereço, cidade, 2 itens, total e
entrada. `test_shell_v10.js`, `test_contrato_v10.js` e
`test_site_publicado_v10.js` foram atualizados para as quatro abas.

## V10.5.0 — Imagem que entra já entra leve (fim do "memória cheia") (2026-11-05)

O pedido: *"deu memória cheia das imagens; não existe a possibilidade de
toda a imagem que a gente manda reduzir o tamanho dela pra caber na memória,
sem perder muita qualidade?"*

Já havia uma redução parcial desde a V7.1.1 (1600px, só em alguns caminhos e
mantendo PNG gigante). Agora existe um otimizador único
(`assets/imagem.js`), ligado em **todas** as entradas:

| Regra | Por quê |
|---|---|
| lado maior ≤ **1600px** | a folha A4 tem 794px — 1600px é impressão a ~200dpi, sem diferença visível |
| foto vira **JPEG q85**, com degraus suaves até ~**700KB** | foto de celular de 5–15MB cai para 200–600KB |
| desenho com transparência vira **WebP com alfa** (ou PNG menor) | não perde o recorte/transparência |
| imagem já leve (≤300KB), SVG e GIF passam **intocados** | logo/ícone não perde qualidade nenhuma |
| qualquer falha devolve a imagem **original** | otimizar nunca impede de colocar a imagem |

Onde foi ligado: upload/arrastar/colar/trocar imagem/recorte/revincular na
Ficha (todos já passavam pelo `v7DownscaleDataURL`, que agora delega),
assinatura e salvar rascunho no Orçamento, e artes no estúdio da peça
(`mockup/peca_editor.js`).

E o passado também se resolve: **ao salvar ou abrir uma ficha antiga**, as
imagens grandes que já estavam nela são otimizadas (e a ficha é regravada
leve) — é isso que destrava a memória de quem já tinha ficha pesada salva,
sem ninguém precisar refazer nada.

Testes novos: `tests/test_imagem_otimizada_v10.js` (canvas/imagem falsos e
determinísticos: teto de dimensão, queda de peso >80%, alfa preservado,
leve intacta, falha devolve original, `otimizarEmObjeto` numa ficha).

## V10.4.0 — Nome do PDF, fim dos rascunhos duplicados e zoom só da folha (2026-11-05)

Três pedidos do usuário:

| Pedido | O que ficou |
|---|---|
| *"ao salvar uma ficha técnica como PDF, o nome é 'Ficha técnica' + nome do cliente + a data que a ficha está sendo salva"* | o título (que é o nome sugerido do PDF) vira **`Ficha técnica <Cliente> <DD-MM-AAAA>`** nos dois caminhos de PDF (`exportarPDF` e o modal de download); o PNG também ganhou a data no nome |
| *"às vezes duplica os rascunhos; os de mesmo nome devem ser sempre substituídos pela nova versão"* | salvar ficha/rascunho com nome que já existe **substitui o registro** (mesmo nome ignorando caixa/acentos), renomear para nome existente também substitui, o que chega da nuvem com mesmo nome substitui em vez de duplicar, e **duplicados que já existiam são limpos na abertura** (fica a versão mais recente) |
| *"tem que ser possível dar zoom na ficha técnica ou no orçamento sem dar zoom no aplicativo inteiro"* | novo `assets/zoom-folha.js`: botões flutuantes −/%/+/⤢ e **Ctrl+rolagem sobre a folha** dão zoom **só nas folhas** (`#pw` na ficha, `#preview-pages-container` no orçamento); barra lateral e formulários não mudam; o nível fica lembrado por módulo; **imprimir/PDF/PNG saem sempre em 100%** |

Testes novos: `tests/test_zoom_pdf_dedupe_v10.js` (24 verificações nos dois
módulos reais: título do PDF, limpeza de duplicados pré-existentes,
substituição ao salvar, zoom aplicado só na folha e suspensão na exportação).

## V10.3.0 — Rascunhos salvos online: os mesmos em todos os aparelhos (2026-11-05)

O pedido: *"conecte os rascunhos pra ficar online pra todos os usuários que
estiverem usando o aplicativo, de maneira totalmente online."*

E o ajuste do usuário depois: *"editamos fichas diferentes nos computadores,
acredito ser melhor só o compartilhamento dos rascunhos."* Ou seja: **só os
rascunhos salvos** compartilham — o trabalho em andamento continua local.

| Rascunho | O que ficou |
|---|---|
| Minhas fichas (botão "Salvar ficha") | **online**: cada ficha vira `ficha_salva` na nuvem e aparece em todos os aparelhos |
| Rascunhos de orçamento (botão "Salvar Rascunho") | **online**: cada um vira `orcamento`, com nome/valor/itens |
| Ficha em andamento (autosave) | **continua só neste aparelho** — cada computador edita uma ficha diferente, e compartilhar esse slot único faria um pisar no outro |
| Rascunho anterior ("Nova ficha") e proposta em edição | **só neste aparelho**, pelo mesmo motivo |

Regras da sincronização (`assets/rascunhos.js` + migration
`20261105000100_vooalto_rascunhos_online.sql`, já aplicada no projeto
Supabase `altoprints`):

- **todo mundo vê os mesmos rascunhos salvos** — não há login; a chave
  publicável só executa as funções `vooalto_rascunho*` (a tabela tem RLS e
  nenhuma policy, como a de numeração);
- **apagar apaga em todo lugar**: a exclusão grava uma "tumba" que viaja
  para os outros aparelhos no próximo ciclo (a cada ~12 s, ao voltar para
  a aba e ao reconectar);
- **conflito = a edição mais recente vence**, e o aparelho que perde
  guarda a cópia dele em `vooalto_rasc_conflito_*` (nada some em silêncio);
- **sem internet nada trava**: o trabalho continua local e sobe sozinho
  quando a rede volta (envio idempotente, com teto de ~9 MB por rascunho);
- cada módulo tem seu **próprio cursor** de sincronização (abrir a Ficha
  não "pula" rascunhos de orçamento ainda não baixados).

O armazenamento local NÃO mudou de formato: quem já tinha rascunhos salvos
sobe tudo na primeira abertura desta versão.

Testes: `tests/test_rascunhos_online_v10.js` (30 verificações, dois aparelhos simulados
contra uma nuvem falsa: enviar, baixar, editar, apagar, offline→online — e a
trava de que `ficha_viva`/`orcamento_vivo` NUNCA são registrados). As funções
SQL foram testadas de verdade no projeto (salvar/listar/excluir, com
limpeza dos dados de teste).

## V10.2.1 — "Fichas já saídas": a base de quanto está vendendo (2026-11-04)

O pedido: *"só queria que nunca usássemos números repetidos nas fichas, sempre
em ordem crescente, pra termos uma base de quanto estamos vendendo conforme elas
sobem."* Os números já eram únicos e crescentes desde a V10.2.0 — o que faltava
era **ver a conta**.

| O que faltava | O que ficou |
|---|---|
| Ninguém sabia quantas fichas já tinham saído, só o "último número" | painel **"Fichas já saídas"** na barra lateral: último nº − 3388 + 1 |
| A conta somava só este aparelho | a conta é da **nuvem**: soma as fichas de todas as máquinas da produção |
| O número só se atualizava ao reabrir o app | repinta a cada reserva e no boot |
| Abrir o app podia gastar um número só para mostrar a contagem | a contagem **só olha**, nunca reserva (teste garante) |

E um bug sério que apareceu no site publicado:

| O que acontecia | Por quê | O que ficou |
|---|---|---|
| No site, os três módulos apareciam como **código na tela** | o gateway do Supabase decide o Content-Type pela **extensão do caminho** e força `text/plain` em tudo que termina em `.html`; os iframes apontavam para `criador_ficha_tecnica/index.html` | o servidor **redireciona** `.html` para a rota limpa (`/ficha/`, `/orcamento/`, `/contrato/`) e o shell escolhe o endereço em `enderecoModulo()` |

O servidor local (`127.0.0.1:4800`) continua com o comportamento de sempre: quem
usa a pasta não muda nada.

Testes novos: `tests/test_site_publicado_v10.js` (12 verificações) e o cenário 6
de `tests/test_nuvem_num_v10.js` ("abrir o app NÃO reserva número nenhum").

## V10.2.0 — O nº da ficha é único entre máquinas, a página branca herda ele, e o app fica no ar no Supabase (2026-11-03)

A ficha técnica é usada em mais de um computador. O número era um contador
solto no navegador: duas máquinas podiam imprimir a ficha 3388 para clientes
diferentes, e o número "sumia" na página em branco. Esta versão resolve as
duas coisas e põe o app publicado.

| O que acontecia | O que ficou |
|---|---|
| O número vinha do `localStorage` de cada aparelho: duas máquinas chegavam ao mesmo número | o número é uma **reserva na nuvem** (Supabase). A numeração parte de **3388** e só anda para cima |
| Não havia como saber se o número já era de outra máquina | cada reserva consulta `public.vooalto_numeros`; número **em uso ou em backup em outra máquina é recusado** |
| Recusar o número travava o trabalho | o app **"joga o dígito superior"**: pega o próximo livre, avisa na barra lateral e no "Ajustes" |
| Sem internet a ficha ficava sem número | reserva **local** na hora e o histórico sobe sozinho quando a rede volta (`vooalto_registrar_lote`) |
| **A página em branco perdia o número** (bug relatado) | a branca nasce com o **mesmo** nº da folha 1, acompanha as mudanças e o rodapé mostra o número dela |
| Um número próprio digitado na branca era sobrescrito pelo espelho da folha 1 | o campo ganha `data-num-proprio` e manda: o espelho, a reserva e o `.json` respeitam |
| O `.json` salvava o nº da branca vazio | `v7CapturarPaginaExtra` guarda `hdr.fbNum` quando o número é próprio; ficha antiga (sem `fbNum`) herda o da folha 1 |
| O site não estava no ar | Edge Function **`site`** publica o app em `supabase.co/functions/v1/site/` (Storage primeiro, GitHub depois) |

Detalhes que custaram tempo e não podem ser esquecidos:

1. **O gateway troca `text/html` por `text/plain`.** Qualquer resposta com o
   content-type exatamente `text/html` (minúsculo) sai como texto e o navegador
   mostra o código-fonte. `Text/HTML`, `text/HTML` e `TEXT/HTML` passam
   intactos — e MIME é case-insensitive. Por isso o HTML sai como `Text/HTML`.
   Mascarar como `image/svg+xml` faz o navegador **baixar** o arquivo.
2. **URL terminada em `.html` é forçada a `text/plain`** pela extensão do
   caminho, ignorando o cabeçalho. O app inteiro é servido na raiz (`/site/`) e
   a capa de entrada em caminho **sem** extensão (`/site/home`).
3. **`service-worker-allowed` fica preso a `/functions/v1/site/`.** Um escopo
   `/` tomaria o domínio inteiro e quebraria a API REST do projeto.
4. **O `bash` do ambiente não alcança `*.supabase.co`**: toda verificação
   remota passa por `pg_net` (`net.http_get` + `net._http_response`).
5. **Upload para o Storage precisa de chave `service_role`** — a publicável é
   barrada pela RLS. Por isso o site lê do GitHub (`main`), que já funciona.

Numeração e testes:

- `supabase/migrations/20261103000100_vooalto_nuvem_numeros.sql` — tabelas
  `vooalto_numeros` e `vooalto_dispositivos` (RLS ligada, sem políticas) e 9
  funções `SECURITY DEFINER` executáveis por `anon`.
- `ATUALIZACAO_V10/assets/nuvem.js` — cliente `window.VooaltoNuvem`
  (`reservar`, `proximoLivre`, `verificar`, `registrarLote`, `estado`…), com
  fila local e retentativa.
- `tests/test_nuvem_num_v10.js` — 39 verificações contra um Supabase falso com
  a mesma semântica do SQL, incluindo o caso offline. Entrou no `npm test`.

## V10.1.0 — Ficha Técnica: a folha 1 manda nas outras páginas (2026-10-30)

A ficha técnica é **uma** ficha com várias páginas, não várias fichas. A folha 1
carrega a configuração (número, data, previsão, separador, títulos, aviso,
paleta, grade, medidas, produção e entrada) e as páginas 2, 3… são a mesma ficha
com outra arte. O que estava errado era a hora da cópia e o que ficava de fora:

| O que acontecia | O que ficou |
|---|---|
| O **tamanho do separador** (`sepFontSize`) não era copiado: a página nova nascia em 7px mesmo com a folha 1 em 12px. Pior: o campo nem entrava no autosave/JSON/desfazer, então o tamanho voltava para 7px ao reabrir a ficha | o tamanho é salvo, restaurado e aplicado (campo **e** estilo inline) em todas as páginas |
| O **título das cores** e o **título do tecido** (campos editáveis) não eram copiados: a página nova mostrava "CORES DO TECIDO"/"TIPO DE TECIDO" enquanto a folha 1 mostrava o que o usuário escreveu | copiados na criação e espelhados depois |
| O **texto do aviso** ("⚠ PODEM HAVER DIVERGÊNCIAS…") não era copiado: páginas com avisos diferentes na mesma ficha | copiado e espelhado |
| Depois de criada, a página extra só acompanhava **medidas** e **dados do cliente**. Trocar o separador, o título, o aviso, a paleta, a grade, a produção ou a entrada deixava as outras páginas com a configuração do momento em que nasceram | espelho único e contínuo da folha 1 (150 ms de debounce), idempotente — roda de novo sem tocar no DOM |
| Apagar uma cor **na página 2** só sumia da tela: o espelho a trazia de volta no instante seguinte | apagar numa cópia apaga a mesma cor da ficha (folha 1, por posição) |
| **Id de página repetido**: com 3 páginas, remover a do meio e adicionar outra criava dois `folha_p3`. A página nova era um "fantasma" — todo `$('..._p3')` achava a antiga, e a configuração ia para a página errada | o id é o primeiro livre (`p4`) |
| O rodapé anunciava **"Página 1 de 4"** numa ficha de 3 páginas (o contador somava a página removida) e a página nova mostrava o número do id, não o da posição | a criação chama a renumeração, que recalcula total, rodapé, plaquinhas e ordem a partir do DOM |
| O **desfazer** devolvia os campos da folha 1 e deixava as páginas extras no estado desfeito | o desfazer espelha depois de restaurar |

Teste novo: `tests/test_espelho_p1_v10.js` — 50 verificações (cópia na criação,
espelho contínuo, remover/adicionar página, salvar/restaurar, página branca).

## V10.0.0 — A terceira ferramenta: 📄 Contrato (2026-10-30)

O Vooalto passa a ter **três** ferramentas. Entrou o **Criador de Documento
Contratual**, que até aqui rodava à parte: agora abre na mesma janela, na mesma
porta, junto da Ficha Técnica e do Orçamento.

| O que mudou | Detalhe |
|---|---|
| Nova aba **📄 Contrato** na barra do topo | abre `criador_contrato/` em tela cheia, como os outros dois módulos |
| Carregamento **sob demanda** | o iframe só recebe `src` quando a aba é clicada. O bundle tem ~10 MB: carregá-lo na abertura dobraria o tempo de entrada no sistema |
| **Offline de verdade** | o bundle entra no precache do service worker em **segunda fase** (`PRECACHE_PESADOS`), um arquivo por vez, para que uma falha em 10 MB não derrube a instalação inteira |
| Contrato no **backup completo** | `vooalto_contrato_state_v2` entra na exportação e na mesclagem (sem sobrescrever o que está em uso) |
| **Chave de API fora do backup** | `vooalto_gemini_api_key_v1` foi para `SKIP_KEYS`: o `.json` de backup circula por e-mail/WhatsApp e credencial não pode viajar junto |
| **Zerar dados / Limpar cache** | os dois utilitários agora reconhecem também o cache `vooalto-contratos-*` e o estado do contrato |
| Renumeração da ajuda e do manual | 1 Ficha · 2 Orçamento · 3 Contrato · 4 Salvamento · 5 Tema · 6 Atalhos · 7 Dúvidas |

### O problema que quase passou

O motor de contratos, no `<head>`, apagava **todos** os caches da origem menos
o dele (`if (n !== "vooalto-contratos-v3") caches.delete(n)`). Copiado como
estava, ele apagaria o precache da V10 na primeira vez que a aba Contrato
abrisse — e o sistema perderia o modo offline, sem nenhum erro visível. A cópia
embarcada sai corrigida por `tools/atualizar_contrato.py` (que **falha** se o
texto original mudar) e o teste `tests/test_contrato_v10.js` (29 verificações)
trava a correção.

O `sw.js` do motor **não** é embarcado de propósito: um service worker com
escopo `/criador_contrato/` assumiria aquela página e ela deixaria de usar o
precache da V10.

### Estrutura

- `VERSAO_9_0/` → `VERSAO_10_0/`, `ATUALIZACAO_V9/` → `ATUALIZACAO_V10/`,
  `build_v9_pwa.py` → `build_v10_pwa.py`, suítes `*_v9.js` → `*_v10.js`.
- `version.json`: `{"app":"vooalto-v10","version":"10.0.0"}` (fonte única lida
  pelos dois servidores).
- `LEGACY_CACHE_PREFIXES = ['vooalto-v9-', 'vooalto-v8-']`.
- Testes: 16 suítes jsdom + 15 testes Python (novos: `test_contrato_v10.js` e
  três testes de build sobre precache em duas fases, cópia corrigida e
  `__pycache__`).

## V9.1.2 — Auditoria de código: dinheiro, backup e injeção (2026-10-30)

Rodada de revisão do repositório inteiro. Nenhuma estrutura de ficha ou de
orçamento mudou; o que mudou é o que estava errado em silêncio. Tudo com teste
automatizado novo (`tests/test_melhorias_v10.js`, 39 verificações, mais 5 testes
Python).

### 1. Dinheiro (o único item que podia imprimir número errado)

| O que acontecia | O que ficou |
|---|---|
| `parseBRL` apagava **todo** ponto antes de converter: `"10.50"` virava **1050** (100×). Quem digitava com ponto decimal, colava de planilha ou usava teclado numérico vendia por 100 vezes o preço | leitor único e tolerante: `1234.56`, `1.234,56`, `1,234.56`, `10,50`, `1.234` e `0.5` todos corretos; entrada inválida = 0 (nunca `NaN`) |
| A **mesma** célula de valor unitário do orçamento tinha dois leitores: a barra lateral lia `10.50` como 10,5 e a edição na folha A4 como 1050 | `orcParseMoney` é a regra única dos dois caminhos |
| Total da linha do orçamento saía com 3 casas quando o valor tinha centavos fracionados (`1.234,568`) | sempre 2 casas |

### 2. Backup e restauração

| O que acontecia | O que ficou |
|---|---|
| `gravarFichasIDB`, ao não abrir o IndexedDB (ou falhar no meio), jogava **todas** as fichas — fotos em base64 incluídas — no `localStorage`, e gravava o índice de qualquer jeito. A lista mostrava ficha que não existia | o dado nunca vai para o `localStorage`; a falha vira `{ok:false}` com motivo, e o índice só é gravado depois do dado |
| `restaurar()` devolvia `{ok:true}` sempre: a tela dizia "Backup importado com sucesso" mesmo sem gravar nada | devolve `ok:false` com a explicação; a UI mostra "O backup NÃO foi importado" e garante que os dados atuais continuam intactos |
| No modo "substituir", o `localStorage` era apagado **antes** de gravar as fichas: uma falha deixava o usuário sem os rascunhos e sem o backup | grava as fichas primeiro; só depois substitui o `localStorage` |
| O selo "último backup" era gravado antes de o arquivo sair (e o seletor de pasta pode ser cancelado) | só é gravado depois que o arquivo foi gerado |
| Leitura do banco abria **uma transação por ficha** (N+1) — segundos de interface travada com muitas fichas | uma transação, dois pedidos (`getAllKeys` + `getAll`); gravação do lote em uma transação só |

### 3. Segurança

| O que acontecia | O que ficou |
|---|---|
| Nome de cor vinha de digitação **e de `.json` importado** e entrava cru no `innerHTML`: `"><img src=x onerror=...>` executava script na página (e podia reescrever todas as fichas) | hex validado e texto escapado nos dois construtores de chip (folha 1 e páginas extras) |
| Ouvintes de `postMessage` aceitavam mensagem de **qualquer origem** e todo envio usava `'*'`: uma página que obtivesse um handle da janela trocava aba, tema ou disparava recarga | só a própria origem é aceita (`e.origin`), e os envios usam `targetOrigin` explícito |

### 4. Interface e PWA

| O que acontecia | O que ficou |
|---|---|
| O `<style>` anti-flash era criado sem nunca ser anexado e escrito sem `id`: a remoção em `setShellTheme` não achava nada e as regras `!important` ficavam **para sempre** — quem trocava para o claro continuava com o shell escuro | o estilo é escrito com `id="__theme_boot"` e removido quando o tema é aplicado |
| Lista "Minhas fichas" cortava em **200** em silêncio: a ficha continuava no IndexedDB mas sumia da tela | teto de 1000 e aviso explícito quando estourar (com dica de exportar backup) |
| A Ficha Técnica oferecia "Poppins" e "Montserrat" na ferramenta de texto, mas só o Orçamento declarava `@font-face` — o mesmo `.json` imprimia com fonte diferente em outra máquina | `assets/fonts.css` compartilhado pelos quatro documentos; Montserrat (não embarcada) saiu do seletor |
| O precache do service worker era uma lista manual: arquivo novo fora de `assets/`/`icons/` ficava fora do cache **e** do hash, então quem já tinha o app nunca recebia a atualização e tomava 404 offline | o build percorre a pasta; teste garante que todo `src`/`href` publicado existe e está no precache |
| Versão copiada em `server.js`, `server.py` e `package.json`; o health check compara a versão exata, então divergir fazia o `.bat` acusar "outra versão do Vooalto" na porta | `version.json` é a fonte única, lida pelos dois servidores |
| `OPTIONS` dava **501** no `server.py` e **405** no `server.js` (e o `.bat` usa o Python quando não há Node) | os dois respondem 405 com `Allow: GET, HEAD` |

### 5. Repositório

- CI em `.github/workflows/ci.yml`: `npm test`, `npm run test:python` e a
  conferência de que o `sw.js` commitado corresponde ao conteúdo do app
  (Ubuntu e Windows). Antes não havia automação nenhuma.
- `uploads/` (5,2 MB de uma cópia da **V5**, com README falando da porta 4280 e
  de um `.bat` que não existe) saiu do repositório — era o arquivo que alguém
  editaria por engano no lugar do app.
- `VOOALTO_V10_PWA.zip` deixou de ser versionado (vai como artefato de release).
- `PLANO_V10.md`, `manual.html` e `README.md` corrigidos onde diziam que o tema
  padrão era o claro (é escuro desde a V9.3), que a suíte tinha "330
  verificações em 12 arquivos" e que a versão era 9.0.0.

## V9.1.1 — Pente fino: o que estava perdendo trabalho (2026-10-28)

Segunda rodada de auditoria sobre a V9.1.0, com a mesma regra: **nem a ficha
técnica nem o orçamento mudam de estrutura**. Tudo aqui é correção de
comportamento, provada por teste automatizado.

### 1. Correções que salvavam dado errado

| O que acontecia | O que ficou |
|---|---|
| **Duplicar página** inseria a cópia **antes** da original (`v7DuplicarPagina` usava a posição no array, mas `v7CriarPaginaRestaurada` conta as folhas na tela, onde a folha 1 entra na conta) | a cópia fica logo depois da original e a numeração sai certa (1, 2, 3, 4) |
| Ao duplicar, o **array `paginas` ficava fora da ordem da tela** — e é esse array que o `.json`, o autosave e a impressão percorrem | `v7Renumerar` reordena o array pela ordem real das folhas |
| Girar a camada em 90° numa folha A4 (794 × 1123) girava de verdade ~36°, porque a conta usava % puro | `mkeRotPonto` virou **consciente da proporção** da área: 90° é 90°, `Alt+←/→` e o campo de graus batem com o que se vê |
| Girar uma **seta** não fazia nada (seta não usa `rot`, e o código só mexia nele) | a seta gira movendo as duas pontas, presas dentro da área |
| Espelhar uma **seta** não fazia nada | as duas pontas são refletidas (`x = 1 − x`, `y = 1 − y`) |
| O `.json` gravava as camadas da folha 1 sem `name/hidden/locked/op/flip/fit` → reabrir **ressuscitava camada oculta** e perdia o cadeado | `capturarFichaParaJSON` usa `serLayer` (a mesma serialização do autosave) |
| Reabrir um `.json` perdia o **nome do arquivo** da foto (“frente polo” voltava a “Imagem 2”) e o tamanho real em px (aviso de foto em baixa) | `serLayer` grava `_fileName`, `_nw` e `_nh` |
| **Imagem que não carrega** (arquivo apagado, base64 corrompido) fazia a camada **desaparecer sem aviso** — posição, tamanho e nome iam junto | a moldura continua na ficha, marcada com `_semImagem` e tracejado na tela (não sai na impressão), e a foto volta por “Revincular imagens” |
| **Cota do `localStorage` estourada** derrubava o autosave inteiro: o trabalho do dia sumia | 1ª tentativa completa; se estourar, o rascunho é gravado **sem o base64 das fotos** (páginas, textos, grade, produção e molduras preservados) e o selo avisa “Salvo sem as fotos” |
| `savLayers` (`va3_layers`) guardava **base64 de imagem no `localStorage`** — justamente o que o PLANO §10 proíbe (cota e travamento) | a cópia de emergência guarda geometria e atributos, nunca a foto |
| Excluir várias camadas com Delete dizia **“0 camadas removidas”** (a conta era feita depois de limpar a lista) | o toast mostra a quantidade certa |
| **“Nova ficha”** apagava o autosave, mas deixava a cópia de emergência (`va3_layers`) com as camadas antigas — no próximo carregamento o mockup da ficha anterior **voltava** | `clearAllLayers` também atualiza a cópia de emergência: ficha nova começa limpa de verdade |
| **Abrir outra ficha e apertar Ctrl+Z** desfazia uma operação de **página** da ficha anterior (a pilha de páginas não era limpa) — dava para apagar uma página da ficha recém-aberta | `restaurarDeJSON` zera as pilhas de páginas e de camadas: documento novo, histórico novo |
| **“Ocultar camada”** no menu de contexto não fazia nada nas **páginas extras** (a ação procurava a camada só na folha 1) | a ação recebe o id da página em foco e esconde/mostra de verdade |

### 2. Orçamento

| O que acontecia | O que ficou |
|---|---|
| **Salvar assinatura sem desenhar nada** trocava a assinatura padrão por um PNG transparente — a proposta saía sem assinatura | avisa “Desenhe sua assinatura antes de salvar” e mantém a que existia; se o navegador não entregar os pixels, também avisa em vez de quebrar |
| **Exportar PNG** sem a `html2canvas` (CDN fora do ar/offline) escondia a barra lateral e as abas e **não devolvia mais** — a tela ficava sem interface | a checagem vem antes de esconder qualquer coisa, com aviso “use Imprimir”; a interface é restaurada mesmo se algo falhar no meio |
| **Autosave do orçamento** com a cota cheia não gravava nada (só o selo “não salvou”) | tenta de novo **sem a assinatura** (que é o que pesa) e avisa “Salvo sem a assinatura” |
| **Salvar rascunho de orçamento** falhava em silêncio e ainda dizia “salvo com sucesso!” | grava sem a assinatura; se ainda não couber, descarta os mais antigos; se nada couber, **avisa que NÃO foi salvo** (nada de elogio falso) |
| **Excluir rascunho** dizia “excluído” mesmo quando a gravação falhava | avisa “não foi possível excluir agora” |
| **Adicionar ou duplicar página** não agendava o autosave | a página nova é gravada na hora (antes, fechar a aba em seguida perdia a página) |

### 3. Testes

`tests/test_mockup_v10.js` — **290 verificações** (eram 258 na V9.1.0):
além de tudo o que já existia, agora cobre desfazer/refazer na folha 1 e nas
páginas extras, remover a página em foco sem levar a régua junto, preencher em
`cover`, girar/espelhar seta, recorte sem a biblioteca, **ida e volta do `.json`
com camada de imagem em página extra**, **imagem quebrada mantendo a moldura**,
**rascunho de emergência sem fotos** (com cota simulada), `va3_layers` sem
base64, a numeração das páginas depois de remover uma do meio, **“Nova ficha”
apagando o mockup antigo da cópia de emergência**, **ocultar camada na página
extra**, **Ctrl+Z logo depois de abrir uma ficha** e a **moldura sem imagem
voltando do `.json`** (e a foto reaparecendo quando a imagem é substituída).

`tests/test_orc_features_v10.js` — **48 verificações** (eram 34): assinatura em
branco, assinatura desenhada, exportação PNG sem a biblioteca, autosave com a
cota cheia (sem a assinatura), rascunho que não cabe avisando em vez de mentir
e o autosave disparado ao adicionar/duplicar página.

A suíte inteira (`npm test` + `npm run test:python`) continua passando.

---

## V9.1.0 — Estúdio do mockup: o que faltava para trabalhar as artes (2026-10-28)

Pedido: *"melhore todos os aspectos que facilitam o preenchimento e o uso do
aplicativo. ponto principal pra utilidade dos materiais de edição da parte onde
coloco os mockups na ficha técnica"*.

**Regra do pedido respeitada à risca: a estrutura da ficha técnica e do
orçamento não muda.** Nenhum campo, seção, tabela ou medida da folha A4 foi
criado, removido ou deslocado. Tudo o que entrou é **ferramenta**: fica em volta
da área do mockup, é escondido na impressão e na pré-visualização, e usa os
tokens do tema (a folha continua branca no claro e no escuro).

### 1. O que era ruim antes

| Situação | Por que atrapalhava |
|---|---|
| A 2ª imagem entrava **exatamente sobre a 1ª** (todas no centro, com o mesmo tamanho) | depois de soltar duas fotos, uma cobria a outra e não dava para saber o que havia embaixo |
| A barra só aparecia **depois** de selecionar, e era a única porta para as ações | trocar uma arte exigia apagar, procurar o arquivo e reposicionar tudo |
| A área do mockup tem ~500 × 300 px | impossível alinhar detalhe, e uma arte arrastada para fora "sumia" (a área recorta) |
| Lista de camadas só com ícone + nome + ✕ | sem olho, sem cadeado, sem renomear, sem ordem |
| Não havia espelhar, girar 90°, opacidade, alinhar, distribuir nem precisão | tudo era feito a olho, no mouse |
| O botão 🔒 dizia "travar a posição", mas o código travava a **proporção** | a pessoa "travava" e a camada continuava se movendo |
| `toggleProp()` não gravava (`savLayers`/`snap` faltando) | a trava se perdia ao recarregar |
| Colar um print (Ctrl+V) não fazia nada | obrigava a salvar o print em arquivo antes de importar |
| Nome da camada era escrito com `innerHTML` | texto digitado podia injetar marcação na lista |

### 2. Ferramentas novas (todas fora do documento impresso)

**Régua presa na área** (`+ imagem`, `⤢ ampliar`, `📐 guias`, `🗂 camadas`,
`🧲 ímã`, `🎛 ferramentas`) e **painel com 4 abas**:

* **Ajustes** — duplicar, espelhar H/V, girar 90° (⟲/⟳), zerar rotação,
  **substituir a imagem mantendo tamanho e posição**, recortar, opacidade
  (10–100%), travar posição, travar proporção.
* **Alinhar** — encostar à esquerda/direita/topo/base, centralizar em cada eixo,
  centralizar na área, caber na área e **distribuir** com espaçamento igual
  (3+ camadas selecionadas com Shift+clique).
* **Organizar** — **lado a lado** (frente e costas na mesma altura, o caso mais
  comum), empilhado, grade automática, encaixe, **moldura justa** (tira a tarja
  em volta da imagem) e **mesmo tamanho**.
* **Precisão** — X, Y, largura, altura em % da área, rotação em graus, leitura
  do **tamanho impresso em milímetros** (calculado pela largura de 210 mm da
  folha) e **baixar só a área em PNG** (para mandar a arte ao fornecedor).

**Modo ampliado (⤢)** — a área do mockup ocupa a janela, com fundo escurecido e
uma barra própria (lado a lado, guias, fechar). `Esc` volta. Ao imprimir,
exportar PNG/PDF, gerar miniatura ou abrir o modo de pré-visualização o modo é
encerrado automaticamente; além disso, há regra `@media print` que devolve a
área ao papel.

**Ímã com guias** — ao arrastar, a camada encosta nas bordas da área, no centro
e nas bordas/centros das outras camadas, com uma linha ciano mostrando o
encaixe. `Alt` solta o ímã. A camada é limitada a nunca sair inteira da área
(antes ela "desaparecia" e só o Ctrl+Z trazia de volta).

**Guias fixas (📐)** — ciclo desligado → centro → grade de terços → margem 5%.
Não saem na impressão.

**Lista de camadas nova** — miniatura real, nome editável (duplo clique), olho
(mostrar/ocultar — oculto não imprime), cadeado (travar posição), ↑↓ (ordem na
pilha) e ✕. Linhas ocultas ficam esmaecidas.

**Menu de contexto** (botão direito na camada): duplicar, substituir, recortar,
espelhar, girar, **voltar ao original**, travar, ocultar, frente/trás,
centralizar, excluir.

**“↺ Voltar ao original”** — tira giro, espelho, opacidade e devolve a
proporção travada de uma vez, para desfazer uma experiência sem procurar cada
botão.

**Várias fotos de uma vez** — escolher (ou arrastar) **frente e costas juntas**
agora encaixa as duas lado a lado, com a mesma largura de célula, a mesma
altura e o mesmo centro vertical, respeitando a proporção de cada foto. Antes,
cada arquivo entrava no meio da área e a segunda foto caía exatamente em cima
da primeira. A conta é uma função pura (`mkeGradeLote`), testada à parte:
2 fotos → 2 colunas; 3–4 → 2 colunas em 2 linhas; 5+ → 3 colunas, sem
sobreposição e sem sair da área.

**Aviso de resolução** — a lista de camadas marca com **⚠** a foto que não tem
pixels suficientes para o tamanho com que vai ser impressa (conta de 300 dpi a
partir dos 210 mm da folha). A aba **Precisão** mostra `largura × altura em px`
e diz se está “boa para 300 dpi”. Serve para o erro clássico: print de tela de
800 px esticado até a largura da área e impresso serrilhado. A marca **não sai
na impressão** e não é gravada no arquivo.

### 3. Comportamento que mudou (para melhor)

* **Encaixe automático da imagem nova**: procura o primeiro espaço livre
  (2 colunas × 2–3 linhas) olhando as caixas das imagens que já estão na área;
  se não houver espaço, entra deslocada em cascata. A moldura já nasce com a
  proporção da imagem (`hp = wp × (W/H) / ratio`) — antes sobrava tarja por
  causa do `object-fit: contain`.
* **Preencher × Caber**: `lFill` (⤢) agora marca a camada como `cover` (cobre a
  área, cortando o que sobra) e o novo `lCaber` (⤡) como `contain` (aparece
  inteira). O `fit` é salvo por camada.
* **Redimensionar**: `Shift` inverte a trava de proporção durante o arraste.
  Alças de canto passaram de 10 px para 12 px (mais fáceis de acertar numa área
  pequena).
* **Girar**: Shift prende em passos de 15°; a rotação é arredondada a 0,1°.
* **Atalhos**: `Ctrl+D` duplica · setas movem 1 px (`Shift` = 10 px) · `[`/`]`
  mudam a ordem · `Ctrl+V` de imagem cola o print direto na área.
* **Colar texto** continua igual e não é afetado (a imagem tem prioridade só
  quando existe imagem na área de transferência).
* **A exportação em PNG não fotografa mais a ferramenta.** As regras
  `@media print` não valem para o `html2canvas`, então a régua, o painel,
  o botão “+ Imagem” e o painel de camadas saíam dentro do PNG da folha.
  `prepPrint()` agora marca `body.mke-exportando` (que esconde tudo isso) e
  `restAllPx()` desmarca ao terminar — o mesmo caminho que a impressão usa.

### 2.1 Estúdio em todas as páginas

* **A régua, o painel, as guias e o ímã acompanham a página em foco**
  (`mkeMoverUI`). Antes eles existiam só na folha 1: para mexer numa arte da
  página 2 era preciso rolar de volta até a página 1, e a ferramenta de lá
  (por causa do `mkeCtx`) acabava agindo na página 2 — funcionava, mas por
  acidente. Agora clicar numa arte leva a ferramenta para a página dela.
* **⤢ e 🎛 em todas as barras de página**; o modo ampliado passou a valer
  também para `.canvas-inner` das páginas extras (antes só a folha 1 sabia
  entrar em tela cheia).
* **Botão direito (menu de contexto) em qualquer área do mockup** — antes o
  listener estava preso ao `#canvasInner` da folha 1.
* **A barra da imagem das páginas extras ficou igual à da folha 1** (⤢, ⤡
  caber, ⇄ trocar, ⋯ mais ferramentas); novo `lCaberExtra`.
* **Botão 🗂** fora da folha 1 avisa onde ficam as camadas em vez de abrir uma
  lista vazia.

### 2.2 Precisão em milímetros e alinhamento entre camadas

* **Campos em mm** na aba Precisão: digite “100 mm” de largura (ou de altura)
  e a arte assume exatamente aquele tamanho no papel. “Largura da folha” ocupa
  a área toda. Cada campo aplica o seu eixo — antes, se os dois valessem
  sempre juntos, a altura antiga voltaria por cima do valor novo.
* **Alinhar com várias camadas selecionadas** (Shift+clique) agora encosta
  uma na outra (esquerda/direita/topo/base/centro do grupo), não na área.
  Com uma camada só continua alinhando na área. O painel mostra
  “N camadas selecionadas · as ações valem para todas”.

### 2.3 Importar e reaproveitar sem refazer

* **Soltar uma foto em cima de outra troca só aquela arte** (mantendo lugar,
  tamanho e rotação). O caminho de arquivo do “⇄ Substituir” virou
  `mkeTrocarArte`, reaproveitado pelo arraste.
* **Colar uma coluna do Excel** dentro da grade, das medidas ou da produção
  distribui os valores pelas células seguintes (aceita Tab, quebra de linha,
  ponto e vírgula). `Ctrl+Shift+C` copia a tabela inteira de volta para a
  planilha — útil para conferir com o fornecedor.
* **⧉ Duplicar página** na barra lateral: copia campos, grade, medidas,
  produção, cores e artes da página com ids novos (sem isso o Ctrl+Z de uma
  página mexeria na cópia da outra).

### 2.4 Lista de camadas em todas as páginas

A lista 🗂 deixou de ser só da folha 1: ela mostra as camadas da **página em
foco** (cabeçalho diz “Camadas P2”), e olho, cadeado, nome, ↑↓ e ✕ agem naquela
página — `mkeListaFoco`, `mkeCamadaPor`, `mkeExcluirCamada`. O `[`/`]` também
respeita a página em foco. A miniatura mostra no `title` o nome do arquivo e o
tamanho em px.

### 2.5 Várias camadas em qualquer página

* **Shift+clique funciona nas páginas extras** (antes só na folha 1) e o
  painel conta “3 camadas selecionadas · as ações valem para todas”.
* **🗑 Delete apaga o grupo inteiro** e o ✕ do painel também.
* **🖼 Selecionar todas as imagens** marca as fotos da página em foco para
  alinhar, girar ou distribuir de uma vez.
* **Distribuir** deixou de ser exclusivo da folha 1 e usa a altura real de
  textos e setas (antes o espaço saía errado e as caixas se amontoavam).

### 2.6 Endireitar e posicionar em mm

* **−15° / −1° / +1°** no painel e **Alt+←/→** (Shift = 15°) para endireitar
  foto torta sem mexer no tamanho.
* **Posição no papel (mm)**: X e Y em milímetros, presos à borda da folha —
  a mesma linguagem da ficha técnica.
* A guia de **margem** agora é 5 mm de papel de verdade (2,4 % na largura e
  1,7 % na altura em A4), não 5 % “no olho”, e o rótulo diz “5 mm”.

### 2.7 Arte na página certa, sem refazer

* **➜ Levar / ⧉ Copiar para outra página** (aba Ajustes): escolhe a página de
  destino na lista e leva a camada com lugar e tamanho. Antes, arte montada na
  página errada era refeita à mão.
* **Ctrl+S** salva a ficha na hora e confirma (“💾 Ficha salva neste
  computador”) em vez de abrir o “salvar página” do navegador.
* **Plaquinha de medida** durante o arraste agora mostra também **X e Y em mm**
  (tamanho + onde a arte começa no papel).
* O **ímã** (🧲) passou a valer nas páginas extras: antes só a folha 1 encostava
  em bordas, centro e outras camadas.
* **🔒 Travar tudo** (aba Organizar) protege as camadas da página de uma vez —
  depois que a arte está pronta, revisar a ficha não arrasta foto sem querer.
* **Colar imagem (Ctrl+V) vai para a página em foco** — antes um print colado
  com a página 3 aberta caía sempre na folha 1, e o toast dizia “na área do
  mockup”, sem avisar onde tinha ido.

### 2.8 Tablet e nome das camadas

* **Segurar o dedo (≈0,5 s) na camada abre o mesmo menu** do botão direito —
  a PWA também é usada em tablet, onde “botão direito” não existe.
* **O nome da camada vem do arquivo** (`frente_polo.jpg` → “frente polo”),
  tanto na lista quanto na barra da imagem. “Imagem 2” não dizia nada.
* **Aviso de resolução também na importação**: foto pequena para o tamanho em
  que vai sair no papel avisa por toast na hora, em vez da surpresa no PDF.

### 3.1 Preenchimento da ficha (o outro lado do pedido)

* **CPF/CNPJ, telefone e CEP se arrumam sozinhos** ao sair do campo:
  `12345678901` vira `123.456.789-01`, `6299990000` vira `(62) 9999-0000`,
  `74000000` vira `74000-000`. Vale também para os campos do **Preenchimento
  rápido**. Só mexe quando o conteúdo é realmente um número — “a definir”
  continua “a definir” e número incompleto não é cortado.
* **Enter e Tab andam de campo em campo**: dados do cliente (nome → CPF →
  telefone → endereço → cidade → CEP), tabela de **medidas**, **grade** de
  tamanhos e **produção**. Antes, Enter no meio da ficha não fazia nada e
  preencher 12 células de medida era 12 cliques de mouse.
* **Enter no último campo da produção abre a linha seguinte**, já com o cursor
  no “Modelo / Descrição”. O total é recalculado na hora.

### 4. Compatibilidade de dados

Os campos novos são **aditivos** e só são gravados quando diferentes do padrão
(`name`, `hidden`, `locked`, `op`, `flipH`, `flipV`, `fit`). Ficha antiga abre
sem conversão; o `.json` só engorda quando a pessoa usa um recurso novo. As
chaves de dado (`vooalto_v7_ficha_ativa`, IndexedDB `vooalto_ficha_rascunhos_db_v4`,
backup `vooalto_backup_v9`) não mudaram.

### 5. Testes

`tests/test_mockup_v10.js` — **258 verificações** em jsdom: interface montada,
ações (alinhar, espelhar, girar com troca de eixos, opacidade, travar,
ocultar, renomear, ordem, menu de contexto, precisão, guias, ímã, limite,
encaixe, organizar em 2 colunas, estúdio, `prepPrint` saindo do estúdio,
persistência em `serLayer` e ausência de campos padrão no arquivo), geometria
do lote de fotos (2/3/4/5 imagens, sem sobreposição, proporção respeitada),
aviso de resolução, navegação por Enter nas tabelas, linha nova na produção,
as máscaras de CPF/CNPJ/telefone/CEP, “voltar ao original”, o botão de ajuda do
estúdio, a sincronização do botão 🗂 com a lista de camadas e as ferramentas
fora do PNG exportado.
A suíte inteira (`npm test`) continua passando, incluindo o teste estático que
proíbe regra de tema escuro dentro da folha.

---

## V9.0.0 — limpeza do repositório, identidade V9 e continuidade de dados (2026-10-27)

Pedido: *"tire todas as versões anteriores a v8, e agora vamos trabalhar na v9"*.

### 1. Uma versão só no repositório

| Antes | Agora |
|---|---|
| `VERSAO_5_0/`, `VERSAO_6_0/`, `VERSAO_7_0/`, `VERSAO_8_0/` | `VERSAO_10_0/` |

As pastas V5, V6 e V7 saíram inteiras (~24 MB, incluindo os ZIPs antigos). A V8
foi promovida a **V9** — o conteúdo dela é a base deste trabalho, nada de
reescrita. O histórico do que foi feito até aqui continua neste arquivo (seção
"Histórico herdado", abaixo) e a arquitetura atualizada está no `PLANO_V10.md`.

### 2. Identidade do produto

* Título, marca, tour, ajuda, manual, `manifest.webmanifest`, `limpar_cache`,
  `zerar_dados`, mensagens do servidor e README dizem **Vooalto V10**.
* `instalar_e_abrir_V8.bat` → `instalar_e_abrir_V10.bat`;
  `build_v8_pwa.py` → `build_v10_pwa.py`;
  `VOOALTO_V8_PWA.zip` → `VOOALTO_V10_PWA.zip` (gerado pelo build).
* Health check e service worker: `app: 'vooalto-v10'`, cache
  `vooalto-v10-<hash>` (antes `vooalto-v8-`).
* `server.js` respondia `version: '7.6.1'` e `server.py` respondia `8.0.0` —
  agora os dois respondem **`9.0.0`**, igual ao `package.json`.
* Tema: `assets/tema-v8.css` → `assets/tema-v10.css`, variáveis `--v8-*` →
  `--v10-*` (só CSS interno; nenhum dado salvo usava esses nomes).

### 3. Continuidade de dados (o ponto crítico desta versão)

A V9 **mantém o endereço `http://localhost:4800/`** e **não renomeia nenhuma
chave de dado**. Consequência prática: quem estava na V8 atualiza a pasta e
continua exatamente de onde parou — fichas salvas, rascunho em edição, rascunho
anterior, orçamentos, clientes, contador de número e o atalho/PWA instalado.

* Formato de arquivo: a V9 **grava** `vooalto_backup_v9` / `vooalto_orcamento_v9`
  e **lê** os dois mais os antigos `_v8` e `_v7`. Backup da V8 importa sem
  conversão manual.
* Service worker: como a origem é a mesma, o `activate` da V9 recolhe também o
  cache deixado pela V8 (`LEGACY_CACHE_PREFIXES = ['vooalto-v8-']`), sem tocar
  em nenhum outro aplicativo.
* Servidor: se a porta 4800 estiver com **outra versão** do Vooalto (a V8
  antiga, por exemplo), a mensagem agora diz isso e manda fechar a janela
  antiga — antes caía no genérico "porta ocupada por outro processo".

### 4. O que continua com nome `v8` (e por quê)

Identificadores internos e chaves de armazenamento seguem como estavam:
`v8TemaValido`, `v8SalvarFicha`, `v8FichaAtualId`, `v8MedSync`, `#v8FichasList`,
`#tourV8`, `vooalto_v8_rascunho_meta`, `vooalto_v8_rascunho_anterior`,
`vooalto_ultimo_backup_v8`, `vooalto_v7_ficha_ativa`, banco
`vooalto_ficha_rascunhos_db_v4`. Motivo: são ~450 referências cruzadas e, no caso
das chaves, é literalmente onde o dado do usuário está guardado. A lista completa
está na seção 11 do `PLANO_V10.md`.

### 5. Testes

* Suíte renomeada (`tests/test_*_v10.js`, `test_build_v10.py`, `test_server_v10.py`)
  e ajustada para a identidade nova (health `9.0.0`, cache `vooalto-v10-`,
  `tema-v10.css`, prefixo legado no `activate`).
* `npm test` e `npm run test:python` passando; `npm run build` gera o `sw.js` e
  o `VOOALTO_V10_PWA.zip`.

---

## Histórico herdado

O que está abaixo é o registro da V8 — as correções descritas continuam valendo
na V9, o código é o mesmo.

## V8.3.0 — visibilidade dos tamanhos na Ficha Técnica e sistema completo de backup com rascunhos (2026-10-22)

### 1. Causa raiz e correção definitiva dos tamanhos "apagados em branco" na Ficha Técnica

Ao ativar `html[data-theme="escuro"] { color-scheme: dark }` em `assets/tema-v8.css`, os demais `<input>` da folha (`.field`, `.fin-inp`, `.sep-inp`) possuíam `color: var(--tx)` explícito, **mas `.med-inp` (as 24 caixas de medidas `PP` a `EXG` de Feminino e Masculino), `.cor-inp` e `.sep-fs-inp` não declaravam `color:`**. No Chrome/Edge, `<input>` usa a cor de sistema `FieldText`/`CanvasText`, que no esquema `dark` vira **`#FFFFFF` (branco puro) sobre o fundo branco `#FFFFFF`/`#FAFCFF` da folha A4** — deixando todos os números de tamanhos invisíveis na tela e na exportação.

* **Blindagem CSS de tinta e papel (`criador_ficha_tecnica/index.html` e `criador_orcamento/index.html`)**:
  * `.folha`, `.folha-branca` e `.page` agora fixam `color` escuro e `color-scheme: light`, além de `color-scheme: light !important` em `@media print`.
  * `.med-inp`, `.cor-inp`, `.sep-fs-inp` e `.gi` declaram explicitamente `color: var(--tx)`, `-webkit-text-fill-color: var(--tx)`, `caret-color: var(--tx)` e `color-scheme: light` (com `.gi.v` preservando branco sobre azul marinho `var(--az)`).
  * Controles flutuantes e modais ajustados para contraste nítido nos dois temas (`.rb-size`, `.arr-tb`, `.text-tb .v4-tb-color`, `.orc-a4-page-actions`, `.formatting-toolbar` e títulos dos modais do Orçamento).
* **Autorrecuperação ao abrir rascunhos (`restaurarDeJSON`)**:
  * Se a ficha anterior removeu `#folha1` (`_folha1Removida: true`), abrir outra ficha recria automaticamente a Página 1 completa.
  * Se um rascunho antigo gravou `_medFem` ou `_medMasc` inteiramente vazios por acidente, os 24 tamanhos padrão de fábrica são restaurados automaticamente.

### 2. Sistema completo de Backup (Importar e Exportar com todos os rascunhos)

* **Central de Backup Completo (`💾 Backup` no topo de `index.html` → `#backupModal`)**:
  * Mostra em tempo real a contagem de fichas salvas em **Minhas fichas**, rascunhos em andamento na Ficha Técnica, rascunhos e proposta ativa no Orçamento e clientes salvos.
  * **Exportar backup completo (`.json`)**: consolida em um único arquivo todas as fichas do IndexedDB (incluindo fotos/artes base64 e resgatando eventuais registros órfãos), o rascunho atual e o rascunho anterior da Ficha Técnica, todos os rascunhos e a proposta ativa do Orçamento, clientes, contadores e preferências.
  * **Importar backup (`.json`)**: inspeciona o arquivo antes de aplicar e permite escolher entre **Mesclar** (padrão seguro: mantém tudo o que já existe no navegador e salva automaticamente rascunhos abertos não salvos como `"Rascunho recuperado — ..."`) ou **Substituir tudo** (restauração 1:1). Compatível com `vooalto_backup_v9`, backups legados do catálogo V7 (`vooalto_catalog_v7`) e arquivos `.json` individuais de Ficha ou Orçamento.
* **Atalhos integrados em todos os módulos**:
  * **Ficha Técnica**: botões **Exportar tudo (com rascunhos)**, **Importar backup (.json)** e **Exportar só esta ficha** em **Minhas fichas**, além do botão **💾 Backup** no cartão **Rascunho**.
  * **Orçamento**: botão **💾 Exportar tudo (com rascunhos)** na barra lateral e botões **📤 Exportar todos (.json)** / **📥 Importar (.json)** dentro de **📁 Rascunhos de Orçamentos**.
  * **Zerar dados (`zerar_dados.html`)**: botão **📤 Baixar backup completo (.json)** antes da confirmação de limpeza.

---

## V8.2.0 — medidas das camisetas: auditoria V5→V8 e sincronização (2026-10-20)

Pedido: *"as medidas das camisetas sumiram da ficha técnica. pesquise como estava
nos últimos branchs e atualize a versão v8."*

### A pesquisa (o que foi conferido)

A tabela de medidas (**Feminino (baby look)** e **Masculino**, colunas
`Tam. / Larg. / Comp.`, 6 tamanhos por bloco, 12 valores cada) foi procurada
arquivo por arquivo, branch por branch:

| Onde | Situação |
|---|---|
| `VERSAO_5_0/…/criador_ficha_tecnica/index.html` | presente (24 campos) |
| `VERSAO_6_0/…/criador_ficha_tecnica/index.html` | presente (24 campos) |
| `VERSAO_7_0/…/criador_ficha_tecnica/index.html` | presente (24 campos) |
| branches `arena/…` dos PRs **#1 a #11** (V6.1 → V7.6.1) | presente em todos |
| `VERSAO_8_0/…/criador_ficha_tecnica/index.html` (PR #12, V8.0.0–V8.1.1) | **presente (24 campos)** |

Também foi comparado o *HTML da folha 1* da V7 com o da V8: **é idêntico**
(as únicas diferenças da folha são títulos de botões e o rodapé "V6"). Os
valores de fábrica (42/54 … 60/76) são os mesmos desde a V5.

Verificado no navegador (Chromium headless) sobre a V8 atual:

* a tabela aparece na coluna da esquerda, abaixo de **Tipo de tecido**;
* sai no **PDF** (impressão A4) e no **PNG** exportado, com os valores digitados;
* **"Nova ficha"** devolve a receita de fábrica (V8.0.3);
* o **preenchimento rápido** (etapa 5) abre com as 24 caixas preenchidas e
  aplica o que for digitado;
* salvar → "Nova ficha" → reabrir e recarregar a página **mantém** os valores
  (`_medFem` / `_medMasc` no `.json` e no IndexedDB).

Ou seja: a tabela não foi removida em nenhum momento. O que existia era um
**defeito de sincronização** que fazia a medida digitada "desaparecer" da ficha
impressa — é o que esta versão corrige.

### O bug corrigido — medida digitada valia só para a página 1

`copiarP1paraExtra()` e `v4AplicarMedidas()` já espelhavam as medidas nas
páginas 2, 3…, mas **digitar direto na folha 1 não disparava nada**: as caixas
`.med-inp` não tinham `oninput` e não havia listener delegado. Resultado: com
duas páginas abertas, a página 1 mostrava 43/55 e a página 2 continuava com
42/54 — **duas tabelas de medidas diferentes na mesma ficha**, e a página 2
parecia ter "perdido" a medida. O mesmo acontecia com uma ficha de 3 páginas
impressa em PDF.

**Correção:** `v8MedSync()` (novo, logo depois de `sincTodasPaginas`) copia as
24 caixas da folha 1 para as páginas extras, chamado por um listener delegado
de `input` no documento. Só a folha 1 é origem; a página extra continua cópia.
Vale também para as cópias criadas depois (ficha restaurada, `adicionarPagina`).

### Verificação

* `npm test` → **tudo verde** (as 3 verificações novas estão em
  `tests/test_ficha_v10.js`: página extra criada, medida do feminino espelhada,
  medida do masculino espelhada).
* Conferência no navegador de verdade (Chromium headless): PDF e PNG da folha 1
  com os valores digitados, e a página 2 acompanhando a folha 1 depois da
  correção.

## V8.1.1 — Tab de caixa em caixa no Orçamento (2026-10-19)

Na lista de itens, o <kbd>Tab</kbd> do navegador parava nos botões **⧉** e **✕**
de cada cartão. Para ir do "Valor Unitário" de um item até o "Modelo" do
seguinte eram **duas paradas** nos ícones **⧉** e **✕**. E na folha A4 o Tab
saía da célula em edição: o `onblur` da célula reconstrói a tabela, então o
foco morria junto com a célula antiga. Agora o Tab anda de **caixa em caixa**
na lista **e de célula em célula na folha**, e o <kbd>Shift</kbd>+<kbd>Tab</kbd>
faz o caminho de volta.

### O que mudou

- Novo `<script id="v8-orc-tab-js">` no `criador_orcamento/index.html`. Ele
  monta a lista das **caixas visíveis** do painel e da folha (input, textarea,
  select e `contenteditable`) e, no <kbd>Tab</kbd>, foca a próxima; no
  <kbd>Shift</kbd>+<kbd>Tab</kbd>, a anterior.
- **Só dentro do editor do Orçamento** (painel lateral + folha A4). Fora dele
  (botões, abas, resto do sistema) o Tab continua exatamente o do navegador.
- **Célula da folha** ganhou `data-v8-cell="página-linha-coluna"` e o Tab tira
  o foco **antes** de focar o destino: assim a célula nova não nasce e morre na
  mesma reconstrução. A tabela continua sendo reconstruída como antes — só o
  foco sobrevive a ela.
- **Modais de fora:** ⚙️ Configurações, Rascunhos, Assinatura e Ajuda seguem
  com Tab nativo, então botões e seletores continuam alcançáveis.
- **Datas/horas de fora:** o navegador usa Tab para andar entre dia/mês/ano.
- **Sem prender o foco:** na última caixa o Tab não é bloqueado (vai para
  "➕ Adicionar Item"); na primeira, o Shift+Tab também não — ninguém fica
  preso no painel.
- **Caixas escondidas não entram**, e o Tab que sai de um botão não é
  interceptado.
- **Quantidade** e **Valor Unitário** selecionam o conteúdo ao receber o foco:
  digitar `5` substitui o `1`/`0` em vez de virar `15`.
- Ajuda do módulo (seção **Atalhos**) e `manual.html` §5 documentam o novo Tab.

### Testes

Verificações novas em `test_orc_v10.js` (a suíte foi de **36 para 57**):
sequência Tab dentro do cartão (Modelo → Tecido → Descrição → Qtd → Valor →
Modelo do item seguinte), volta com Shift+Tab, pontas sem `preventDefault`,
botão do painel sem interceptação, Ctrl+Tab intacto, modal sem interceptação,
Tab de célula em célula na folha **sobrevivendo à reconstrução da tabela**
(inclusive na virada de página) e ajuda documentando as teclas.

**Total: 303 verificações JS + 3 grupos de infraestrutura + 7 testes Python,
todos verdes.**

## V8.1.0 — atalhos, tema único e rascunho visível (2026-10-19)

Três pedidos que estavam em aberto desde a V8.0.0: **atalhos de teclado nos dois
módulos**, **temas parecidos de verdade** e um **rascunho de ficha visível**.
No caminho, o tema escuro da Ficha foi auditado regra por regra.

### Tema: uma paleta só para os três lugares

Entrou **`assets/tema-v8.css`**, carregado pelo shell, pela Ficha e pelo
Orçamento: uma base única de tokens (`--v8-*`) com **claro** e **escuro**. Cada
módulo passou a apontar os seus nomes antigos (`--sb-*`, a paleta do Orçamento)
para esses tokens, em vez de ter cores próprias.

| Antes | Agora |
|---|---|
| Barra lateral da Ficha **sempre escura** (`#101319`) | `--v8-surface`: clara no claro, escura no escuro |
| Orçamento com paleta fixa `#0F172A / #1E293B / #38BDF8` que **nunca trocava** | segue o tema, com os mesmos tokens da Ficha |
| Ficha **piscava clara** antes de escurecer (só o shell tinha boot anti-flash) | Ficha e Orçamento também aplicam o tema **antes do primeiro paint** |

**Papel não é tema.** `--v8-paper` é `#fff` nos dois temas: a folha A4 da Ficha
continua branca e a do Orçamento continua creme (`#F3F0E7`), senão a ficha
impressa sairia cinza. Nenhuma regra de tema toca em `.folha`, `.folha-branca`
ou `.page`.

### Bugs do tema escuro corrigidos

A auditoria (todas as regras de `<style>` cruzam fundo claro fixo × ausência de
override) achou 52 seletores, dos quais estes eram bugs reais:

- **barra de texto flutuante ficava branca no escuro** — `background:#fff!important`
  ganhava das regras de tema (o `!important` do CSS vence especificidade);
- ajuda da Ficha, caixa de sugestões de cliente, modal de revincular imagens,
  modal do preenchimento rápido, painel de camadas, barra de ferramentas da
  página, faixa de miniaturas, barra de formatação — todos com fundo branco fixo;
- **linha selecionada no painel de camadas** (`#DBEAFE`) e item "pendente" do
  revincular (`#FFFBEB`) — texto claro em fundo pastel, ilegível;
- toast, selo "Salvo", chips de erro e o rodapé da ajuda;
- sombra da barra lateral (`rgba(0,0,0,.35)`) pesada no tema claro.

### Atalhos de teclado

**Ficha Técnica**

| Atalho | O que faz |
|---|---|
| `Ctrl+Z` / `Ctrl+Y` ou `Ctrl+Shift+Z` | desfaz / refaz |
| `Ctrl+C` / `Ctrl+X` | copia / recorta a camada selecionada (imagem, texto, seta, forma) |
| `Ctrl+V` | cola na página ativa, 3% deslocado e com **id novo** (pode colar várias vezes) |
| `Ctrl+V` (texto de fora) | texto do clipboard vira uma caixa de texto na folha |
| `Delete` | apaga a camada selecionada |

**Correção de comportamento:** antes, `Ctrl+Z` com o cursor dentro de um campo
desfazia a **folha** em vez de desfazer a palavra digitada — dava para apagar
trabalho sem entender por quê. Agora, com o foco num `input`, `textarea` ou
texto editável, os atalhos são os do campo.

**Orçamento** (não tinha nenhum atalho):

| Atalho | O que faz |
|---|---|
| `Ctrl+Z` / `Ctrl+Y` ou `Ctrl+Shift+Z` | desfaz / refaz (histórico de 40 passos, por estado do documento) |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` | copia / recorta / cola o **item** selecionado |
| `Delete` | apaga o item selecionado |
| `Esc` | solta a seleção |

O item é selecionado clicando no cartão (no número `#N` ou no espaço vazio entre
os campos) e ganha contorno rosa. Dentro de um campo com trecho selecionado,
`Ctrl+C`/`Ctrl+V` continuam copiando texto.

### Rascunho de ficha visível

O autosave existia desde a V7, mas era invisível: uma linha "Salvo 14:32" no
fundo de "Minhas fichas". A barra lateral da Ficha ganhou uma seção **Rascunho**:

- mostra **se** há rascunho, **quando** foi guardado e **se** tem conteúdo;
- **Restaurar** devolve o rascunho (confirma antes de substituir uma ficha com
  conteúdo);
- **Descartar** apaga o rascunho guardado sem mexer na ficha aberta;
- ao clicar em **Nova ficha**, a ficha que estava na tela é guardada como
  **rascunho anterior** — se limpou por engano, "Restaurar" traz de volta.

Chaves: `vooalto_v7_ficha_ativa` (a mesma da V7, para nada se perder),
`vooalto_v8_rascunho_anterior` e `vooalto_v8_rascunho_meta`.

### Testes

**282 verificações em 9 suítes JS + 2 suítes de infraestrutura + 7 testes
Python, todos verdes.** Suítes rodadas uma a uma:

| Suíte | Antes | Agora |
|---|---|---|
| shell | 34 | 34 |
| ficha | 37 | **54** |
| minhas fichas | 28 | 28 |
| orçamento | 22 | **36** |
| orçamento (features) | 34 | 34 |
| canva | 18 | 18 |
| UX | 33 | 33 |
| temas | 22 | **30** |
| perf | 15 | 15 |
| pwa_infra / server | 26 asserts | 26 asserts |

As duas verificações de `test_temas_v10.js` que **exigiam** o Orçamento fora do
tema (`!data-theme`, "sem regras de tema") foram reescritas: elas codificavam a
decisão antiga e agora o requisito é o contrário.

O histórico do Orçamento pegou um bug de verdade durante os testes: o snapshot
guardava **referência** ao array `tableItems`, então a edição seguinte alterava
o retrato no histórico e o desfazer não tinha o que devolver. Corrigido com
cópia profunda no restore.

## V8.0.0 — simplificação: dois módulos, dois temas (2026-10-19)

Versão de **corte**. O sistema tinha três módulos e a Catalogação carregava junto
um leitor de PDF, um dashboard, um banco IndexedDB próprio e a maior parte do
peso do pacote. Ela saiu. Ficaram as duas ferramentas que produzem documento:
**Ficha Técnica** e **Orçamento**.

### O que saiu

| Removido | Por quê |
|---|---|
| **Catalogação** (`principal_dashboard/`, 100 KB) | Era uma etapa intermediária entre criar a ficha e usá-la. Sem ela, o fluxo é direto. |
| **Leitor de PDF interno** (`assets/pdf.min.js` + `pdf.worker.min.js`, **1,4 MB**) | Só existia para abrir o PDF anexado à ficha na Catalogação. Nenhum outro módulo usava. |
| **Banco `vooalto_pdf_store_v2`** (leitura) | Guardava os PDFs do catálogo. A V8 não o abre — os arquivos continuam no navegador de quem usava a V7, e `zerar_dados.html` ainda sabe apagá-los. |
| **Popup da Ficha Técnica** | A ficha abria numa janela sobre o sistema, com cabeça própria, botão ✕, `Esc` concorrendo com os `Esc` do editor e um `z-index` de 9000. Agora é uma aba em tela cheia, igual ao Orçamento. |
| **Lista "Recentes"** | Guardava só o **nome** da ficha no `localStorage`. Clicar num item **não fazia nada** — não havia como reabrir. Era uma lista decorativa (bug). |
| **`finalizarESalvar()`** | Função de 25 linhas que nada chamava (código morto). |
| **Selos de prioridade, contagem de fichas e relay de mensagens** do shell | Só faziam sentido com o catálogo. |

**Pacote:** 968 KB → **562 KB** (-42%). Precache offline: 27 → **23 itens**.

### O que entrou

**Ficha Técnica em tela cheia.** Aba normal no topo, sem janela sobreposta. O
`iframe` do Orçamento passou a ser **carregado sob demanda** (a primeira
abertura do sistema só baixa a Ficha) — antes os três módulos baixavam juntos.

**"Minhas fichas" — uma lista em vez de duas.** `Rascunhos` e `Recentes` viraram
uma lista só, dentro da Ficha Técnica, com **Abrir · ✎ renomear · ✕ excluir**.
Salvar de novo **atualiza a mesma ficha** em vez de criar outra.

Usa o **mesmo banco das versões anteriores** (`vooalto_ficha_rascunhos_db_v4`,
store `drafts`) com o mesmo índice no `localStorage`. Nada é migrado nem
copiado: os rascunhos da V4–V7 **já aparecem** na lista como fichas normais.
Rascunhos mais antigos ainda, que ficavam todos juntos dentro do
`localStorage`, são movidos para o banco na primeira abertura.

**No lugar de "Enviar para Catalogação":**
- **💾 Salvar ficha** — grava em Minhas fichas (é também o botão flutuante que
  aparece com o menu recolhido; antes ele "enviava").
- **⬇ Baixar (escolher páginas)** — continua igual.
- **✨ Nova ficha** — salva a atual (se tiver conteúdo), limpa a tela e avança o
  número.

**Dois temas, e só dois.** Claro e Escuro — já era assim desde a V7.3; na V8 o
código de conversão das 24 paletas antigas foi mantido apenas como reserva para
quem vier de uma versão anterior. O tema passou a ser gravado em
`vooalto_tema` (a chave antiga `vooalto_theme_v5` continua sendo lida).

**Porta 4800** (a V7 usa 4700), então as duas versões podem coexistir no mesmo
computador sem brigar pelo mesmo `localStorage`.

### Correções de bug

1. **"Recentes" não abria nada.** A lista mostrava fichas que não podiam ser
   reabertas. Removida e substituída por Minhas fichas, que guarda os dados.
2. **"Nova ficha" podia apagar trabalho.** Pedia *"as alterações não salvas
   serão perdidas"* e limpava a tela. Agora ela **salva antes** de limpar — e
   Cancelar não faz nada.
3. **Salvar duas vezes criava duas fichas.** Cada "Salvar rascunho" gerava um
   registro novo. Agora a tela sabe a qual registro pertence e atualiza.
4. **Falha ao gravar passava por sucesso.** Se o `localStorage` estivesse cheio,
   a gravação do índice falhava em silêncio: a ficha existia no banco mas
   **sumia da lista**. Agora o aviso diz exatamente isso e manda exportar backup.
5. **`build_*_pwa.py` não rodava num checkout limpo.** O script exigia que o
   `sw.js` já existisse para conferi-lo como faltante — mas é ele que gera o
   `sw.js`. O primeiro build numa pasta nova falhava.
6. **`data-theme` no `<body>` nunca era removido.** O shell aplicava o atributo
   no `<html>` **e** no `<body>`, mas só o CSS do `<html>` existia na V8; voltar
   para o Claro deixava um atributo órfão. Removido.
7. **Spinner podia ficar para sempre.** O carregamento dependia do evento
   `load` do primeiro `iframe`; se ele não disparasse, a tela ficava girando.
   Há um limite de 4 s.
8. **Importar orçamento da V7 dava erro.** A validação exigia
   `version === 'vooalto_orcamento_v7'`. Agora aceita **V7 e V8**; os arquivos
   novos saem como V8.
9. **Texto desatualizado.** O chip de prontidão dizia *"✓ pronta p/ envio"* —
   não existe mais envio. Passou a *"✓ completa"*. Manual, README, ajuda dos
   módulos, `manifest`, `zerar_dados` e `limpar_cache` revisados: nenhum fala em
   Catalogação, PDF interno ou três módulos.

### Verificação

* **229 verificações** em 11 arquivos de teste (`npm test`) + **7 testes**
  Python (`npm run test:python`).
* Teste novo `tests/test_minhas_fichas_v10.js` (24 verificações) roda contra um
  IndexedDB de mentira e prova: rascunho antigo aparece e **os dados continuam
  no mesmo lugar**; salvar de novo **não duplica**; abrir/renomear/excluir
  funcionam; índice cheio **avisa** em vez de fingir; banco cheio **devolve
  false** (o "Nova ficha" depende disso para não limpar a tela).
* `tests/test_shell_v10.js` (34 verificações): 2 abas, ficha em tela cheia, sem
  popup, sem Catalogação, orçamento carregado sob demanda, tema nos dois
  sentidos **sem eco** para quem enviou, `Esc` fecha ajuda e tour.
* `tests/test_server_v10.js` e `test_server_v10.py` agora exigem **404** em
  `/principal_dashboard/` — se o módulo voltar, o teste falha.

### Decisões que precisam do seu OK

1. **Os PDFs anexados na Catalogação não são lidos pela V8.** Eles continuam no
   navegador de quem usava a V7, mas a V8 não tem onde mostrá-los. Se precisar
   deles, exporte pela V7 antes de migrar. (Posso escrever uma página que só
   despeja esses PDFs em arquivos, se valer a pena.)
2. **"Minhas fichas" é uma lista, não um catálogo** — sem prioridade, sem
   colunas, sem data de produção. Se você sentia falta de *alguma* informação
   do catálogo (ex.: "entregue / em produção"), me diga qual e eu acrescento só
   isso.
3. **O Orçamento não mudou de comportamento.** Só o endereço do manual, a chave
   de tema e a versão do `.json`.

## V8.0.1 — menu lateral da Ficha Técnica refeito (2026-10-19)

Pedido: *"acho esse menu lateral muito feio, reformule ele para ficar bacana."*

### O que fazia o menu parecer feio

O painel não era ruim por falta de elementos — era **barulhento**. Cinco
motivos, todos no mesmo bloco de CSS:

| O que era | Por que envelhecia mal |
|---|---|
| `backdrop-filter: blur(40px) saturate(1.8)` (vidro fosco) | A folha A4 vazava por trás do menu. O texto caía sobre uma imagem borrada e cada rolagem repintava o desfoque inteiro. |
| Halo rosa: `box-shadow: 0 0 80px…, 0 0 40px rgba(212,24,122,.45)` | O painel inteiro brilhava. Um brilho permanente deixa de chamar atenção no segundo em que aparece. |
| ~4 gradientes concorrentes (azul, rosa, verde, azul→roxo) + brilho animado no "Salvar" | Se tudo brilha, nada se destaca. O botão mais chamativo era o menos usado. |
| Emoji como ícone (🗋 ⚡ 🖼 ✍ ➜ ▭ ● ☰ 🎨 📁 💾 📤 📂) | Cada sistema desenha o emoji com tamanho, cor e peso próprios. No Windows viravam adesivos coloridos ao lado de texto de 10 px. |
| Rodapé com 5 botões em 5 estilos, e **"Nova ficha" e "Salvar ficha" duplicados** (uma cópia na seção, outra no rodapé) | O rodapé ocupava 40% da altura do menu e repetia ações. |

### Como ficou

* **Superfície plana** em três níveis — `#101319` (fundo) → `#171B24` (cartão) →
  `+5% branco` (hover). A profundidade vem do contraste, não do brilho. De
  quebra, sai o `backdrop-filter`, que era o item mais caro de pintar.
* **Um acento só**: o rosa Vooalto (`#D4187A`), reservado para a ação principal
  e para o item ativo. Todo o resto é neutro.
* **Ícones em SVG** (24 símbolos, sprite no topo do `<body>`): traço de 1,7 px,
  `stroke: currentColor` — acompanham hover e estado ativo sozinhos.
* **Ferramentas da página em grade 2×**, com rótulo curto (*Imagem, Texto,
  Seta, Retângulo, Círculo, Camadas, Cor*). O texto completo continua no
  `title` (tooltip). Sete linhas viraram quatro.
* **Rodapé enxuto**: `↶ ↷ · ?` numa linha, **Salvar ficha** (só aqui agora),
  **Baixar**, e **PDF / PNG** lado a lado. Saiu a segunda cópia de "Nova ficha".
* **"Minhas fichas"**: a linha inteira abre a ficha; ✎ e ✕ só aparecem no
  hover. Antes eram três botões de texto por linha, que encolhiam o nome.
* **Menu recolhido** virou uma coluna de ícones de verdade (42 px) — rótulos,
  títulos, rodapé e a lista somem; as ferramentas empilham em 1 coluna.
* **Contraste**: os cinzas do V7 (`#616C7E` a 9 px) davam ~3,5:1, abaixo de
  AA. Agora título `#9AA5B8` (~7,5:1), descrição `#78849A` (~4,8:1).
* **Foco de teclado** visível — não existia nenhum.
* O selo de prontidão (`falta: cliente · telefone · modelo`) **encolhe com
  reticências** em vez de estourar o botão, e o texto completo vai no `title`.

### Correções de bug no caminho

1. **`toggleSidebar()` apagava o ícone da alça.** Fazia
   `tog.textContent = col ? '❯' : '❮'` e `tog.style.left = …` — o primeiro
   destrói qualquer `<svg>` dentro do botão, o segundo vence o CSS. Agora só a
   classe `.collapsed` muda no `<nav>` e o CSS reage.
2. **Regra `.v7-save-chip` duplicada.** Havia uma segunda definição no bloco
   "V7.5 Onda 3", mais abaixo no arquivo; por vir depois, vencia a nova. Removida.
3. **`.sb-pdf` / `.sb-png` sem estilo.** Continuam existindo como gancho (o
   `test_canva_v8` procura `.sb-footer .sb-pdf`), agora documentados no CSS.

### Verificação

`npm test` → **230 verificações, 0 falhas** (11 arquivos) · `test:python` → 7 OK.
O `sw.js` foi regerado (`vooalto-v10-5dbaa07c7e8a`) e o pacote também.

## V8.0.2 — "Nova ficha" limpava só a página 1 · preenchimento rápido incompleto (2026-10-19)

### 1. "Nova ficha" com várias páginas só limpava a primeira

**Sintoma:** com 3 páginas abertas, clicar em **Nova ficha** deixava as páginas
2 e 3 intactas — com o cliente, os modelos e a grade da ficha anterior.

**Causa:** `limparParaNovaFicha()` tentava fechar as páginas extras chamando
`fecharPaginaExtra()`:

```js
if (typeof fecharPaginaExtra === 'function') {   // sempre falso
  const extras = [...document.querySelectorAll('[id^="folha"]')]...
  extras.forEach(el => fecharPaginaExtra(el.id));
}
```

`fecharPaginaExtra` **nunca foi definida** — nem na V8, nem na V7, nem antes.
A guarda `typeof … === 'function'` era sempre falsa e o bloco inteiro nunca
rodou. O comentário "Limpa páginas extras que possam ter ficado abertas de
ficha anterior" descrevia uma intenção que o código não cumpria.

**Correção:** `v8LimparPaginasExtras()` faz a limpeza de verdade e pelo estado
da aplicação, não só pelo DOM:

* remove `folha_*`, `label_*` e `canvasInput_*` das páginas 2, 3, 4…;
* zera `paginas`, `totalPaginas` e `v7PaginaAtiva`;
* refaz a numeração com `v7Renumerar()` (que recalcula o total a partir da
  ordem real do DOM) e redesenha o menu lateral e a faixa de miniaturas.

**Efeito colateral tratado:** agora que as páginas extras **são apagadas de
verdade**, uma ficha cujo trabalho estava só na página 2 seria considerada
"vazia" por `v8FichaTemConteudo()` e descartada sem oferecer para salvar. A
função passou a considerar **página extra = conteúdo**, então o fluxo salva
antes de limpar, como já fazia com cliente/modelo/imagem.

### 2. Preenchimento rápido com metade das caixas

O painel tinha **9 campos**; a ficha tem **16** mais grade, cores e medidas.
Faltavam justamente os que dão trabalho para digitar:

| Entrou no painel | Onde vai |
|---|---|
| CPF / CNPJ | `dc_doc` |
| Endereço | `dc_end` |
| Cidade | `dc_cidade` |
| CEP | `dc_cep` |
| Data de emissão | `fichaData` |
| Nº da ficha | `fichaNum` (+ espelha nas páginas extras) |
| **Cores do tecido** (cor + nome, quantas quiser) | `coresList` |
| **Medidas** — largura × comprimento de PP a 3G, feminino e masculino (24 campos) | `.med-bloco` da folha 1 |

Cada bloco novo abre **preenchido com o que já está na ficha**, então o painel
serve tanto para começar do zero quanto para corrigir uma ficha pronta.
Regra mantida: **campo em branco não mexe** no que já está lá.

Cores e medidas são espelhadas nas páginas extras, do mesmo jeito que
`copiarP1paraExtra()` faz quando uma página é criada — sem isso, as páginas
2, 3… continuariam com a paleta e as medidas velhas.

Também foram atualizados o **manual** (seções "Ajustes", "Minhas fichas",
rodapé, selo de autosave e o texto do "Nova ficha") e o tooltip do botão.

### Verificação

* `npm test` → **239 verificações, 0 falhas**.
* Testes novos em `tests/test_ficha_v10.js`:
  * cria 2 páginas extras, chama `limparParaNovaFicha()` e exige
    `paginas.length === 0`, `totalPaginas === 1`, **1 folha**, **0 brancas**,
    **0 grupos no menu** e **0 inputs órfãos**;
  * `v8FichaTemConteudo()` verdadeiro só por ter página extra;
  * os 12 campos de cliente/pedido existem no painel;
  * 24 campos de medida e o painel de cores existem;
  * aplicar grava CPF/endereço/cidade/CEP, a cor (hex + nome) e as medidas.
* `tests/test_ux_v10.js`: o teste do `Enter` passou a conferir a **regra**
  ("vai para o campo seguinte") em vez de um id fixo — ele quebrava a cada
  campo novo acrescentado, que é exatamente o que aconteceu aqui.

## V8.0.3 — auditoria: 11 suítes rodadas uma a uma (2026-10-19)

Pedido: *"rode testes um atrás do outro até ter certeza de que está tudo certo."*
Cada suíte foi executada isoladamente, conferindo a saída e o código de saída —
não só o `npm test` final.

| # | Suíte | Resultado |
|---|---|---|
| 1 | `test_shell_v8` | 34 OK · 0 falhas |
| 2 | `test_ficha_v8` | **37 OK** · 0 falhas |
| 3 | `test_minhas_fichas_v8` | 28 OK · 0 falhas |
| 4 | `test_orc_v8` | 22 OK · 0 falhas |
| 5 | `test_orc_features_v8` | 34 OK · 0 falhas |
| 6 | `test_canva_v8` | 18 OK · 0 falhas |
| 7 | `test_ux_v8` | 33 OK · 0 falhas |
| 8 | `test_temas_v8` | 22 OK · 0 falhas |
| 9 | `test_pwa_infra_v8` | 26 asserções · 3 grupos OK |
| 10 | `test_server_v8` | 26 asserções · OK |
| 11 | `test_perf_v8` | 15 OK · 0 falhas |
| — | Python (`test_build_v8`, `test_server_v8`) | **7 testes OK** |

**Total: 243 verificações JS + 7 Python, tudo verde.** `npm test` sai com 0.

### Auditorias que as suítes não fazem

Verificados por script à parte, nos três HTML:

* **IDs duplicados** — nenhum.
* **`onclick`/`oninput` chamando função inexistente** — nenhum.
* **`<use href="#i-…">` sem símbolo correspondente** — nenhum.
* **`src`/`href` apontando para arquivo que não existe** — nenhum.
* **Precache do `sw.js` × disco** — 23 itens, todos existem.
* **Zip do PWA** — 27 arquivos, sem `__pycache__`/`node_modules`.

### Corrigido nesta rodada

1. **`tests/_render_tmp.js`** — script de depuração meu, commitado por engano.
   Removido do repositório.
2. **"Nova ficha" prendia o usuário quando o salvamento falhava.** `v8NovaFicha`
   fazia `if(!ok) return` — e `ok` é `false` quando o IndexedDB recusa (memória
   cheia). Resultado: o botão "Nova ficha" ficava **sem efeito para sempre** e a
   única saída era limpar os dados na mão. Agora, quando o salvamento falha,
   aparece uma segunda pergunta explícita — *"começa a nova MESMO ASSIM, o que
   está na tela será perdido"* — com a recomendação de exportar o backup antes.
3. **As medidas (largura × comprimento) sobreviviam ao "Nova ficha".** A ficha
   nova herdava a tabela de medidas da anterior — numa ficha de outro cliente
   isso é erro de produção. Agora `limparParaNovaFicha` devolve a **receita de
   fábrica**. A receita é capturada por um `<script>` logo depois de a folha 1
   existir e **antes de qualquer script do app rodar**, portanto fica imune a
   restaurações de autosave. Para trocar a tabela padrão da fábrica, basta
   editar os `value=""` dos `<input class="med-inp">` da folha 1.
4. **Textos de ajuda desatualizados** depois da reforma do menu: a ajuda da
   ficha, a ajuda do shell e o tour ainda diziam "💾 Salvar ficha", "✨ Nova
   ficha", "💾 Salvo HH:MM" e "Configurações" (agora **Ajustes**), e mandavam
   usar "✕ Remover" (agora é só o ✕ ao lado do número da página).
5. **`toggleLogoProp()`** — código morto: ninguém chamava, o botão `#logoPropBtn`
   não existe no HTML e `logoSt.prop` não era lido em lugar nenhum. Se alguém a
   chamasse, dava `TypeError`. Removida.
6. **`test_orc_v10.js`** era a única suíte que terminava sem dizer nada (só
   `process.exit`). Agora imprime o resumo como as outras — antes, "sem saída"
   e "passou" eram indistinguíveis na leitura do log.

### Cenários de borda testados à mão (jsdom)

| Cenário | Resultado |
|---|---|
| Ficha com 2 páginas extras → Nova ficha | 0 extras, 1 folha, menu limpo, sem inputs órfãos |
| Página 1 excluída + página extra → Nova ficha | folha 1 volta do template, 0 extras |
| Adicionar página logo depois de Nova ficha | numeração recomeça em 2, `totalPaginas` correto |
| Ctrl+Z depois de Nova ficha | não ressuscita a ficha anterior |
| Orçamento: `novoOrcamento()` com 3 páginas | 1 página no array **e** no DOM |
| Receita das medidas com ficha salva carregada | não é contaminada (42, não 77) |
