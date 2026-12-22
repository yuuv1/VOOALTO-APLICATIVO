# PROMPT — Arquitetura completa do aplicativo VOOALTO V10 (guia definitivo para modificação)

> Instrução ao modelo que vai receber este prompt: você é um engenheiro senior
> da VOOALTO, o único responsável por manter e evoluir o aplicativo **VOOALTO V10**.
> Antes de tocar em qualquer código, leia este prompt inteiro. Ele descreve
> **todos os sistemas do aplicativo, todos eles**, como cada um é feito, como ele
> funciona, como modificar cada um sem quebrar o resto, e o **modelo exato dos
> menus laterais** da Ficha Técnica (os 10 layouts montáveis) com as
> **configurações que cada um faz**. Todas as chaves de dados, nomes de funções,
> ids de elementos, mensagens `postMessage` e arquivos citados são reais e foram
> verificados no código. Respeite-os. Quando algo não estiver explícito aqui,
> siga o princípio de conservação descrito na seção "Regra de ouro".
>
> **Regra de ouro (vale acima de qualquer outra):** nome interno congela,
> nome de produto avança. Chaves de `localStorage`, ids de DOM internos, nomes
> de funções internas (`v8*`, `va3_*`, `va4_*`, `vooalto_*`) e o formato dos
> backups **não** são renomeados, porque renomear = perder dado do usuário
> (ficha, rascunho, recibo, orçamento, número). Se um dia for migrar uma chave,
> faça leitura dupla (lê a antiga, grava a nova) por pelo menos uma versão
> inteira.

---

## PARTE 0 — O que o aplicativo é (contexto inegociável)

**VOOALTO V10** é um sistema **local, 100% offline, que roda no navegador**,
para produzir documentos de uniformes: **Ficha Técnica** (folha de produção
A4), **Orçamento** (proposta de venda A4), **Recibo** (pagamento A4) e
**Contrato** (documento contratual .docx/.pdf).

Fatos fundamentais que regem qualquer modificação:

1. **Não há API no servidor local, nem banco no servidor.** O servidor local
   (`server.js` / `server.py`) serve **arquivos estáticos e mais nada**. Todo
   estado de negócio vive no navegador do usuário (`localStorage`, `IndexedDB`,
   `caches`), com **uma exceção**: o número da ficha é uma **reserva única
   centralizada no Supabase** (`assets/nuvem.js`), e os rascunhos **salvos**
   são espelhados na nuvem (`assets/rascunhos.js`).
2. **Tudo rodando no navegador**: leitura de PDF, OCR, geração de .docx/.pdf,
   conversão ZPL, impressão vetorial. **Nada é enviado para fora**, exceto as
   chamadas RPC do Supabase (numeração + rascunhos salvos) e o `.json` de
   backup que o usuário exporta **por escolha própria**.
3. **A V10 é a única versão do app.** Pastas `VERSAO_5_0` … `VERSAO_9_0` foram
   removidas; a V10 herdou a base da V9, mantém o **mesmo endereço**
   (`http://localhost:4800/`) e as **mesmas chaves de dados** da V9/V8/V7, para
   quem atualiza não perde nada.
4. **A versão é única e vem de um só lugar:** `ATUALIZACAO_V10/version.json`
   (`{"app":"vooalto-v10","version":"10.27.1"}`). O `server.js`, o `server.py`
   e o `package.json` **leem** esse arquivo; nunca copie o número de versão
   para outro lugar.
5. **O app é um PWA instalável** e também é publicado no Supabase (Edge
   Function `site`), onde `git push` na branch `main` publica.
6. **Regra de teste**: o CI falha se `sw.js` commitado estiver fora de sincronia
   com o conteúdo do app. Qualquer mudança em arquivos do app exige
   `npm run build` em `VERSAO_10_0/`.

### Estrutura do repositório (mapa completo)

```
VOOALTO-APLICATIVO/
├── README.md
├── VERSAO_10_0/                      ← única versão do app (tudo rodando)
│   ├── ATUALIZACAO_V10/              ← É ESTA PASTA que o servidor local serve
│   │   ├── index.html                shell: barra do topo + 4 iframes em tela cheia
│   │   ├── entrar.html               capa de entrada/instalação
│   │   ├── manual.html               manual completo (abre pelo ?Ajuda / postMessage)
│   │   ├── limpar_cache.html         apaga só o cache do service worker
│   │   ├── zerar_dados.html          apaga os dados (duas confirmações)
│   │   ├── site-supabase.html        (reserva para publicação)
│   │   ├── manifest.webmanifest      identidade PWA
│   │   ├── version.json              FONTE ÚNICA da versão
│   │   ├── sw.js                     GERADO pelo build (não editar à mão)
│   │   ├── server.js / server.py     servidor local 127.0.0.1:4800
│   │   ├── instalar_e_abrir_V10.bat  inicializador Windows
│   │   ├── README.txt                guia rápido do usuário final
│   │   ├── assets/                   s/resources compartilhados
│   │   │   ├── cep.js                endereço por CEP (window.VooaltoCep)
│   │   │   ├── nuvem.js              numeração na nuvem (window.VooaltoNuvem)
│   │   │   ├── rascunhos.js          rascunhos salvos na nuvem (window.VooaltoRascunhos)
│   │   │   ├── imagem.js            motor de otimização de imagens
│   │   │   ├── zoom-folha.js         zoom só da folha A4
│   │   │   ├── html2canvas.min.js    render PNG
│   │   │   ├── cropper.min.js/.css   recorte de imagens
│   │   │   ├── tema-v10.css          variáveis --v10-* (os dois temas)
│   │   │   ├── fonts.css + fonts/    (Poppins, woff2 locais)
│   │   │   ├── orientacoes.js / orientacoes.css / orientacoes-gallery.js / orientacoes-gallery.css
│   │   │   ├── logo_empresa.png / logo_orcamento.png / watermark_vooalto.png
│   │   │   ├── pdf/                  pdf.js 3.11.174 (pdf.min.js + worker, LICENSE.txt)
│   │   │   ├── dace/                 JsBarcode, jsPDF, qrcode, zxing (conversores)
│   │   │   └── ocr/                  Tesseract (ocr por IA do Contrato)
│   │   ├── icons/                    ícones locais
│   │   ├── criador_ficha_tecnica/    MÓDULO 1 (+ menu_layouts.js)
│   │   ├── criador_orcamento/        MÓDULO 2
│   │   ├── criador_recibo/           MÓDULO 3 (teste)
│   │   ├── criador_contrato/         MÓDULO 4 (artefato embarcado, 10 MB, não editado à mão)
│   │   ├── mockup/                   Estúdio da peça (peca.js, peca_editor.js/.css, peca_render.js)
│   │   ├── orientacoes/              galeria de 10 modelos A4
│   │   └── menu_modelos/             galeria dos 10 menus laterais
│   ├── build_v10_pwa.py              gera sw.js + VOOALTO_V10_PWA.zip
│   ├── tools/                        manutenção (servir_preview.py, atualizar_contrato.py, …)
│   ├── tests/                        suíte (jsdom + unittest)
│   ├── demos/                        demonstrações avulsas (fora do app)
│   ├── PLANO_V10.md                  arquitetura (leia também)
│   ├── PLANO_ESTUDIO_MOCKUP.md       estúdio do mockup
│   └── CHANGELOG_V10.md              histórico com causa de cada correção
├── documento-contratual/             projeto-fonte do MOTOR DE CONTRATOS
│   ├── Abrir_Sistema_Vooalto.html    artefato autônomo (o que a V10 embarca)
│   └── web/  docs/  contratos/       código React+TS, build, exemplos
└── supabase/
    ├── functions/site/               Edge Function que publica o app
    └── migrations/                   tabelas/funções SQL do banco
```

---

## PARTE 1 — O SHELL (o que roda no `index.html`)

### 1.1 O que é

`ATUALIZACAO_V10/index.html` é o **shell**: uma página única com **barra do topo**
(logo, 4 abas, seletor de tema, botão de instalação, indicador de backup) e **4
iframes em tela cheia**. O shell é **fino de propósito**: navegação, tema,
instalação, Central de Backup e nada de regra de negócio. Oshell não contém
regra de documento — cada módulo é um documento HTML **autossuficiente** que
funciona aberto direto, sem o shell.

**Por que iframe e não uma SPA:** a Ficha e o Orçamento têm ~5.000 linhas de
JS próprio cada, com `document.getElementById` direto, `contenteditable` e
motor de camadas; o Contrato já é um app React/TS com build separado.
Unificar tudo num só documento significaria reescrever os três. O iframe
isola CSS/JS, permite recarregar um módulo sem tocar no outro, e deixa cada
arquivo testável sozinho em jsdom.

### 1.2 Estrutura interna do shell (detalhe)

- **`PROJECTS`** (constante no shell): o mapa das abas. Definição exata:

  ```js
  const PROJECTS={
    ficha:{name:'Ficha Técnica',button:'btn-ficha',frame:'frame-ficha',pasta:'criador_ficha_tecnica',rota:'ficha'},
    orcamento:{name:'Orçamento',button:'btn-orcamento',frame:'frame-orcamento',pasta:'criador_orcamento',rota:'orcamento'},
    recibo:{name:'Recibo',button:'btn-recibo',frame:'frame-recibo',pasta:'criador_recibo',rota:'recibo'},
    contrato:{name:'Contrato',button:'btn-contrato',frame:'frame-contrato',pasta:'criador_contrato',rota:'contrato'}
  };
  ```

  Os iframes são `#frame-ficha`, `#frame-orcamento`, `#frame-recibo`,
  `#frame-contrato`. Os botões de aba são `#btn-ficha`, `#btn-orcamento`,
  `#btn-recibo`, `#btn-contrato`.
- **`showProject(tab)`**: troca a aba visível (adiciona classe ativa no
  botão, liga o `src` do iframe da aba e mostra apenas aquele frame).
- **`window.__VOOALTO_CARIMBO_MODULOS__`** (carimbo de BUILD): o
  `build_v10_pwa.py` substitui esse token por um **hash dos módulos**. Ele
  fica no shell, mas é calculado **sem o shell** (se dependesse do próprio
  texto onde é escrito, o hash nunca convergiria). `vooaltoCarimboModulos()`
  devolve o carimbo, e vazio quando o checkout não foi buildado.
- **Endereço dos módulos dentro do iframe:** o shell monta a URL de cada
  módulo levando em conta o **gateway do Supabase** (que força `text/plain`
  em URL terminada em `.html`). Na origem local serve o caminho normal; na
  origem publicada usa rotas sem extensão. A função que monta o `src` respeita
  isso — não hardcode `criador_ficha_tecnica/index.html` sem verificar.
- **Carregamento sob demanda:** a Ficha Técnica carrega na abertura; Orçamento
  e Recibo carregam ao abrir a aba; **Contrato só recebe `src` quando o usuário
  clica na aba** e não volta a recarregar depois (o iframe fica vivo) — são
  ~10 MB.
- **Ids e elementos do shell:** `#loading`, `#themeSelect`, `#themeColorMeta`,
  `#installAppBtn`, `#toast`, `#helpModal`, `#tourV8`, `#tourNaoMostrar`,
  `#backupModal`, `#backupFileInput`, `#backupPreviewBox`, `#backupPreviewText`,
  `#backupPreviewTitle`, `#backupStatsGrid`, `#backupTitle`,
  `#bkpCountFichas`, `#bkpCountOrc`, `#bkpCountClientes`, `#bkpSubFichaAtiva`,
  `#bkpSubOrcAtivo`, `#bkpSubUltimo`, `#btnBackupShell`, `#btnExportarTudo`,
  `#btnImportarTudo`, `#btnConfirmMerge`, `#btnConfirmReplace`,
  `#backupFeedback`, `#v8-backup-js`, `#btnOrientacoesShell`, `#loading`.
- **Tour:** `#tourV8` + `vooalto_tour_v8` (first-run tour) — novas etapas entram
  no tour com id que não colide.

### 1.3 Comunicação shell ↔ módulos: o contrato `postMessage`

Todo o contrato é `postMessage` com objeto `{type: ...}`. **Só a própria
origem fala com o shell**: o handler do shell ignora mensagens cujo
`e.origin` não seja `location.origin` (trava contra embed/opener maliciosos).

| Mensagem | Direção | Efeito exato |
|---|---|---|
| `vooalto-theme` | shell → módulo | aplica o tema no módulo |
| `vooalto-theme` | módulo → shell | aplica no shell e repassa **só aos outros iframes** (nunca de volta para quem enviou — evita loop) |
| `vooalto-switch-tab` | módulo → shell | troca a aba (`d.tab` deve ser chave do `PROJECTS`) |
| `vooalto-abrir-manual` | módulo → shell | abre o manual |
| `vooalto-abrir-backup` | módulo → shell | abre a Central de Backup |
| `vooalto-abrir-recibo` | Ficha → shell | abre a aba Recibo e guarda a ficha numa **fila** (`abrirReciboComFicha(d.ficha, d.meta)`) |
| `vooalto-recibo-pronto` | Recibo → shell | o módulo carregou; o shell entrega a ficha que estava na fila (`entregarFichaAoRecibo()`) |
| `vooalto-carregar-ficha` | shell → Recibo | aplica a ficha (cliente, itens, valores) no recibo |
| `vooalto-backup-restaurado` | shell → módulos | após backup restaurado: shell atualiza o tema e repassa o evento a **todos os outros** iframes (`modo`, `tipo`) |

**O Contrato NÃO participa**: é um app fechado, ignora `vooalto-theme` (tem
paleta própria) e não manda mensagem. Isso é intencional — não existe estado
de negócio compartilhado com ele. Não adicione mensagens de negócio ligando
Contrato aos outros módulos; a integração, se um dia existir, é pelo `sdk.ts`
do projeto `documento-contratual/web/src/sdk.ts`, nunca por armazenamento
compartilhado.

### 1.4 Tema (dois, e só dois)

- **Escuro** (padrão desde V9.3) e **Claro**. O shell resolve o nome por
  `v8TemaValido()`: `'escuro'` → escuro; nomes de paletas antigas (`tech`,
  `neon`, …) → escuro; **qualquer outra coisa** → claro.
- Gravado em `vooalto_tema`. A chave antiga `vooalto_theme_v5` continua sendo
  **lida** (não escrita) para quem vem de versão anterior.
- Aplicado **antes do primeiro paint** (script síncrono no `<head>`:
  `data-theme` no `<html>` + `colorScheme`), e troca `--shell-bg` no `:root`.
- Módulos recebem por `postMessage`; se abertos sozinhos, leem o salvo.
- **A folha A4 continua branca nos dois temas.** O escuro mexe só em painéis e
  barras que não imprimem. Existe teste estático que falha se alguém adicionar
  `[data-theme="escuro"]` tocando em elemento **dentro da folha**.

### 1.5 Central de Backup (shell)

A Central de Backup do shell usa `window.VooaltoBackup` (provavelmente em
`assets/rascunhos.js`): `resumir()` devolve
`{fichasSalvas, orcamentoRascunhos, clientesSalvos, temRascunhoFicha,
nomeRascunhoFicha, temRascunhoAnterior, temRascunhoOrcamento,
nomeRascunhoOrcamento, ultimoBackup}`. O modal permite **exportar tudo**
(`#btnExportarTudo`) e **importar** (`#btnImportarTudo`, `#backupFileInput`),
com confirmação de **mesclar** (`#btnConfirmMerge`) ou **substituir**
(`#btnConfirmReplace`). A mesclagem unifica por `id` e mantém o maior número
em cada módulo (ver PARTE 7 — reçuso). **Credenciais nunca entram no backup**:
`vooalto_gemini_api_key_v1` está em `SKIP_KEYS` (o `.json` de backup é enviado
por e-mail/WhatsApp).

### 1.6 Como modificar o shell

- Navegação/tema/instalação/backup são os únicos assuntos do shell. **Não**
  coloque lógica de documento nele.
- Novo módulo: adicione entrada em `PROJECTS`, um `<iframe id="frame-x">`, um
  botão `#btn-x`, lógica em `showProject`, e (se falar postMessage) registre no
  handler `window.addEventListener('message')` e em `broadcastTheme`.
- O iframe novo **precisa do carregamento sob demanda** se for pesado, e do
  carimbo de build se sua pasta entra no hash do `sw.js`.
- Teste: `tests/test_shell_v10.js` (carrega o shell em jsdom; erro de página
  conta como falha).

---

## PARTE 2 — SISTEMA: MÓDULO 1 · FICHA TÉCNICA (`criador_ficha_tecnica/`)

Arquivos: `index.html` (~5.000 linhas de JS embarcado) e
`menu_layouts.js` (o sistema de menus laterais — tratado a fundo na **PARTE 5**).

### 2.1 O que é

A **ficha técnica** é a folha A4 de produção: cliente, modelos, cores,
medidas, artes (camadas no mockup), grade de produção, produção (quantidades)
e entrada (valor/adiantamento). Sai em A4 em **PDF** (impressão vetorial do
navegador) e **PNG** (html2canvas). O módulo carrega **na abertura** do app.

### 2.2 Modelo de dados: uma ficha com várias páginas

- A `#folha1` guarda **tudo** o que é da ficha: número, data, previsão,
  separador e tamanho, títulos das seções, aviso, tipo de tecido, paleta de
  cores, grade de produção, medidas, produção e entrada.
- As páginas `p2`, `p3`… são a **mesma ficha com outra arte**.
- **Regra absoluta: a página extra é cópia, nunca origem.** Quem lê um dado
  compartilhado lê da folha 1; ninguém escreve configuração só na página extra.

**O espelho mora em um bloco só (`ESPELHO DA FOLHA 1`), com:**

- `espelharCamposP1` — campos simples, `tipoTecido` (contenteditable) e o par
  `sepFontSize`/`sepFS`. O tamanho do separador vive em **dois** lugares
  (valor + estilo inline): copiar só um deixa o texto em 7px.
- `espelharCoresP1` — compara antes de reconstruir; reconstruir sempre criaria
  ids novos (`p2c1`…) e jogaria fora o foco de quem edita a cor na página 2.
- `espelharGradeP1`, `espelharMedidasP1`, `espelharProducaoP1` — produção
  atualiza linhas no lugar quando a quantidade não muda.
- `copiarP1paraExtra(p)` (na criação) e `sincronizarPaginasExtra()` (depois),
  ligados por **delegação de `input`/`change` na folha 1 com 150 ms de
  debounce**.

**Cuidados que já custaram bug (manter):**

1. **Id de página não é número de página.** `proximoIdPagina()` pega o
   primeiro id livre: remover a página do meio e adicionar outra criava dois
   `folha_p3` e todo `$('..._p3')` achava a página antiga.
2. **Depois de criar/remover, renumere** (`v7Renumerar`): total, rodapé
   "Página 1 de N", plaquinhas e ordem saem do **DOM**, não do contador.
3. **Todo campo novo é salvo, restaurado e espelhado.** Sempre que adicionar
   um campo: entrar em `CAMPOS_INPUT`, `CAMPOS_INPUT_SAVE` e no espelhamento.
   Exemplo histórico: `sepFontSize` ficou de fora e o tamanho do separador
   voltava para 7px a cada reabertura.
4. **Desfazer espelha.** `restState()` restaura a folha 1 e chama
   `sincronizarPaginasExtra()`; sem isso as extras ficavam no estado desfeito.
5. **A paleta é da ficha.** Apagar cor numa cópia apaga na folha 1 (por
   posição); senão o espelho a ressuscita e o botão parece quebrado.

### 2.3 Menu lateral da ficha: BOTÕES E CONFIGURAÇÕES (o que cada item faz)

Os ids reais abaixo são preservados **um a um em todos os layouts** — nunca
renomeie, porque funções inteiras dependem deles:

| Elemento / id | Botão / configuração | Função que dispara | O que faz |
|---|---|---|---|
| `abrirPreenchimentoRapido()` | "Preenchimento rápido" | `abrirPreenchimentoRapido()` | painel que preenche cliente, CPF, endereço, modelos, grade, cores, medidas e aviso de uma vez |
| `novaFicha()` | "Nova ficha" | `novaFicha()` | limpa tudo e começa uma ficha nova; o número avança (na nuvem) |
| Orientações (`%%ORIENTACOES%%` / `data-slot="orientacoes"`) | checkbox "Incluir orientações no PDF" + seletor de modelo | controle de orientações | inclui a página de orientações (lembretes ao cliente) na exportação da **quela** exportação; padrão desligado |
| `%%DRAFT_BOX%%` / `#v8DraftBox` | rascunho | autosave | mostra "Rascunho guardado às HH:MM" + botões **Restaurar**, **Descartar**, **💾 Backup** |
| `#v8FichasList` | Minhas fichas | `v8SalvarFicha()` | lista de backups por **cliente**; busca por nome/nº |
| `#v8FichaBusca` | busca | `v8BuscaFicha()` / `v8LimparBuscaFicha()` | filtra a lista de backups |
| `#cfgProxNum` | "Nº próxima ficha" | `definirNumeroFicha(this.value)` | define o número da próxima ficha (reserva na nuvem) |
| `#numNuvemBox` | conta "Fichas já produzidas" | `numNuvemPintarContagem()` | conta de **nuvem** (todas as máquinas), só **lê** — nunca reserva |
| "Escolher pasta padrão" | `#lblPastaPadrao` | `escolherPastaPadrao()` | escolhe a pasta padrão para salvar arquivos (persistida) |
| `#btnUndo` / `#btnRedo` | desfazer / refazer | `undo()` / `redo()` | histórico da edição (Ctrl+Z / Ctrl+Y); disabled dinamicamente |
| "Ajuda" | ícone de ajuda | `abrirAjudaFicha()` | abre o manual |
| `.sb-save` | **Salvar ficha** (+ chip `#fichaReadiness`) | `v8SalvarFicha()` | salva o backup deste cliente em Minhas fichas; o mesmo cliente atualiza, outro cria |
| "Baixar (escolher páginas)" | `abrirV7Download()` | `abrirV7Download()` | baixa em PDF com seleção de páginas |
| "PDF (Ctrl+P)" | exportarPDF() | `exportarPDF()` | imprime/salva em PDF pelo navegador |
| "PNG da página" | exportarPNG() | `exportarPNG()` | baixa a página atual como PNG |
| "Exportar tudo (com rascunhos)" | `#btnExportarTudoFicha` | `exportarBackupCompletoV8()` | um `.json` com TODAS as fichas salvas, imagens, rascunhos em andamento e orçamentos |
| "Importar backup (.json)" | `#btnImportarBackupFicha` | `$('#fichaJsonInput').click()` | importar backup completo ou ficha individual |
| "Exportar só esta ficha" | — | `exportarFichaJSON()` | baixa apenas a ficha aberta em `.json` |
| "Gerar recibo" | — | `abrirReciboDaFicha()` | envia a ficha (enxuta) para o módulo Recibo e troca de aba |
| "Copiar mensagem" | — | `abrirMensagemCliente()` | monta mensagem de WhatsApp com o resumo da ficha |
| rodapé | "VOOALTO UNIFORMES · V9" | — | versão do menu (texto estático) |

### 2.4 Preenchimento rápido

Painel que preenche **cliente, CPF/documento, telefone, endereço, cidade,
modelos, grade de tamanhos, cores, medidas e aviso** de uma vez. Tem campo de
**CEP** (`#v4qCep` → preenche `#v4qEnd` e `#v4qCidade` via `assets/cep.js` —
ver PARTE 8). Depois de preencher: `sincTodasPaginas()` (as páginas extras
recebem o mesmo endereço) e `snapAplicar()` (o Ctrl+Z desfaz o preenchimento
na hora).

### 2.5 Minhas fichas (IndexedDB)

- **IndexedDB**: banco `vooalto_ficha_rascunhos_db_v4`, store `drafts` →
  `id → dados completos` da ficha (imagens em base64 incluídas).
- **Índice em localStorage**: `vooalto_ficha_rascunhos_v4_meta` →
  `[{id,name,date,num}]` — só o que a lista mostra.
- **Por que o índice no localStorage:** os dados têm imagem em base64 e
  estouram a cota (~5 MB) com poucas fichas; o índice cabe em KB e pode ser
  lido síncrono para desenhar a lista.
- **Regra imposta:** se o índice falhar, a ficha existe mas não aparece. O
  salvamento trata esse caso separamente e avisa (ver item 4 das correções no
  `CHANGELOG_V10.md`). O registro completo só é lido do IndexedDB **na hora de
  carregar** (fichas com foto pesam).
- O modelo de backup é **1 por cliente**: o mesmo nome atualiza o backup;
  outro nome cria outro; o número do pedido pode repetir entre clientes.

### 2.6 Rascunho (autosave)

- Rascunho vivo: `localStorage` `vooalto_v7_ficha_ativa` (a ficha em edição;
  a chave **não** foi renomeada — é o que faz a ficha da V7 continuar abrindo).
- `vooalto_v8_rascunho_meta` (índice do cartão de rascunho) e
  `vooalto_v8_rascunho_anterior` (o "anterior" para restaurar).
- **Não guardar imagem em localStorage** — é a regra que destrói cota e trava
  a interface; existe `v7DownscaleDataURL` + IndexedDB para isso.

### 2.7 Numeração da ficha: reserva na nuvem (V10.2)

O número deixou de ser contador local: é uma **reserva única**, guardada no
Supabase, que vale para todas as máquinas da produção. Detalhes completos na
**PARTE 9** (nuvem). Resumo: parte de **3388** (`NUVEM_BASE_NUMERO`), só anda
para cima; número em uso ou em backup de outra máquina é recusado (o app pega
o próximo livre e avisa); reservar duas vezes a mesma ficha devolve o
**mesmo** número (idempotente por `ficha_id`); sem internet reserva localmente
e sincroniza depois (`vooalto_registrar_lote`).

**Página em branco:** a branca nasce com o **mesmo** número da folha 1
(`fbNum_<pid>`, `data-ficha-num="1"`). O espelho contínuo mantém a cópia. Se o
usuário digitar um número diferente ali, o campo ganha `data-num-proprio="1"`
e passa a mandar: o espelho, `numNuvemAplicarNaPagina` e o espelho da folha 1
não sobrescrevem mais, o rodapé usa o número próprio e o `.json` guarda
`hdr.fbNum`.

**"Fichas já saídas" (V10.2.1):** `fichas já abertas = último nº reservado na
nuvem − 3388 + 1`. Aparece na barra lateral da ficha (`#nuvemConta`) com número
grande, régua ("desde a nº 3388") e último número. `numNuvemPintarContagem()`
só **lê** — **abrir o app nunca pode queimar número** (teste cobre).

### 2.8 Exportação da ficha (PDF/PNG)

- **PDF**: impressão vetorial do navegador (folha A4 = 794×1120 px). Fonte
  única de exportação: `salvarArquivoJSON()` para `.json`; para PDF usa a
  rotina de impressão com `@media print` (ver mockup: `prepPrint` e
  `v7BaixarPDF` removem toda a UI do estúdio antes de imprimir).
- **PNG**: `html2canvas` (`assets/html2canvas.min.js`).
- **Zoom só da folha**: `assets/zoom-folha.js`.
- **Orientações**: toda exportação de pedido (PDF ou PNG) pergunta se a
  página de orientações deve ser adicionada; a resposta vale só para aquela
  exportação.

### 2.9 Como modificar a Ficha Técnica

1. **Campos novos:** entram em `CAMPOS_INPUT`, `CAMPOS_INPUT_SAVE`, no
   espelhamento da folha 1, no autosave e no `capturarFichaParaJSON()` (o
   único ponto que vira `.json`/envia ao Recibo).
2. **Páginas extras:** nunca faça a página extra ser a origem de um dado
   compartilhado. Novo campo compartilhado = adicionar no espelho.
3. **Histórico:** `undo()`/`redo()` cobrem as operações; `snapAplicar()` é o
   ponto que aplica o estado após ações como preenchimento por CEP.
4. **Backup/JSON:** `capturarFichaParaJSON()` é a **única** saída. A cópia
   enviada ao Recibo é **enxuta**: só cliente, `entradaVal`, itens de
   `_prod`/`_paginas[].prod` e número — camadas e imagens base64 ficam de
   fora.
5. **Teste:** `tests/test_ficha_v10.js`, `test_minhas_fichas_v10.js`,
   `test_rascunhos_online_v10.js`, `test_nuvem_num_v10.js`,
   `test_espelho_p1_v10.js`, `test_menu_layouts_v10.js`.

---

## PARTE 3 — SISTEMA: MÓDULO 2 · ORÇAMENTO (`criador_orcamento/`)

Arquivo único: `criador_orcamento/index.html` (~340 funções).

### 3.1 O que é

**Proposta de venda A4**: itens (modelo, tecido, descrição, quantidade,
unitário, total), totais com **destaques** (adicional por cor/insígnia etc.),
desconto, entrada/sinal e assinatura. Sai em **PDF/PNG** (A4). Carrega **ao
abrir a aba**.

### 3.2 Chaves de dados do Orçamento

- `vooalto_orcamento_autosave` — o orçamento em edição (rascunho vivo).
- `vooalto_orcamento_autosave_hora` — hora do último autosave (exibição).
- `vooalto_orcamento_rascunhos_v7` — índice dos rascunhos salvos.
- Formatos de importação/exportação lidos com compatibilidade:
  `vooalto_orcamento_v7`, `vooalto_orcamento_v8`, `vooalto_orcamento_v9`.

### 3.3 Opções salvas (V10.23) — o aprendizado do sistema

Os campos **Modelo**, **Tecido** e **Descrição** dos itens têm **opções
salvas**: ao clicar no campo, aparecem **chips** com os valores usados. O
sistema **aprende sozinho** (conta os usos e ordena pelos mais frequentes,
também nas células editáveis da folha A4 e no autosave/rascunho).

- **Adicionar** à mão: chip **+ Nova** ou o botão **✨ Opções salvas**.
- **Remover**: ✕ no hover — a removida **não volta** por conta própria, só se
  adicionar de novo.
- Fica neste navegador em **`vooalto_orc_sugestoes_v1`** e entra no backup
  completo do sistema.

### 3.4 Imagens no orçamento (V10.23+)

O Orçamento aceita imagens (fotos do produto/arte) nos itens. Imagens passam
pelo **motor de otimização** (`assets/imagem.js`, com `v7DownscaleDataURL`):
fotos grandes são reduzidas para caberem sem estourar cotas. **Nunca**
persista imagem em `localStorage` — a regra da PARTE 2.6 vale aqui também.

### 3.5 Sinal/entrada (V10)

O orçamento suporta **entrada/sinal** (valor inicial do pedido) e **desconto**,
com os totais recalculados. A lógica financeira vive no próprio módulo; a
tabela de itens suporta campos `unit`, `qtd` e valor total por linha, com
recalculo automático. Detalhes dos campos: `tests/test_orc_sinal_v10.js`,
`tests/test_orc_features_v10.js`, `tests/test_orc_imagens_v10.js`,
`tests/test_orc_sugestoes_v10.js`, `tests/test_moeda_fixa_orc_v10.js`.

### 3.6 Como modificar o Orçamento

- O módulo é **autossuficiente**: pode abrir direto sem o shell.
- **Não** compartilhe armazenamento com a Ficha: se um dia o Orçamento precisar
  dos modelos da ficha, o caminho é uma mensagem `postMessage` **nova** (PARTE
  1.3), nunca armazenamento compartilhado, para os módulos continuarem
  independentes.
- **Opções salvas** são um exemplo de feature que deve ser contada: adicionar
  campo novo com chip de sugestão = criar o registrador de usos junto com o
  campo, e garantir que entra no backup.
- **Teste:** `tests/test_orc_v10.js` e os `test_orc_*` citados acima.

---

## PARTE 4 — SISTEMA: MÓDULO 3 · RECIBO (`criador_recibo/`)

Arquivo único: `criador_recibo/index.html` (~134 funções). **Módulo de
versão de teste** (V10.6.5). **Somente leitura em relação aos outros**: lê a
ficha, não grava nada nas chaves da Ficha nem do Orçamento.

### 4.1 O que é

Recibo de pagamento A4: preenchimento manual completo **ou** importação
opcional de ficha/PDF; pagamento **total ou parcial**; numeração própria e
"**já recebido**" por código de ficha. O `.json`/PDF é um atalho: o recibo
**não altera** ficha nem orçamento. Carrega **ao abrir a aba**.

### 4.2 Fluxo (com a fila do shell)

1. A Ficha manda `vooalto-abrir-recibo` com a cópia **enxuta** de
   `capturarFichaParaJSON()` + `meta {id, num, name}`.
2. O shell troca de aba e guarda a ficha numa **fila**.
3. O módulo avisa `vooalto-recibo-pronto`.
4. O shell entrega (`vooalto-carregar-ficha`) **só então** — sem a fila, a
   primeira abertura perderia a ficha (o iframe ainda não tinha `src`).

**Arrastar a ficha:** a aba inteira escuta `dragenter/dragover/dragleave/drop`
(com contador para o overlay não piscar) e aceita **PDF**, `.json` da ficha e
backup completo. Outras extensões são recusadas com aviso e **não** mexem no
recibo em edição. Ao abrir com o recibo em branco, a ficha em edição
(`vooalto_v7_ficha_ativa`) é aplicada sozinha (`autoFicha`), que também evita
o diálogo de confirmação quando a ficha chega pela ponte logo depois.

**De onde vêm os dados:**

| Origem | Como é lida |
|---|---|
| Ficha em edição | `vooalto_v7_ficha_ativa` (+ `vooalto_v8_rascunho_meta` para saber se está vazia) |
| Minhas fichas | índice `vooalto_ficha_rascunhos_v4_meta` para a lista; registro lido do IndexedDB só na hora de carregar |
| `.json` | ficha avulsa (`_version` `vooalto_ficha_*`) ou backup completo (usa as `fichas[]` de dentro) |

Da ficha entram: `dc_nome`/`dc_doc`/`dc_tel`/`dc_end`/`dc_cidade`,
`_numFicha`, `entradaVal` e os itens de `_prod` **mais** os de
`_paginas[].prod`. O texto passa por `stripTags` — a ficha guarda HTML no
`contenteditable` e o recibo não pode imprimir tag.

### 4.3 Conta do pagamento

`calcular()` devolve:
- `base = total − desconto`
- `saldo = base − jáRecebido − pago`
- `totalPagoFicha = jáRecebido + pago`

Regra exata:
- **Total** cobra `base − jáRecebido` (quitação), **não** o total cheio: com
  histórico, cobrar o total de novo duplicaria o valor.
- **Parcial** deixa o valor por conta do usuário e mostra o saldo.
- Qualquer valor digitado manda: se o valor do recibo ficar abaixo do total, o
  modo vira **Parcial** sozinho. O total da produção também aceita digitação
  (`totalManual`), com botão para voltar a somar os itens.
- `jáRecebido` = soma dos recibos salvos com o mesmo `fichaNum`, **excluindo**
  o próprio recibo quando ele está sendo editado; pode ser corrigido à mão e
  recalculado.

### 4.4 Numeração

`proximoNumero()` = maior entre `vooalto_recibo_numero_v1` e os números da
lista, **+1**. Salvar sem número atribui esse valor. Salvar de novo
**atualiza** o registro aberto (mesmo `id`); número repetido pede
confirmação.

### 4.5 A folha do recibo

Uma página A4 fixa (**794×1120**), papel branco nos dois temas, com:
cabeçalho da empresa, faixa **RECIBO/Nº**, valor em números e **por extenso**,
parágrafo "Recebemos de…", referência com a ficha, tabela de itens (limitada
para não invadir a assinatura), resumo financeiro, forma de pagamento, data,
assinatura e carimbo **QUITADO** quando o saldo é zero. O valor por extenso
é implementado **no próprio módulo** (sem dependência), com teste para
centavos, "cem", milhares, milhões e bilhões. Impressão vetorial; PNG via
html2canvas; zoom só da folha via `assets/zoom-folha.js`.

### 4.6 Leitura de PDF (sem OCR)

`assets/pdf/` traz **pdf.js 3.11.174** (build legacy: 377 KB + worker
1,1 MB; `LICENSE.txt` junto). O `<script>` e o worker **só** são carregados no
primeiro PDF solto — o módulo continua leve para quem usa só o `.json`.

- `textoDoPDF()` monta o texto com `hasEOL`.
- `interpretarFichaTexto()` procura os rótulos num índice **sem espaços**
  (a ficha imprime "N O M E / R A Z Ã O S O C I A L" por causa do
  letter-spacing), com mapa de volta para o texto original, e corta o valor até
  o rótulo seguinte.
- Itens saem da tabela entre "MODELO / DESCRIÇÃO" e "TOTAL DA PRODUÇÃO"
  (linha `n modelo R$ unit × qtd = R$ total`); total e entrada vêm dos
  rótulos, e o total do PDF sobrepõe a soma dos itens (`totalManual`), porque
  o dinheiro do documento manda.
- O resultado alimenta o mesmo `aplicarFicha()` do `.json`; o painel mostra
  "Lido do PDF — confira …" com os campos que faltaram.
- **PDF sem texto (scan/foto) é recusado sem tocar no recibo; não há OCR aqui
  de propósito** (o Contrato já tem tesseract, mas ler valor errado é pior
  que pedir o arquivo certo).

### 4.7 Parcelas / novo recibo

`salvarENovo()` salva o recibo e já monta o **próximo da mesma ficha**:
mantém cliente/itens/total/desconto/forma, zera observação, avança o número
e sugere `base − jáRecebido` como valor. `novo()` grava na hora um rascunho
vazio, para a aba não reabrir o recibo anterior.

### 4.8 Chaves e backup

| Chave | Conteúdo |
|---|---|
| `vooalto_recibos_v1` | lista de recibos (cliente, ficha, itens, valores, saldo) — alimenta o "já recebido" |
| `vooalto_recibo_numero_v1` | último número emitido (avança ao salvar) |
| `vooalto_recibo_autosave_v1` | o recibo em edição |
| `vooalto_recibo_empresa_v1` | telefone, CNPJ e endereço que saem na folha |

Todas têm prefixo `vooalto_` e entram no **Backup Completo**. Na **mesclagem**,
os três módulos que restauram backup (shell, Ficha, Orçamento) fazem a
**união dos recibos por `id`** e mantêm o maior número — sem isso, mesclar
um backup perderia os recibos locais.

**O que não fazer:** não gravar recibo dentro da ficha; não apagar recibos ao
"Nova ficha"; não usar `localStorage` para fotos; **salvar de novo o mesmo
recibo não pode criar outro número** (teste cobre).

### 4.9 Cuidado estrutural: IIFE

O script principal do Recibo é uma **IIFE**
(`(function(){'use strict'; … })()`). A da Ficha tem um IIFE só na parte de
backup. **Código novo que precisa de `$`, `campo()`, `estado` ou `toast` do
Recibo tem que entrar DENTRO da IIFE**, senão dá `ReferenceError` em
produção.

### 4.10 Como modificar o Recibo

- Respeite o fluxo da **fila** (se a fila sumir, a primeira abertura pela
  ficha perde o documento).
- Novo campo na folha: entra no estado **antes** do redesenho — os campos
  `f-end`/`f-cidade` do CEP entram **juntos** (redesenhar um por vez apagaria
  o que o CEP acabou de colocar no outro).
- **Teste:** `tests/test_recibo_v10.js`, `test_recibo_manual_v10.js`,
  `test_recibo_gerar_v10.js`, `test_recibo_pdf_v10.js`, `test_recibo_ocr_v10.js`,
  `test_recibo_nome_arquivo_v10.js`.

---

## PARTE 5 — SISTEMA: MODELO EXATO DO MENU LATERAL DA FICHA TÉCNICA (os 10 layouts montáveis)

> Esta é a parte central do pedido: **o modelo exato dos menus laterais**.
> O menu da Ficha Técnica **não é HTML fixo** — ele é **MONTADO** a partir de
> blocos. O sistema está todo em
> `VERSAO_10_0/ATUALIZACAO_V10/criador_ficha_tecnica/menu_layouts.js`, exposto
> como `window.VooaltoMenuLayouts`.

### 5.1 O contrato geral

- A definição do menu é a **variável `MENUS`** dentro do arquivo
  `menu_layouts.js` (funciona porque o arquivo é uma IIFE que define
  `window.VooaltoMenuLayouts`).
- **As 10 estruturas** são: `fluxo`, `classico`, `status`, `abas`, `compacta`,
  `assistente`, `duplo`, `listao`, `cartoes`, `zebra`. A ordem de exibição é
  a constante **`ORDEM`**:

  ```js
  var ORDEM = ['fluxo','classico','status','abas','compacta','assistente','duplo','listao','cartoes','zebra'];
  ```

- Cada layout tem: `num` (01..10), `nome`, `largura` (296 px, exceto `duplo`
  = 430 px), `tag` (lema curto), `desc` (texto de ajuda) e **`build(amostra)`**
  — uma função que devolve `{ scroll, footer }` (HTML string da área
  rolante e do rodapé).
- **Dentro do app**, o botão **🎨** no pé do menu abre o seletor (prévias +
  descrição + **Aplicar**) e **re-monta na hora**. A escolha é persistida no
  navegador em **`vooalto_menu_lateral_layout`** (chave `KEY`). A chave legada
  `vooalto_menu_lateral_modelo` (`KEY_LEGADO`) é **lida** para quem veio da
  versão anterior.
- A **galeria `menu_modelos/`** usa **estes mesmos blocos** para montar as
  prévias. A **suíte de teste** (`tests/test_menu_layouts_v10.js`,
  `test_menu_modelos_v10.js`) exige **≥4 descrições por layout** e que todos os
  ids reais sejam preservados em todos os layouts.
- **Modo AMOSTRA (prévias):** os ids reais são trocados por `data-amostra`
  (via `semIds()`) para não duplicar elementos na página. No **modo app**, os
  ids reais são preservados um a um.

### 5.2 Blocos de construção (funções de montagem, exatas)

| Função | Papel | Saída / classe |
|---|---|---|
| `secao(titulo, desc, conteudo, extra)` | Seção com título + descrição + conteúdo | `div.sb-section` > `div.sb-section-title` + `div.sb-section-desc` + conteúdo |
| `btn(o)` | Botão de linha do menu | `button.sb-btn [.sb-btn-primary\|.sb-btn-accent]` com `sb-btn-icon`, `sb-btn-label`, `sb-sub` (sub-texto) e `sb-badge-v13` (badge). `o = {icon,cls,label,sub,onclick,title,emoji,badge,icobg}` |
| `passo(n, titulo, desc, conteudo, done)` | Passo numerado (layout **fluxo**) | `div.sb-passo[.feito]` > `span.sb-passo-n` + `div.sb-passo-corpo` > `div.sb-passo-tit` + `div.sb-passo-desc.sb-section-desc` + conteúdo |
| `orientacoes(amostra)` | Controle de orientações | app: `<div data-slot="orientacoes"></div>` (nó vivo, slot); amostra: `div.sb-orient-mock` com checkbox "Incluir orientações no PDF" + linha do modelo + link "Ver modelos ↗" |
| `rascunho(amostra)` | Caixa de rascunho | app: `%%DRAFT_BOX%%` (outerHTML capturado do `#v8DraftBox`, estado real); amostra: `div.sb-draft[data-amostra="v8DraftBox"]` com chip `v7-save-chip.salvo`, nota e botões `sb-draft-btn` (Restaurar / Descartar / 💾 Backup) |
| `fichas(o)` | Bloco Minhas fichas | busca `div.sb-busca` (input `#v8FichaBusca` com `oninput="v8BuscaFicha()"` + ✕ `v8LimparBuscaFicha()`), lista `#v8FichasList` (`%%FICHAS_LIST%%`), divisor, botões exportar tudo (`#btnExportarTudoFicha` → `exportarBackupCompletoV8()`), importar (`#btnImportarBackupFicha`), exportar só esta (`exportarFichaJSON()`). Cartões `div.sb-ficha[.aberta]` com `sb-ficha-txt` (b = nome, small = detalhe) + `sb-ficha-act` (pen / ⧉ / del) |
| `ajustes(o)` | Bloco Ajustes | campo `div.sb-field` com input `#cfgProxNum` (`onchange="definirNumeroFicha(this.value)"`) + hint "Avança sozinho a cada ficha nova."; conta `#numNuvemBox` (`%%NUVEM_BOX%%`); botão "Escolher pasta padrão" (`escolherPastaPadrao()`, rótulo `#lblPastaPadrao`); `%%PASTA_INFO%%` |
| `fIcons(o)` | Rodapé: ações topo | `div.sb-top-actions` com `#btnUndo` (`undo()`), `#btnRedo` (`redo()`), ícone ajuda (`abrirAjudaFicha()`) |
| `fSalvar(o)` | Rodapé: salvar | `button.sb-save` (`v8SalvarFicha()`) + `sb-save-label` + chip `#fichaReadiness` (`%%READINESS%%`, classes `%%READINESS_CL%%`) |
| `fBaixar()` | Rodapé: baixar | `button.sb-footer-btn.sb-pdf` (`abrirV7Download()`) "Baixar (escolher páginas)" |
| `fExportRow()` | Rodapé: PDF/PNG | `div.sb-export-row` com dois `sb-footer-btn.sb-export-half`: `exportarPDF()` e `exportarPNG()` |
| `fRecibo()` | Rodapé: recibo | `button.sb-footer-btn.sb-recibo` (`abrirReciboDaFicha()`) "🧾 Gerar recibo" |
| `fMsg()` | Rodapé: mensagem | `button.sb-footer-btn.sb-msg` (`abrirMensagemCliente()`) "Copiar mensagem" |
| `fVers()` | Rodapé: versão | `div.sb-version` = "VOOALTO UNIFORMES · V9" |

**Ícones:** um mapa **`P`** de path SVG inline (`bolt`, `fileplus`, `save`,
`folder`, `folderopen`, `upload`, `download`, `print`, `camera`, `copy`,
`search`, `undo`, `redo`, `help`, `pen`, `x`) + função `ic(n)` que monta o
`<svg viewBox="0 0 24 24">`. **Sem depender dos `<symbol>` da página** — então
os ícones do menu são autônomos. `esc(s)` é o escapador HTML usado em todo
atributo.

### 5.3 Placeholders (contrato de montagem, exato)

`construir(key, amostra, capt)` monta um layout. O objeto `capt`
(`capturarNoApp()`) preenche os placeholders **no modo app**:

| Placeholder | Preenchido com |
|---|---|
| `%%ORIENTACOES%%` | nó vivo do controle de orientações (no app) ou mock |
| `%%DRAFT_BOX%%` | `outerHTML` de `#v8DraftBox` com o estado atual |
| `%%FICHAS_LIST%%` | `innerHTML` de `#v8FichasList` |
| `%%FICHAS_BUSCA%%` | valor atual da busca |
| `%%NUVEM_BOX%%` | `innerHTML` de `#numNuvemBox` |
| `%%PROXNUM%%` | valor de `#cfgProxNum` |
| `%%PASTA_INFO%%` | `outerHTML` de `#pastaInfo` |
| `%%READINESS%%` | texto do chip de prontidão |
| `%%READINESS_CL%%` | classes do chip de prontidão |
| `%%UNDODIS%%` / `%%REDODIS%%` | `'disabled'` ou `''` |

A função termina com `.replace(/%%[A-Z_]+%%/g, '')` em scroll e footer, de
forma que **nenhum placeholder sobreviva montado**. No modo amostra,
`preencherAmostra()` joga os valores de `AMOSTRA` (fichas de exemplo, busca
"ed", proxnum "5453", readiness "verificando…") e depois `semIds()` troca os
ids por `data-amostra`.

### 5.4 Os 10 layouts — estrutura exata de cada um

**01 · `fluxo` — "Fluxo guiado"** (largura 296, tag "passo a passo ·
didático")
- Descrição: menu que conta a ordem do trabalho em passos numerados:
  preencher, conferir, guardar e entregar. Rodapé vira duas fileiras com
  rótulos (Entregar / Cobrar).
- Scroll:
  - `secao('Ficha em 4 passos', …)`: `passo(1,'Preencher',…, botão Preenchimento rápido + Nova ficha, done)` + `passo(2,'Conferir',…, orientacoes)` + `passo(3,'Guardar',…, rascunho)`.
  - `secao('Minhas fichas <badge>1 por cliente</badge>', …, fichas)`.
  - `secao('Ajustes', …, ajustes)`.
- Footer: `fIcons` + `fSalvar` + `<div class="sb-grupo-lbl">Entregar</div>` +
  `fBaixar` + `fExportRow` + `<div class="sb-grupo-lbl">Cobrar</div>` +
  `fRecibo` + `fMsg` + `fVers`.

**02 · `classico` — "Clássico (atual)"** (largura 296, tag "a estrutura de
hoje")
- Descrição: a estrutura atual: Ficha, Rascunho, Minhas fichas e Ajustes, com
  o rodapé de sempre. Escolha para voltar ao formato de antes.
- Scroll: `secao('Ficha', …, Preenchimento rápido + Nova ficha)` +
  `orientacoes` (fora de secao) + `secao('Rascunho', …, rascunho)` +
  `secao('Minhas fichas <badge>1 por cliente</badge>', …, fichas)` +
  `secao('Ajustes', …, ajustes)`.
- Footer: `fIcons` + `fSalvar` + `fBaixar` + `fExportRow` + `fRecibo` +
  `fMsg` + `fVers`.

**03 · `status` — "Painel de status"** (largura 296, tag "tudo à vista ·
grade 2×2")
- Descrição: abre mostrando a hora do rascunho em destaque e as ações de saída
  em botões grandes 2×2. Minhas fichas logo abaixo; Ajustes recolhido.
- Scroll: `secao('Situação', …, <div class="sb-hero">rascunho</div>)` +
  `secao('Ações rápidas', …, Preenchimento rápido + Nova ficha)` +
  `orientacoes` + `secao('Minhas fichas <badge>1 por cliente</badge>', …, fichas)` +
  `secao('Preferências', …, <details class="sb-mais"><summary>Mostrar ajustes</summary>ajustes</details>)`.
- Footer: `fIcons` + `fSalvar` + `fBaixar` + **grade 2×2**
  (`div.sb-grade4` com `sb-Grade`: PNG `exportarPNG()`, PDF `exportarPDF()`,
  Recibo `abrirReciboDaFicha()`, Mensagem `abrirMensagemCliente()`) + `fVers`.

**04 · `abas` — "Abas curtas"** (largura 296, tag "3 abas · sem rolagem
longa")
- Descrição: conteúdo em 3 abas — Ações, Fichas e Ajustes. O rodapé de ações
  fica sempre visível em qualquer aba. **As abas funcionam de verdade.**
- Scroll: `div.sb-tabs[data-sb-tabs]` com 3 botões `.sb-tab[data-i]`
  (Ações/Fichas/Ajustes) + 3 `div.sb-pane[data-i]`:
  - pane 1: `secao('Ações', …, Preenchimento rápido + Nova ficha)` +
    `orientacoes` + `secao('Rascunho', …, rascunho)`.
  - pane 2: `secao('Minhas fichas <badge>1 por cliente</badge>', …, fichas)`.
  - pane 3: `secao('Ajustes', …, ajustes)`.
- **Ligação das abas:** `ligarAbas(doc)` — handler global de `click` que
  troca `.on` entre os `.sb-tab` e os `:scope > .sb-pane` dentro do
  `[data-sb-tabs]`. Funciona no app e nas prévias.
- Footer: `fIcons` + `fSalvar` + `fBaixar` + `fExportRow` + `fRecibo` +
  `fMsg` + `fVers`.

**05 · `compacta` — "Compacta densa"** (largura 296, tag "tudo numa tela ·
sem enrolação")
- Descrição: espaçamentos enxutos, linhas de um só andar, quase nada de
  rolagem. Rodapé vira grade 2×3 com as ações de saída.
- Scroll: `secao('Ficha', …, Preenchimento rápido + Nova ficha)` +
  `orientacoes` + `secao('Andamento', …, rascunho)` +
  `secao('Minhas fichas', …, fichas)` + `secao('Ajustes', …, ajustes)`.
- Footer: `fIcons` + `fSalvar` + `div.sb-foot-grid` (fBaixar + fExportRow +
  fRecibo + fMsg) + `fVers`.

**06 · `assistente` — "Assistente"** (largura 296, tag "conversa · letra
maior")
- Descrição: o menu fala com você ("Vamos começar?", "Fica guardado 💾"),
  letra maior, cantos redondos e uma barra de progresso dos dados da ficha.
- Scroll: `secao('Vamos começar?', …, <div class="sb-progresso">📖 Dados da
  ficha + barra 60%</div> + Preenchimento rápido (sub) + Nova ficha (sub))` +
  `orientacoes` + `secao('Fica guardado 💾', …, rascunho)` +
  `secao('Suas fichas <badge>1 por cliente</badge>', …, fichas)` +
  `secao('Ajustes', …, ajustes)`.
- Footer: padrão (fIcons, fSalvar, fBaixar, fExportRow, fRecibo, fMsg, fVers).

**07 · `duplo` — "Painel duplo"** (largura **430**, tag "2 colunas · menu
largo")
- Descrição: menu cresce para 430 px e vira duas colunas: ações e rascunho à
  esquerda, fichas e ajustes à direita.
- Scroll: `div.sb-duas` com duas `div.sb-coluna`:
  - coluna 1: `secao('Ficha', …, Preenchimento rápido + Nova ficha)` +
    `orientacoes` + `secao('Rascunho', …, rascunho)`.
  - coluna 2: `secao('Minhas fichas <badge>1 por cliente</badge>', …, fichas)` +
    `secao('Ajustes', …, ajustes)`.
- Footer: `fIcons` + `fSalvar` + **duas fileiras** `div.sb-foot-barra`
  (fBaixar + fRecibo) e (fExportRow + fMsg) + `fVers`.

**08 · `listao` — "Listão"** (largura 296, tag "lista única · ordem de uso")
- Descrição: todas as ações do dia em uma lista única numerada, na ordem de
  uso, sem seções para procurar. Ajustes fica no fim, discretamente.
- Scroll: `secao('Do início ao recibo', …, 10 linhas `div.sb-linha` com
  `span.sb-linha-n` + botão, na ordem):
  1. Preenchimento rápido (`abrirPreenchimentoRapido()`)
  2. Nova ficha (`novaFicha()`)
  3. Baixar (escolher páginas) (`abrirV7Download()`)
  4. PDF (Ctrl+P) (`exportarPDF()`)
  5. PNG da página (`exportarPNG()`)
  6. Salvar ficha em Minhas fichas (`v8SalvarFicha()`)
  7. Importar backup (.json) (`$('#fichaJsonInput').click()`)
  8. Exportar só esta ficha (`exportarFichaJSON()`)
  9. Copiar mensagem (WhatsApp) (`abrirMensagemCliente()`)
  10. Recibo de pagamento (`abrirReciboDaFicha()`)
  Depois: `secao('Lembretes e andamento', …, orientacoes + rascunho)` +
  `secao('Minhas fichas', …, fichas)` + `secao('Ajustes', …, ajustes)`.
- Footer: padrão.

**09 · `cartoes` — "Cartões didáticos"** (largura 296, tag "explicações à
vista")
- Descrição: cada botão vira um cartãozinho com ícone grande e uma linha
  dizendo o que ele faz — o menu explica a si mesmo.
- Scroll: `secao('Começar', …, Preenchimento rápido (sub) + Nova ficha
  (sub, icobg)` + `orientacoes` + `secao('Andamento', …, rascunho)` +
  `secao('Minhas fichas <badge>1 por cliente</badge>', …, fichas)` +
  `secao('Ajustes', …, ajustes)`.
- Footer: padrão.

**10 · `zebra` — "Zebra Vooalto"** (largura 296, tag "marca forte · preto +
rosa")
- Descrição: a identidade da proposta de venda no menu: cabeçalho preto com
  corte rosa, seções em etiquetas pretas e botões "adesivo" com contorno e
  sombra dura. **Este é o padrão** (escolha definida em V10.27.1).
- Scroll: `secao('Ficha', …, Preenchimento rápido + Nova ficha)` +
  `orientacoes` + `secao('Rascunho', …, rascunho)` + `secao('Minhas fichas',
  …, fichas)` + `secao('Ajustes', …, ajustes)`.
- Footer: padrão (`fIcons` + `fSalvar` + `fBaixar` + `fExportRow` +
  `fRecibo` + `fMsg` + `fVers`).

### 5.5 O CSS do menu (o que cada classe faz)

O CSS do menu vive **no próprio `menu_layouts.js`** (variável `CSS`, injetada
por `injetarCSS()`), em **duas camadas**:

1. **Base dos blocos** — seletores duplicados para valer **no app (`#sidebar`)
   e nas prévias (`.mm-prev`)**:
   - `.sb-section`, `.sb-section-title` (9px, 800, uppercase, letter-spacing
     1.7px, cor 3), `.sb-section-desc` (9.5px, cor 2).
   - `.sb-btn` (altura 33px, ícone 18px, cor 2, hover cor 1),
     `.sb-btn-primary` (altura 37px, **gradiente rosa** `#E0278A→#C4146F`),
     `.sb-btn-accent` (altura 35px, fundo de surface-2).
   - `.sb-busca`, `.sb-ficha` (+ `.aberta`), `.sb-divider`, `.sb-pair`,
     `.sb-field` (+ `.sb-field-label`, input 58px), `.sb-hint`, `.sb-draft`
     (+ `.v7-save-chip.salvo`, `.sb-draft-btn`), `.sb-badge-v13` (rosa).
   - `.nuvem-conta` (azul: fundo `rgba(59,130,246,.10)`, borda
     `rgba(59,130,246,.28)`, valor 22px 900).
   - `.sb-orient-mock` (destaque).
   - Rodapé: `.sb-footer` (border-top, surface), `.sb-top-actions`,
     `.sb-iconbtn` (30×26), `.sb-save` (gradiente rosa, altura 38px),
     `.ficha-readiness`, `.sb-footer-btn` (altura 32px), `.sb-export-row`,
     `.sb-export-half`, `.sb-recibo` (rosa), `.sb-msg` (verde `#25D366`),
     `.sb-version`.
   - Foco: `button:focus-visible` com outline rosa.
2. **Variações por layout** — seletores `[data-menu="x"]` (valem no app e nas
   prévias). Exemplo: `fluxo` tem trilha rosa com passos (`.sb-passo::before`
   linha vertical), etc. As regras **de logo e rodapé** (que mudam de nome)
   ficam emparelhadas `#sidebar[...] / .mm-prev[...]`.

A identidade visual (cores) vem das **variáveis `--v10-*`** definidas no CSS
de base (`--v10-surface`, `--v10-surface-2/3`, `--v10-line`, `--v10-t1/t2/t3`,
`--v10-hover`, `--v10-active`, `--v10-sel`, `--v10-pink`, `--v10-err`,
`--v10-ok`, `--v10-warn`). **Não** crie uma terceira paleta: os temas são
claro/escuro apenas.

### 5.6 API pública do sistema de menus

`window.VooaltoMenuLayouts` expõe exatamente:

```js
window.VooaltoMenuLayouts = {
  KEY: 'vooalto_menu_lateral_layout',
  KEY_LEGADO: 'vooalto_menu_lateral_modelo',
  MENUS: MENUS,          // as 10 estruturas
  ORDEM: ORDEM,          // ordem de exibição
  AMOSTRA: AMOSTRA,      // dados de prévia
  ic: ic, esc: esc,      // ícone SVG inline / escapador
  injetarCSS: injetarCSS,
  construir: construir,  // (key, amostra, capt) → {scroll, footer, def}
  ligarAbas: ligarAbas,  // liga o layout 04 (abas)
  semIds: semIds         // troca ids por data-amostra no modo prévia
};
```

### 5.7 Como modificar / adicionar um layout de menu

1. **Adicionar um novo layout:** criar um objeto novo dentro de `MENUS` com
   `{num, nome, largura, tag, desc, build}` — o `build` devolve `{scroll,
   footer}` usando **apenas os blocos existentes** (`secao`, `btn`, `passo`,
   `orientacoes`, `rascunho`, `fichas`, `ajustes`, `fIcons`, `fSalvar`,
   `fBaixar`, `fExportRow`, `fRecibo`, `fMsg`, `fVers`) ou criando um bloco
   novo com a mesma forma (função que devolve HTML string + CSS em
   `[data-menu="novo"]`).
2. **Entrar na `ORDEM`** para aparecer no seletor.
3. **Garantir que todos os ids reais** (`#v8FichasList`, `#v8DraftBox`,
   `#cfgProxNum`, `#btnUndo`, `#btnRedo`, `#fichaReadiness`, `#btnExportarTudoFicha`,
   `#btnImportarBackupFicha`, `#v8FichaBusca`, `#lblPastaPadrao`, …) estejam
   preservados **um a um** em **todos** os layouts — a suíte exige isso.
4. **Garantir ≥4 descrições por layout** (a suíte exige).
5. **CSS:** nova regra em `[data-menu="novo"]`, usando as variáveis `--v10-*`
   e a duplicação `#sidebar … / .mm-prev …` se tocar em logo/rodapé.
6. **Seletor:** o botão **🎨** no pé do menu monta as prévias via
   `construir(key, true)`; o **Aplicar** chama `construir(key, false, capt)` e
   grava `vooalto_menu_lateral_layout`.
7. **Galeria:** `menu_modelos/index.html` usa os mesmos blocos — se o layout
   novo não aparece na galeria, o problema é de montagem, não do app.
8. **Teste:** `tests/test_menu_layouts_v10.js` e
   `tests/test_menu_modelos_v10.js`.

### 5.8 O que cada "configuração" do menu lateral faz (resumo executivo)

- **Preenchimento rápido** → preenche cliente/modelos/grade/cores de uma vez.
- **Nova ficha** → limpa e começa nova; avança o número (nuvem).
- **Orientações** → configura se a página de lembretes entra **nesta
  exportação** (não é persistente globalmente; padrão desligado; a resposta
  vale só para aquela exportação).
- **Rascunho** → restaura / descarta / abre o backup; o autosave é contínuo.
- **Minhas fichas** → busca, lista, exporta tudo, importa `.json`, exporta
  só a atual.
- **Ajustes** → **Nº próxima ficha** (`definirNumeroFicha`, avança sozinho a
  cada ficha nova), **conta da nuvem** (só leitura), **pasta padrão**
  (`escolherPastaPadrao`).
- **undo/redo** → histórico da edição.
- **Salvar ficha** → `v8SalvarFicha()` com chip de prontidão.
- **Baixar / PDF / PNG** → exportação da folha (com escolha de páginas no
  "Baixar").
- **Gerar recibo** → ponte Ficha → Recibo.
- **Copiar mensagem** → resumo WhatsApp.

---

## PARTE 6 — SISTEMA: MÓDULO 4 · CONTRATO (`criador_contrato/`)

### 6.1 O que é

Contrato em **.docx e .pdf** (A4). O módulo **não é escrito neste repositório**:
é uma **cópia do artefato autônomo** `documento-contratual/Abrir_Sistema_Vooalto.html`
(~10,2 MB, JavaScript, **PDF.js**, **Tesseract OCR** e geradores .docx/.pdf
embutidos). O projeto-fonte vive em `documento-contratual/`
(`web/` = React + TypeScript + Vite, com `npm test` e `npm run build`).

**A cópia é feita SEMPRE por**:

```bash
python3 VERSAO_10_0/tools/atualizar_contrato.py
```

### 6.2 Por que um script (e não copiar à mão)

O artefato original, no `<head>`, apaga **todos** os caches da origem menos o
dele:

```js
caches.keys().then(names => names.forEach(n => {
  if (n !== "vooalto-contratos-v3") caches.delete(n);   // <— apaga o Vooalto
}));
```

Isso é razoável quando ele é o único app da origem. Dentro do Vooalto (mesma
origem, mesma porta) ele apagaria o **precache da V10** na primeira vez que a
aba Contrato abrisse — e o sistema perderia o modo offline. O script
**troca a linha** por uma versão que só mexe em `vooalto-contratos-*` e
**falha** se o texto original mudar (melhor falhar do que embarcar sem
corrigir).

### 6.3 Decisões que precisam ser mantidas

1. **Não embarcar o `sw.js` do motor de contratos.** Ele registraria um service
   worker com escopo `/criador_contrato/`, que passaria a controlar aquela
   página e deixaria de usar o precache da V10 (o app de contrato ficaria sem
   offline). Sem o arquivo, o `register("./sw.js")` do bundle falha e é
   ignorado — quem serve a aba é o service worker da V10, com escopo `/`.
2. **Carregar sob demanda.** São 10 MB: carregar junto com a Ficha dobraria o
   tempo de abertura.
3. **O Contrato não fala `postMessage`.** Ignora o tema e não manda mensagem.
   Qualquer integração futura (ex.: receber a ficha) é pelo `sdk.ts` do
   projeto dele, **não** por armazenamento compartilhado.
4. **Credencial não entra no backup.** `vooalto_gemini_api_key_v1` está em
   `SKIP_KEYS`.
5. **Zerar dados inclui o contrato.** `vooalto_contrato_state_v2` cai no
   prefixo `vooalto_`, e o cache `vooalto-contratos-*` entra na lista de
   caches do Vooalto nos dois utilitários de limpeza (`zerar_dados.html`,
   `limpar_cache.html`).

### 6.4 Atualizar o motor de contratos

```bash
cd documento-contratual/web && npm run build      # gera o artefato novo
cd ../.. && python3 VERSAO_10_0/tools/atualizar_contrato.py
cd VERSAO_10_0 && npm run build                   # regera sw.js + ZIP
cd VERSAO_10_0 && npm test                        # teste_contrato_v10.js confirma
```

**Não edite manualmente** `documento-contratual/docs/`,
`documento-contratual/Abrir_Sistema_Vooalto.html` nem
`VERSAO_10_0/ATUALIZACAO_V10/criador_contrato/index.html`.

---

## PARTE 7 — SISTEMA: EXTENSÕES E FERRAMENTAS AVULSAS

### 7.1 DACE → etiqueta ZD220 (`criador_dace_zd220/`)

Conversor que pega uma ficha/arte **DACE** e gera a etiqueta para impressora
**ZD220** (ZPL). **Saiu do sistema principal** na V10.23: não há mais aba,
iframe ou rota no shell. Abra o `index.html` da pasta **diretamente**
(offline, pelo navegador) quando precisar. Uso de bibliotecas locais:
`assets/dace/` (JsBarcode, jsPDF, qrcode, zxing). Tem testes próprios na
suíte (`test_etiqueta_zebra_v10.js`, `test_etiqueta_retrato_v10.js`).

### 7.2 Etiqueta dos Correios → ZD220 (`criador_etiqueta_postagem/`)

Conversor de **etiqueta dos Correios** (PDF/imagem da etiqueta de postagem)
para ZD220. Mesma regra: **ferramenta avulsa**, aberta direto pelo
`index.html`, fora do shell. Testes: `test_etiqueta_postagem_v10.js`,
`test_etiqueta_postagem_multi_v10.js`. **A pasta também é servida na
publicação** (rota `postagem/` → `criador_etiqueta_postagem/` — ver PARTE 10).

### 7.3 Estúdio do mockup / Estúdio da Peça (`mockup/`)

Arquivos: `mockup/index.html`, `peca.js` (dados/modelo da peça),
`peca_editor.css`, `peca_editor.js` (editor) e `peca_render.js` (render
vetorial). É o **sistema de modificação da peça**: área onde as artes entram
(`#canvasOuter` dentro de `.col-dir`, canto inferior direito da folha 1),
com motor de camadas **igual desde a V7** (`layers[]` + `posEl`/`posElExtra`
+ `z`), régua, guias, painel de 4 abas (**Ajustes / Alinhar / Organizar /
Precisão**), modo ampliado, importação em lote, etc.

**Estrutura DOM exata:**

```
#canvasOuter
  .canvas-inner        camadas + .canvas-tb/.text-tb/.arr-tb/.shape-tb
    #mkeGuias          linhas de centro/terços/margem (não imprimem)
    #mkeSmartV/H       linha ciano do ímã durante o arraste
  .mke-rail            + imagem · ⤢ · 📐 · 🗂 · 🧲 · 🎛
  .mke-panel           4 abas: Ajustes / Alinhar / Organizar / Precisão
  .mke-studio-bar      só no modo ampliado
  .mke-badge           medida (%) e mm durante o arraste
```

**As 10 decisões que precisam ser mantidas (de `PLANO_V10.md` §8.1):**

1. **Nada disso pode imprimir.** Régua, painel, guias, menu e selo estão na
   lista `@media print` e na lista de `body.v4-preview-clean`. O modo ampliado
   (`#canvasOuter.mke-studio`, `position:fixed`) também é desfeito em
   `prepPrint`, `v7BaixarPDF` e na própria `@media print` — sem isso a arte
   sairia fora do papel.
2. **Atributos novos de camada são opcionais**: `name`, `hidden`, `locked`,
   `op`, `flipH`, `flipV`, `fit`. `serLayer()` só grava quando fogem do
   padrão, para o `.json` não engordar.
3. **Transformação em um lugar só:** `mkeTransform(l)` monta `rotate + scaleX
   + scaleY` e é chamada por `posEl`/`posElExtra`. O mesmo para
   `mkeAplicarVisual` (opacidade, oculto, cadeado, `object-fit`). **Nunca**
   escrever `style.transform` direto num render — o espelhamento some na
   impressão.
4. **Cadeado × proporção:** `l.prop` = manter proporção ao redimensionar (🔒
   da barra, Shift inverte); `l.locked` = não mover (cadeado da lista). Os dois
   existem e são diferentes.
5. **`mkeCtx()`** decide em qual página a ação cai: página extra ativa com
   seleção > seleção da folha 1 > primeira página com seleção > nada.
6. **Limite de arraste** (`mkeLimite`): a camada nunca sai inteira da área;
   fica sempre ~10% dentro (evitar "a imagem desapareceu").
7. **Importação em lote** (`mkeGradeLote` → `mkeLoteImagens`): com 2+ arquivos,
   geometry calculada antes de criar as camadas (2 fotos → 2 colunas; 3–4 →
   2×2; 5+ → 3 colunas), sempre dentro da área e sem sobreposição. Os dois
   caminhos de importação (`onCanvasFiles` da folha 1 e `onCanvasFilesPatched`
   que substitui o `onchange`, mais o das páginas extras) **precisam usar o
   mesmo encaixe**.
8. **Ferramentas por página** (`mkePaginaFoco` + `mkeMoverUI`): régua, painel,
   selo, barra do estúdio, guias e ímãs são **movidos** para a área da página
   em foco. São os mesmos elementos (um id só para cada) — **não existe estado
   duplicado**. Qualquer elemento novo do estúdio precisa entrar na lista do
   `mkeMoverUI`, senão fica preso na folha 1.
9. **Nada de novo no papel:** toda ferramenta do estúdio mora **fora** de
   `.folha`.
10. **Resolução:** `mkeQualidade()` compara os pixels reais da foto com os que
    ela precisaria para 300 dpi no tamanho impresso (a folha tem 210 mm de
    largura em 794 px → `MKE_MM_PX = 210/794`). O `⚠` da lista de camadas e
    a linha "Resolução da foto" da aba Precisão usam essa conta. O tamanho
    natural fica em `l._nw/_nh` e `MKE_PX[src]`, **nunca** em `serLayer`.

Leia também `VERSAO_10_0/PLANO_ESTUDIO_MOCKUP.md` (mapa completo + backlog).

### 7.4 Galeria de orientações (`orientacoes/`)

10 **modelos A4** com a logomarca Vooalto e fundo branco, com cinco lembretes
curtos (tecidos e prazos, aplicações e arte, tamanho das aplicações, grade de
tamanhos e babylook/tradicional). Abre pelo botão **Orientações** no app ou
pelo link **Ver modelos** na Ficha Técnica e no Orçamento. O **modelo 05 —
Passo a passo** vem selecionado. A inclusão é **independente em cada
documento** e começa **desligada**; toda exportação de pedido pergunta se a
página deve ser adicionada; a resposta vale só para aquela exportação. A
galeria também permite **comparar dois modelos** e **imprimir todos ou
apenas um** (navegador → Salvar como PDF). Código:
`assets/orientacoes.js`, `orientacoes-gallery.js/.css`; teste:
`test_orientacoes_v10.js`.

### 7.5 Galeria de menus (`menu_modelos/`)

Mostra as **mesmas 10 estruturas** montadas pelos mesmos blocos. Abre pelo
seletor do menu ou por
`VOOALTO_PREVIEW_HOME=menu_modelos python3 VERSAO_10_0/tools/servir_preview.py`.
Teste: `test_menu_modelos_v10.js`.

---

## PARTE 8 — SISTEMA: RECURSOS COMPARTILHADOS EM `assets/`

### 8.1 `cep.js` — endereço por CEP (V10.9)

Arquivo só, sem biblioteca externa, exposto como **`window.VooaltoCep`**.
Carregado pela **Ficha Técnica** e pelo **Recibo** (`<script
src="../assets/cep.js">`).

API exata:

```js
VooaltoCep.normalizar(v)          → '74000000'   (só dígitos, até 8)
VooaltoCep.formatar(v)            → '74000-000'
VooaltoCep.valido(v)              → true/false
VooaltoCep.buscar(v, opcoes?)     → Promise<{ok, dados|erro, mensagem, doCache}>
VooaltoCep.mesclarEndereco(atual, dados) → texto final do endereço
VooaltoCep.mesclarCidade(atual, dados)   → texto final da cidade
VooaltoCep.ligar(opcoes)          → conecta um campo de CEP a dois campos
```

**8 regras que não podem quebrar** (presas em `tests/test_cep_v10.js`):

1. **Dois provedores, um atrás do outro:** **BrasilAPI**
   (`https://brasilapi.com.br/api/cep/v1/{cep}`) e **ViaCEP**
   (`https://viacep.com.br/ws/{cep}/json/`). O CORS do ViaCEP não é garantido
   em todo cliente web — **nunca** depender de um só.
2. **Tempo limite** (7 s por provedor) e `AbortController`.
3. **Cache local** (`localStorage`, chave `vooalto_v10_cep_cache`, até **400**
   CEPs) — app offline-first; repetir um CEP é instantâneo e funciona sem
   internet.
4. **A mesclagem nunca apaga o que a pessoa escreveu:** campo vazio → o
   endereço inteiro; só número (`250`) → o logradouro entra na frente e o
   250 fica; já com logradouro → mantém e só acrescenta o bairro; outro
   endereço → não mexe. A comparação ignora acento, pontuação e caixa, e
   `GO` não casa dentro de `GOIÂNIA`.
5. **Erro nunca é exceção:** `invalido`, `nao-encontrado`, `rede`, `tempo`,
   `sem-rede` — cada um com mensagem e **sem apagar nada**.
6. O que o CEP preencheu **continua editável** (texto comum no campo).
7. **O `complemento` do provedor não é o complemento do cliente** — as
   bases públicas devolvem a *faixa* da rua ("de 612 a 1510 - lado par"),
   descartada por `complementoUtil()`; só entra complemento de verdade
   ("Bloco A", "Sala 12", "Apto 301").
8. **Trocar de CEP troca endereço e cidade, mas não o que a pessoa escreveu.**
   O módulo guarda os últimos preenchimentos (`cepPreenchidos`) e troca só a
   parte que corresponde ao CEP anterior.

**Onde está ligado:**

| Módulo | Campo do CEP | Preenche |
|---|---|---|
| Ficha Técnica | `dc_cep` (folha 1) | `dc_end`, `dc_cidade` |
| Ficha Técnica | `v4qCep` (Preenchimento rápido) | `v4qEnd`, `v4qCidade` |
| Recibo | `f-cep` (cliente) | `f-end`, `f-cidade` |

Na ficha, depois de preencher vem `sincTodasPaginas()` e `snapAplicar()`. No
recibo, os dois campos entram **juntos** no estado antes de redesenhar.

### 8.2 `imagem.js` — otimização de imagens

Motor de redução de imagem (`v7DownscaleDataURL`): fotos grandes são
redimensionadas/compactadas para caberem sem estourar cotas. Usado por todos
os módulos que aceitam imagem. **Nunca** persista imagem crua em
`localStorage`.

### 8.3 `zoom-folha.js`, `html2canvas.min.js`, `cropper.min.js`

Zoom só da folha A4; render PNG; recorte de imagens. `pdf/` = **pdf.js
3.11.174** (último carregado — ver PARTE 4.6). `ocr/` = **Tesseract**
(usado pelo **Contrato**, não pelo Recibo). `dace/` = bibliotecas dos
conversores avulsos.

### 8.4 `tema-v10.css` e `fonts.css`

`tema-v10.css` define as variáveis `--v10-*` dos **dois temas**. As variáveis
`--v8-*` **não existem mais**. Nada disso sai do navegador nem entra em dado
salvo. Fontes: Poppins woff2 locais + `fonts.css`.

---

## PARTE 9 — SISTEMA: NUVEM (SUPABASE) — NÚMERO DA FICHA E RASCUNHOS

### 9.1 Numeração na nuvem (`assets/nuvem.js` → `window.VooaltoNuvem`)

O número da ficha é uma **reserva única**, guardada no Supabase, válida para
todas as máquinas.

- **Onde:** tabelas + funções SQL em
  `supabase/migrations/20261103000100_vooalto_nuvem_numeros.sql`.
- **Uso na ficha:** bloco `numNuvem*` em `criador_ficha_tecnica/index.html`.
- **Teste:** `tests/test_nuvem_num_v10.js`.

**Configuração exata (`CFG` no `nuvem.js`):**

```js
var CFG = {
  url: 'https://eeurdquvrdmoyjgzgpac.supabase.co',
  anon: 'sb_publishable_...',   // chave PUBLICÁVEL (anon) — NUNCA service_role
  base: 3388,                    // NUVEM_BASE_NUMERO
  versao: ''                     // preenchida por configurar()
};
```

Chaves locais: `vooalto_nuvem_token_v1`, `vooalto_nuvem_estado_v1`,
`vooalto_nuvem_tentativas_v1`. O estado interno:
`{origem:'nuvem'|'local'|'cache', ultimo, total, donoBase, erro}`. Cada máquina
tem um **id próprio** (`maq-…`) e um **nome amigável** (usado no aviso "está
em uso em *Notebook da produção*").

**Regras:**
- numeração **parte de 3388** e só **anda para cima**;
- número **em uso** ou **em backup** de **outra máquina** é **recusado** — o
  app pede o próximo livre e avisa (nunca repete, nunca trava);
- reservar a mesma ficha de novo devolve o **mesmo** número (idempotente por
  `ficha_id`);
- sem internet a reserva é **local** e o lote sobe depois
  (`vooalto_registrar_lote`); o app **nunca fica sem número**.

**Funções SQL (todas `SECURITY DEFINER`, `EXECUTE` para `anon`):**

| Função | Para quê |
|---|---|
| `vooalto_reservar_numero(p_pedido, p_base, p_ficha, p_dispositivo…)` | reserva (ou sobe para o próximo livre) e devolve `{numero, ajustado, motivo, dono, status}` |
| `vooalto_proximo_livre(p_base)` | só consulta o próximo livre |
| `vooalto_verificar_numero(p_numero)` | diz se está ocupado, status e de quem |
| `vooalto_registrar_lote(p_numeros[], p_status…)` | sincroniza números reservados offline |
| `vooalto_registrar_dispositivo`, `vooalto_estado_nuvem`, … | identidade da máquina e diagnóstico |

As tabelas têm **RLS ligada e nenhuma política**: ninguém lê/escreve direto;
**só as funções**. A chave no app é a **publicável** — ela só executa as
funções `vooalto_*`. **Nunca** colocar `service_role` no app.

### 9.2 Rascunhos salvos na nuvem (`assets/rascunhos.js` → `window.VooaltoRascunhos`, V10.3)

Até a V10.2 os rascunhos **salvos** viviam só no navegador. Agora são
compartilhados na nuvem (tabela `vooalto_rascunhos`, migration
`20261105000100_vooalto_rascunhos_online.sql`).

**O trabalho EM ANDAMENTO (autosave da ficha/proposta aberta) NÃO entra**:
cada computador edita uma ficha diferente ao mesmo tempo; compartilhar esse
slot único faria um aparelho pisar no outro. Compartilha-se **só o que tem
registro próprio (botão Salvar)**.

- TODOS os aparelhos veem/editam os MESMOS rascunhos;
- salvar num aparelho aparece nos outros em segundos (polling);
- apagar num aparelho apaga nos outros;
- **conflito** (dois editando ao mesmo tempo) = a edição **mais recente vence**,
  e o aparelho que perde guarda uma **cópia de segurança local**;
- sem internet NADA trava: trabalho continua local e sincroniza sozinho.

API exata:

```js
VooaltoRascunhos.iniciarColecao({
  tipo: 'ficha_salva',                    // namespace na nuvem
  listar:  async () => [{chave, titulo, payload}...],
  aplicar: async ({chave, titulo, payload, dispositivo_nome}) => {},
  remover: async (chave) => {},
  aoMudar: () => {}                       // repintar a lista etc.
});
VooaltoRascunhos.agendar();               // força um ciclo em breve
VooaltoRascunhos.estado();                // {origem, erro, ultimoCiclo}
```

O **armazenamento local continua sendo a fonte de leitura dos módulos** — o
arquivo apenas **espelha** esse armazenamento na nuvem via RPC, com a mesma
credencial publicável e a mesma identidade de aparelho da nuvem de
numeração.

---

## PARTE 10 — SISTEMA: INFRA — PWA, BUILD, SERVIDORES E PUBLICAÇÃO

### 10.1 PWA e service worker (`build_v10_pwa.py`)

- `build_v10_pwa.py` calcula um **hash do conteúdo** dos arquivos do app e
  grava `sw.js` com `CACHE = 'vooalto-v10-<hash>'`. Mudou qualquer arquivo →
  muda o hash → o service worker novo substitui o cache antigo no `activate`.
- **`sw.js` não entra no próprio hash** (senão cada build geraria hash novo
  mesmo sem mudança). `server.js`, `server.py`, `.bat` e `README.txt` também
  ficam **fora**: são distribuição, não app instalado.
- O `activate` apaga caches com prefixo `vooalto-v10-` **e** os da V9/V8
  (`LEGACY_CACHE_PREFIXES = ['vooalto-v9-', 'vooalto-v8-']`) — todas usam o
  mesmo endereço. **Nunca** tocar em cache de outro aplicativo na mesma origem.
- **Precache em duas fases.** O bundle do Contrato tem ~10 MB; `cache.addAll()`
  é atômico — se ele estivesse no precache obrigatório e falhasse, a
  instalação inteira do SW cairia. Arquivos acima de **`LIMITE_PESADO` (2 MB)**
  vão para `PRECACHE_PESADOS` e entram **um a um**, depois do precache
  obrigatório (`cache.add().catch()`). Se falharem, o `fetch` do próprio SW
  cacheia na primeira visita.
- O cache é **cache-first só para a mesma origem**; dados do usuário **nunca**
  passam pelo service worker.
- `manifest.webmanifest`: identidade PWA. A **capa** para instalar é
  `entrar.html` (servida em `/site/home` — ver abaixo).
- O CI regenera `sw.js` e compara com o commitado; o arquivo é **reproduzível**
  (sem carimbo de data/hora) e o repositório fixa LF em texto via
  `.gitattributes` (com CRLF no checkout do Windows o hash mudaria).

**Rodar o build:**

```bash
cd VERSAO_10_0
npm install          # Node 20+ (jsdom é a única dependência)
npm run build        # regenera sw.js e o VOOALTO_V10_PWA.zip
```

`sw.js` e o ZIP são **gerados, não editados à mão**.

### 10.2 Servidor local (`server.js` / `server.py`)

- Serve a pasta em **`127.0.0.1:4800`** — **de propósito só aceita conexão do
  próprio computador** (bind local).
- Recusa `Host` que não seja `localhost`/`127.0.0.1`/`::1` (**DNS rebinding**).
- Resolve o caminho **dentro** da pasta: `..` e `%00` dão 404/400.
- Só `GET`/`HEAD`; o resto dá 405.
- `/__vooalto_health` responde `{app:'vooalto-v10', version:'10.27.1'}` (lido
  de `version.json`) — é o que permite ao `.bat` saber se já existe um Vooalto
  rodando naquela porta. Se quem estiver na porta for **outra versão** (`app`
  começando com `vooalto-v`), o servidor diz isso e manda **fechar a janela
  antiga**, em vez de acusar "porta ocupada por outro processo".
- **`tools/servir_preview.py`** é **outra coisa**: serve em **`0.0.0.0:8080`**
  para preview no navegador, com `Cache-Control: no-store`. **Não** é o
  servidor do app. Variables: `VOOALTO_PREVIEW_HOME=orientacoes` (ou
  `menu_modelos`) mostra a galeria direto na prévia.

**Rodar o app (uso normal):** dois cliques em
`instalar_e_abrir_V10.bat` dentro de `ATUALIZACAO_V10/` (Node **ou** Python
3.10+; Node tem preferência).

### 10.3 Publicação no Supabase (Edge Function `site`)

- Fonte: `supabase/functions/site/index.ts` (+ `README.md`).
- Endereço público:
  - `https://eeurdquvrdmoyjgzgpac.supabase.co/functions/v1/site/` →
    `index.html` (o app);
  - `/site/home` → capa de entrada (`entrar.html`);
  - `/site/<arquivo>` → qualquer arquivo do app; `/site/postagem/` →
    criador_etiqueta_postagem.
- Lê os arquivos de **duas fontes**: bucket `app` (Storage, hoje vazio —
  upload exige chave `service_role` via
  `node VERSAO_10_0/tools/publicar_supabase.mjs`) e **GitHub `main`** — que é
  o caminho em uso: **`git push` na `main` publica**.
- Cabeçalho `x-vooalto-origem` diz a fonte (`storage`, `github`, `shell`).
- **Duas armadilhas do gateway (medidas, não supostas):**
  | Situação | Efeito | Contorno |
  |---|---|---|
  | `content-type: text/html` minúsculo | gateway troca por `text/plain` | envia `Text/HTML; charset=utf-8` |
  | URL terminada em `.html` | gateway força `text/plain` pela extensão | capa servida em caminho **sem** extensão (`/site/home`) |

  JS, CSS, JSON e `manifest.webmanifest` passam intactos;
  `service-worker-allowed` sai preso a `/functions/v1/site/`.

**Como conferir sem navegador:**

```sql
select net.http_get(url := 'https://eeurdquvrdmoyjgzgpac.supabase.co/functions/v1/site/');
select status_code, headers::jsonb->>'content-type', headers::jsonb->>'x-vooalto-origem'
  from net._http_response order by id desc limit 1;
```

### 10.4 Utilitários de limpeza

- **`limpar_cache.html`**: apaga **só o cache do service worker** (re-registra
  o SW vazio).
- **`zerar_dados.html`**: apaga os dados, com **duas confirmações**. O
  prefixo limpo inclui `vooalto_` e os caches `vooalto-contratos-*`.

---

## PARTE 11 — TESTES E QUALIDADE

```bash
cd VERSAO_10_0
npm install
npm test              # suíte JS (jsdom) — 32 suítes
npm run test:python   # 15 testes (build + contrato + identidade + servidor)
npm run build         # regenera sw.js e o ZIP
```

- Cada suíte roda **isolada**; erro de página conta como falha.
- Módulos carregados em **jsdom** com `runScripts: 'dangerously'` e stubs de
  `matchMedia`, `ResizeObserver`, `canvas`, `print`.
- O IndexedDB é simulado por `tests/_fake_idb.js` (dispara callbacks em
  `setTimeout` como o IndexedDB de verdade) — permite testar o caminho
  assíncrono de salvar/abrir/excluir.
- **Testes que travam decisões desta versão:** `/principal_dashboard/` tem
  que dar 404; não pode existir `script[src*="pdf"]` (no shell); não pode
  haver `ficha-popup`; o seletor de tema tem que ter **exatamente 2 opções**.

Suítes por área (nome → o que cobre):

| Suíte | Cobertura |
|---|---|
| `test_shell_v10.js` | shell: tabs, postMessage, tema, backup |
| `test_ficha_v10.js`, `test_espelho_p1_v10.js`, `test_pagina_nova_v10.js`, `test_faixa_paginas_v10.js` | Ficha Técnica, espelho, páginas |
| `test_menu_layouts_v10.js`, `test_menu_modelos_v10.js` | menus laterais (10 layouts) |
| `test_minhas_fichas_v10.js`, `test_rascunhos_online_v10.js`, `test_nuvem_num_v10.js` | Minhas fichas, rascunhos na nuvem, numeração |
| `test_orc_v10.js`, `test_orc_*` | Orçamento (sinal, imagens, sugestões, moeda) |
| `test_recibo_*` | Recibo (manual, PDF, OCR, gerar, nome de arquivo) |
| `test_contrato_v10.js` | cópia corrigida do motor de contratos |
| `test_mockup_v10.js`, `test_mockup_atalhos_v10.js`, `test_peca_v10.js` | estúdio do mockup |
| `test_cep_v10.js`, `test_endereco_rapido_v10.js` | CEP |
| `test_etiqueta_*` | conversores avulsos (ZD220, postagem) |
| `test_orientacoes_v10.js` | galeria de orientações |
| `test_temas_v10.js`, `test_pwa_infra_v10.js`, `test_build_v10.py`, `test_server_v10.py`, `test_server_v10.js`, `test_site_publicado_v10.js` | temas, PWA/build, servidor, publicação |
| `test_backup_e_tamanhos_v10.js`, `test_backup_por_cliente_v10.js` | backup |
| `test_melhorias_v10.js`, `test_ux_v10.js`, `test_perf_v10.js`, `test_canva_v10.js`, `test_texto_rico_v10.js`, `test_mensagem_cliente_v10.js`, `test_zoom_pdf_dedupe_v10.js`, `test_imagem_otimizada_v10.js` | melhorias, UX, perf, texto rico |

---

## PARTE 12 — TODAS AS CHAVES DE DADOS (mapa definitivo)

Três camadas, do mais frágil ao mais durável. **As chaves não mudaram de
nome na V10** (inclusive as que carregam `v8`/`v7`) — renomear = perder dado.

### localStorage

| Camada | Chave | Conteúdo |
|---|---|---|
| Rascunho vivo | `vooalto_v7_ficha_ativa` | a ficha em edição (chave não renomeada: faz a ficha da V7 continuar abrindo) |
| Rascunho vivo | `vooalto_orcamento_autosave` | o orçamento em edição |
| Rascunho vivo | `vooalto_orcamento_autosave_hora` | hora do último autosave do orçamento |
| Índice Minhas fichas | `vooalto_ficha_rascunhos_v4_meta` | `[{id,name,date,num}]` — só o que a lista mostra |
| Preferências | `vooalto_tema`, `vooalto_theme_v5` (leitura), `vooalto_tour_v8`, `va3_*`, `va4_*` | tema, tour, números, cores, posição de barras |
| Rascunhos da Ficha | `vooalto_v8_rascunho_meta`, `vooalto_v8_rascunho_anterior` | "anterior" para restaurar + índice do cartão de rascunho |
| Último backup | `vooalto_ultimo_backup_v8` | data do último backup exportado |
| Estado do Contrato | `vooalto_contrato_state_v2` | dados do último contrato montado (entra no backup e na mesclagem) |
| Credencial (não exportada) | `vooalto_gemini_api_key_v1` | chave opcional da leitura por IA do Contrato — **em `SKIP_KEYS`: nunca entra no `.json` de backup** |
| Recibos salvos | `vooalto_recibos_v1` | lista de recibos (cliente, ficha, itens, valores, saldo) — alimenta "já recebido" |
| Recibo: numeração | `vooalto_recibo_numero_v1` | último número emitido (avança ao salvar) |
| Recibo: rascunho | `vooalto_recibo_autosave_v1` | o recibo em edição |
| Recibo: cabeçalho | `vooalto_recibo_empresa_v1` | telefone, CNPJ e endereço que saem na folha |
| Orçamento | `vooalto_orc_sugestoes_v1` | opções salvas (Modelo/Tecido/Descrição) — entra no backup |
| CEP | `vooalto_v10_cep_cache` | cache de CEPs (até 400) |
| Nuvem | `vooalto_nuvem_token_v1`, `vooalto_nuvem_estado_v1`, `vooalto_nuvem_tentativas_v1` | token/estado/tentativas da nuvem de numeração |
| Menu lateral | `vooalto_menu_lateral_layout` (grava), `vooalto_menu_lateral_modelo` (leitura legada) | layout do menu da Ficha |

### IndexedDB

- **`vooalto_ficha_rascunhos_db_v4`** / store **`drafts`** → `id → dados
  completos` das fichas salvas (com imagens base64). **Por que os dados no
  IndexedDB e o índice no localStorage:** as fichas têm imagens e estouram a
  cota (~5 MB); o índice cabe em KB e pode ser lido síncrono.

### Formatos de backup (compatibilidade)

- `vooalto_backup_v9` (**lê** `_v8` e `_v7`) — backup antigo continua abrindo.
- `vooalto_orcamento_v9` (**lê** `_v8` e `_v7`) — `.json` do orçamento.
- A **única cópia que sai do navegador** é o `.json` exportado.

---

## PARTE 13 — O QUE DELIBERADAMENTE NÃO FAZER

1. **Não reintroduzir uma etapa entre criar e usar a ficha.** Foi o que a
   Catalogação era, e é o motivo do corte. (Hoje não existem mensagens de
   negócio entre módulos — a V7 tinha quatro e todas serviam à Catalogação.)
2. **Não guardar imagem em `localStorage`.** Estoura a cota e trava a
   interface (é por isso que existe `v7DownscaleDataURL` e o IndexedDB).
3. **Não adicionar um terceiro tema.** O pedido é claro/escuro; o código de
   conversão das paletas antigas é compatibilidade, não um convite.
4. **Não mover o `sw.js` para fora do build.** O hash de conteúdo é o que faz
   a atualização chegar sozinha no navegador de quem já usa.
5. **Não renomear chaves/ids/funções internas** (regra de ouro da Parte 0).
6. **Não editar manualmente** `criador_contrato/index.html` (e os artefatos do
   motor em `documento-contratual/`); use `tools/atualizar_contrato.py`.
7. **Não depender de um só provedor no CEP** (dois, um atrás do outro).
8. **Não compartilhar o autosave na nuvem** (só rascunhos com registro próprio
   — botão Salvar).
9. **Não embarcar o `sw.js` do motor de contratos** e não enviar a chave
   Gemini no backup.

---

## PARTE 14 — DIRETRIZES DE TRABALHO (como deve se comportar quem executa este prompt)

1. **Antes de qualquer mudança:** identifique **qual sistema** (Partes 1–10)
   ela afeta. Mudança de menu lateral → PARTE 5. Mudança de documento → a
   PARTE do módulo. Mudança de nuvem/infra → Partes 9–10.
2. **Sempre que tocar no app:** rode `npm run build` em `VERSAO_10_0/` e
   `npm test` (e `npm run test:python` se tocou em build/servidor/contrato).
   O CI falha se `sw.js` estiver fora de sincronia.
3. **Sempre que adicionar um campo à Ficha:** CAMPOS_INPUT,
   CAMPOS_INPUT_SAVE, espelhamento da folha 1, autosave,
   `capturarFichaParaJSON()` — os cinco pontos juntos.
4. **Sempre que adicionar um layout de menu:** use os blocos existentes,
   preserve todos os ids reais, garanta ≥4 descrições, coloque a regra CSS em
   `[data-menu="novo"]` com variáveis `--v10-*`, e entra na `ORDEM`.
5. **Para dados novos:** siga o padrão de chave `vooalto_*` + versão; se for
   prefência do usuário, entra no backup (exceto credenciais — `SKIP_KEYS`).
6. **Para integração entre módulos:** `postMessage` novo, não armazenamento
   compartilhado (exceto o padrão de espelhamento na nuvem, que é infra).
7. **Documente a decisão** no `CHANGELOG_V10.md` com a causa da correção, e
   atualize `PLANO_V10.md` quando mudar a arquitetura.
8. **Conservação:** se a mudança exige renomear algo interno, prefira adicionar
   e fazer leitura dupla; nunca remover a chave antiga de uma vez.
9. **A folha A4 é intocável por temas:** nada dentro da `.folha` recebe regra
   de tema escuro. O papel sai branco nos dois temas.
10. **Teste o caminho offline:** o app deve funcionar sem internet (numeração
    local, rascunhos locais, CEP do cache). Qualquer feature nova deve
    degradar com elegância, nunca travar.

---

*Prompt de arquitetura VOOALTO V10 — baseado no código em
`yuuv1/VOOALTO-APLICATIVO` (branch `arena/fc091d36-vooalto-aplicativo`, base
`4e913b42`). Versão do app: 10.27.1 (`version.json`).*
