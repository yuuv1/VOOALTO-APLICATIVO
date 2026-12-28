/* ═══════════════════════════════════════════════════════════════════════
   V10.27 — LAYOUTS DO MENU LATERAL (Ficha Técnica)
   ═══════════════════════════════════════════════════════════════════════
   O menu da Ficha Técnica deixa de ser um HTML fixo e passa a ser
   MONTADO a partir de blocos (Começar, Orientações, Rascunho, Minhas
   fichas, Ajustes + rodapé de ações). Cada LAYOUT é uma estrutura
   diferente desses mesmos blocos — não é só pintura: muda a ordem, o
   agrupamento, a hierarquia, os textos de ajuda e o rodapé.

   • As 10 estruturas ficam em VooaltoMenuLayouts.MENUS.
   • Dentro do app, o botão 🎨 do menu abre o seletor e APLICA na hora
     (persistido em vooalto_menu_lateral_layout).
   • A galeria menu_modelos/ usa estes MESMOS blocos para as prévias.
   • Todos os ids reais (#v8FichasList, #v8DraftBox, #cfgProxNum…) são
     preservados em TODOS os layouts — nada de função quebra. No modo
     AMOSTRA (prévias) os ids são trocados por data-amostra para não
     duplicar elementos na página.

   Contrato dos placeholders (preenchidos por quem chama construir()):
     %%ORIENTACOES%%  nó vivo do controle de orientações (no app) ou mock
     %%DRAFT_BOX%%    outerHTML de #v8DraftBox com o estado atual
     %%FICHAS_LIST%%  innerHTML de #v8FichasList
     %%FICHAS_BUSCA%% valor atual da busca
     %%NUVEM_BOX%%    innerHTML de #numNuvemBox
     %%PROXNUM%%      valor de #cfgProxNum
     %%PASTA_INFO%%   outerHTML de #pastaInfo
     %%READINESS%%    texto do chip de prontidão
     %%READINESS_CL%% classes do chip de prontidão
     %%UNDODIS%% / %%REDODIS%%  'disabled' ou ''
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.VooaltoMenuLayouts) return;

  var KEY = 'vooalto_menu_lateral_layout';
  var KEY_LEGADO = 'vooalto_menu_lateral_modelo';

  /* ── ícones (SVG inline, sem depender dos <symbol> da página) ── */
  var P = {
    bolt: '<path d="M13 2 4.5 13.5H11L9.8 22 19.5 10H13z"/>',
    fileplus: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 12v6M9 15h6"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    folderopen: '<path d="m2 10 3-7h14l3 7"/><path d="M2 10h20v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 8 5-5 5 5M12 3v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
    redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 15-6.7L21 13"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    pen: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>'
  };
  function ic(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>'; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }

  /* ── dados de amostra (prévias) ── */
  var AMOSTRA = {
    fichas: [
      { nome: 'EDPAR PARAFUSOS & FERRAMEN…', det: 'Nº 5452 · 15/12/2026 17:17', aberta: true },
      { nome: 'EDPAR', det: '15/12/2026 16:40' }
    ],
    busca: 'ed',
    proxnum: '5453',
    readiness: 'verificando…',
    readiness_cl: 'ficha-readiness'
  };

  /* ═══════════════ BLOCOS ═══════════════ */

  /* Seção com título + descrição + conteúdo */
  function secao(titulo, desc, conteudo, extra) {
    return '<div class="sb-section"' + (extra || '') + '>' +
      '<div class="sb-section-title">' + titulo + '</div>' +
      (desc ? '<div class="sb-section-desc">' + desc + '</div>' : '') +
      conteudo + '</div>';
  }

  /* Botão de linha do menu (classes reais). o = {icon,cls,label,sub,onclick,title,emoji} */
  function btn(o) {
    return '<button type="button" class="sb-btn ' + (o.cls || '') + '"' +
      (o.onclick ? ' onclick="' + o.onclick + '"' : '') +
      (o.title || o.sub ? ' title="' + esc((o.title || o.label) + (o.sub ? ' — ' + o.sub : '')) + '"' : '') + '>' +
      '<span class="sb-btn-icon">' + (o.emoji ? '<span style="font-size:13px;line-height:1">' + o.emoji + '</span>' : ic(o.icon)) + '</span>' +
      '<span class="sb-btn-label">' + o.label +
      (o.sub ? '<span class="sb-sub">' + o.sub + '</span>' : '') +
      '</span>' +
      (o.badge ? '<span class="sb-badge-v13">' + o.badge + '</span>' : '') +
      '</button>';
  }

  /* Passo numerado (layout fluxo). A descrição usa a classe real
     .sb-section-desc também (a suíte exige ≥4 descrições por layout). */
  function passo(n, titulo, desc, conteudo, done) {
    return '<div class="sb-passo' + (done ? ' feito' : '') + '">' +
      '<span class="sb-passo-n">' + n + '</span>' +
      '<div class="sb-passo-corpo">' +
      '<div class="sb-passo-tit">' + titulo + '</div>' +
      (desc ? '<div class="sb-passo-desc sb-section-desc">' + desc + '</div>' : '') +
      conteudo +
      '</div></div>';
  }

  /* Controle de orientações: no app é o NÓ VIVO (slot); na amostra, mock */
  function orientacoes(amostra) {
    if (amostra) {
      return '<div class="sb-orient-mock"><label><input type="checkbox" checked> Incluir orientações no PDF</label>' +
        '<div class="sb-orient-row"><span>Modelo 05 · Passo a passo</span><a>Ver modelos ↗</a></div>' +
        '<div class="sb-orient-pos"><span>Posição</span><b>1ª página</b><b class="on">Última página</b></div></div>';
    }
    return '<div data-slot="orientacoes"></div>';
  }

  /* Caixa de rascunho: no app, o outerHTML capturado (estado real);
     na amostra, uma cópia estática com ids trocados depois. */
  function rascunho(amostra) {
    if (amostra) {
      return '<div class="sb-draft" data-amostra="v8DraftBox">' +
        '<div class="v7-save-chip salvo">Rascunho guardado às 09:35</div>' +
        '<div class="sb-draft-note">Se fechar a aba, ela volta sozinha ao abrir de novo.</div>' +
        '<div class="sb-draft-actions">' +
        '<button type="button" class="sb-draft-btn">Restaurar</button>' +
        '<button type="button" class="sb-draft-btn ghost">Descartar</button>' +
        '<button type="button" class="sb-draft-btn ghost">💾 Backup</button>' +
        '</div></div>';
    }
    return '%%DRAFT_BOX%%';
  }

  /* Bloco Minhas fichas: busca + lista + exportar/importar */
  function fichas(o) {
    var amostra = o && o.amostra;
    var busca = '<div class="sb-busca">' + ic('search') +
      '<input type="search" placeholder="Buscar por cliente ou nº" value="' + (amostra ? AMOSTRA.busca : '%%FICHAS_BUSCA%%') + '"' + (amostra ? '' : ' id="v8FichaBusca"') + ' oninput="v8BuscaFicha()" title="Filtra a lista de backups pelo nome do cliente ou pelo número do pedido">' +
      '<button type="button"' + (amostra ? '' : ' onclick="v8LimparBuscaFicha()"') + ' title="Limpar a busca">✕</button></div>';
    var lista = amostra
      ? AMOSTRA.fichas.map(function (f) {
        return '<div class="sb-ficha' + (f.aberta ? ' aberta' : '') + '"><div class="sb-ficha-txt"><b>' + esc(f.nome) + '</b><small>' + esc(f.det) + '</small></div>' +
          '<div class="sb-ficha-act"><button>' + ic('pen') + '</button><button>⧉</button><button class="del">' + ic('x') + '</button></div></div>';
      }).join('')
      : '%%FICHAS_LIST%%';
    var conteudo = busca + '<div' + (amostra ? ' data-amostra="v8FichasList"' : ' id="v8FichasList"') + '>' + lista + '</div>' +
      '<div class="sb-divider"></div>' +
      '<button class="sb-btn sb-btn-exportar"' + (amostra ? '' : ' id="btnExportarTudoFicha"') + ' onclick="exportarBackupCompletoV8()" title="Baixar um único arquivo .json com TODAS as fichas salvas, imagens, rascunhos em andamento e orçamentos">' +
      '<span class="sb-btn-icon">' + ic('save') + '</span><span class="sb-btn-label">Exportar tudo (com rascunhos)</span></button>' +
      '<div class="sb-pair">' +
      '<button class="sb-btn"' + (amostra ? '' : ' id="btnImportarBackupFicha"') + ' onclick="$(\'fichaJsonInput\').click()" title="Importar backup completo (.json) ou uma ficha técnica individual (.json)">' +
      '<span class="sb-btn-icon">' + ic('folderopen') + '</span><span class="sb-btn-label">Importar backup (.json)</span></button>' +
      '<button class="sb-btn" onclick="exportarFichaJSON()" title="Baixar apenas esta ficha aberta em .json">' +
      '<span class="sb-btn-icon">' + ic('upload') + '</span><span class="sb-btn-label">Exportar só esta ficha</span></button>' +
      '</div>';
    return conteudo;
  }

  /* Bloco Ajustes: nº da próxima ficha + nuvem + pasta */
  function ajustes(o) {
    var amostra = o && o.amostra;
    var nuvem = amostra
      ? '<div class="nuvem-conta" data-amostra="numNuvemBox"><div class="rot">Fichas já produzidas</div><div class="val">54</div><div class="sub">número salvo na nuvem · avança sozinho</div></div>'
      : '%%NUVEM_BOX%%';
    return '<div class="sb-field"><span class="sb-field-label">Nº próxima ficha</span>' +
      '<input type="number" min="1" max="99999"' + (amostra ? ' value="' + AMOSTRA.proxnum + '" data-amostra="cfgProxNum"' : ' id="cfgProxNum" value="%%PROXNUM%%"') + ' onchange="definirNumeroFicha(this.value)"></div>' +
      '<div class="sb-hint">Avança sozinho a cada ficha nova.</div>' +
      '<div' + (amostra ? ' data-amostra="numNuvemWrap"' : ' id="numNuvemBox"') + '>' + nuvem + '</div>' +
      '<button class="sb-btn" onclick="escolherPastaPadrao()" title="Escolher a pasta padrão para salvar os arquivos">' +
      '<span class="sb-btn-icon">' + ic('folder') + '</span><span class="sb-btn-label"' + (amostra ? '' : ' id="lblPastaPadrao"') + '>Escolher pasta padrão</span></button>' +
      (amostra ? '<div class="sb-hint" data-amostra="pastaInfo"></div>' : '%%PASTA_INFO%%');
  }

  /* ═══════════════ RODAPÉ ═══════════════ */
  function fIcons(o) {
    var amostra = o && o.amostra;
    return '<div class="sb-top-actions">' +
      '<button id="btnUndo" class="sb-iconbtn" onclick="undo()" %%UNDODIS%% title="Desfazer (Ctrl+Z)">' + ic('undo') + '</button>' +
      '<button id="btnRedo" class="sb-iconbtn" onclick="redo()" %%REDODIS%% title="Refazer (Ctrl+Y)">' + ic('redo') + '</button>' +
      '<button class="sb-iconbtn" onclick="abrirAjudaFicha()" title="Ajuda da Ficha Técnica">' + ic('help') + '</button>' +
      '</div>';
  }
  function fSalvar(o) {
    var amostra = o && o.amostra;
    return '<button class="sb-save" onclick="v8SalvarFicha()" title="Salvar o backup deste cliente em Minhas fichas — o mesmo cliente atualiza o backup; outro cliente cria um novo">' +
      ic('save') + '<span class="sb-save-label">Salvar ficha</span>' +
      '<span class="' + (amostra ? AMOSTRA.readiness_cl : 'ficha-readiness %%READINESS_CL%%') + '"' + (amostra ? '' : ' id="fichaReadiness"') + '>' + (amostra ? AMOSTRA.readiness : '%%READINESS%%') + '</span></button>';
  }
  function fBaixar() {
    return '<button class="sb-footer-btn sb-pdf" onclick="abrirV7Download()" title="Baixar em PDF (escolher as páginas)">' + ic('download') + '<span>Baixar (escolher páginas)</span></button>';
  }
  function fExportRow() {
    return '<div class="sb-export-row">' +
      '<button class="sb-footer-btn sb-export-half" onclick="exportarPDF()" title="Imprimir ou salvar em PDF pelo navegador (Ctrl+P)">' + ic('print') + '<span>PDF</span></button>' +
      '<button class="sb-footer-btn sb-export-half" onclick="exportarPNG()" title="Baixar a página atual como imagem (PNG)">' + ic('camera') + '<span>PNG</span></button>' +
      '</div>';
  }
  function fRecibo() {
    return '<button class="sb-footer-btn sb-recibo" onclick="abrirReciboDaFicha()" title="Gerar o recibo de pagamento (total ou parcial) com os dados desta ficha"><span style="font-size:13px;line-height:1">🧾</span><span>Gerar recibo</span></button>';
  }
  function fMsg() {
    return '<button class="sb-footer-btn sb-msg" onclick="abrirMensagemCliente()" title="Gerar uma mensagem de WhatsApp com o resumo desta ficha">' + ic('copy') + '<span>Copiar mensagem</span></button>';
  }
  function fVers() { return '<div class="sb-version">VOOALTO UNIFORMES · V9</div>'; }

  /* ═══════════════ OS 10 LAYOUTS ═══════════════ */
  var MENUS = {

    /* 01 · FLUXO — passos numerados na ordem do trabalho */
    fluxo: {
      num: '01', nome: 'Fluxo guiado', largura: 296,
      tag: 'passo a passo · didático',
      desc: 'O menu conta a ordem do trabalho em passos numerados: preencher, conferir, guardar e entregar. O rodapé vira duas fileiras com rótulos (Entregar / Cobrar).',
      build: function (a) {
        var scroll =
          secao('Ficha em 4 passos', 'Siga de cima pra baixo — cada passo termina antes do próximo começar.',
            passo(1, 'Preencher', 'Num clique ou na mão.', btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', sub: 'Cliente, modelos, grade e cores de uma vez', onclick: 'abrirPreenchimentoRapido()' }) + btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', sub: 'Começa outra em branco (o nº avança)', onclick: 'novaFicha()' }), true) +
            passo(2, 'Conferir', 'Página extra de lembretes para o cliente (opcional).', orientacoes(a)) +
            passo(3, 'Guardar', 'O rascunho se salva sozinho enquanto você digita.', rascunho(a))) +
          secao('Minhas fichas <span class="sb-badge-v13">1 por cliente</span>', 'O mesmo nome atualiza, outro nome cria outro.', fichas({ amostra: a })) +
          secao('Ajustes', 'Número da próxima ficha e pasta de exportação.', ajustes({ amostra: a }));
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) +
          '<div class="sb-grupo-lbl">Entregar</div>' + fBaixar() + fExportRow() +
          '<div class="sb-grupo-lbl">Cobrar</div>' + fRecibo() + fMsg() + fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 02 · CLÁSSICO — a estrutura de hoje (retorno seguro) */
    classico: {
      num: '02', nome: 'Clássico (atual)', largura: 296,
      tag: 'a estrutura de hoje',
      desc: 'A estrutura atual do menu: Ficha, Rascunho, Minhas fichas e Ajustes, com o rodapé de sempre. Escolha ela para voltar ao formato de antes.',
      build: function (a) {
        var scroll =
          secao('Ficha', 'Comece do zero ou preencha os dados principais num clique',
            btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', onclick: 'abrirPreenchimentoRapido()', title: 'Preenche cliente, CPF, endereço, modelos, grade, cores, medidas e aviso de uma vez só' }) +
            btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', onclick: 'novaFicha()', title: 'Limpa tudo e começa uma ficha nova (o número avança)' })) +
          orientacoes(a) +
          secao('Rascunho', 'Enquanto você digita, a ficha é guardada sozinha neste navegador', rascunho(a)) +
          secao('Minhas fichas <span class="sb-badge-v13" title="Cada backup é identificado pelo nome do cliente">1 por cliente</span>',
            'Um backup por <b>cliente</b>: o mesmo nome atualiza, outro nome cria outro — o nº do pedido pode repetir',
            fichas({ amostra: a })) +
          secao('Ajustes', 'Número da próxima ficha e pasta de exportação', ajustes({ amostra: a }));
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) + fBaixar() + fExportRow() + fRecibo() + fMsg() + fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 03 · STATUS — painel de situação com grade de ações */
    status: {
      num: '03', nome: 'Painel de status', largura: 296,
      tag: 'tudo à vista · grade 2×2',
      desc: 'Abre mostrando a hora do rascunho em destaque e as ações de saída em botões grandes de 2×2. Minhas fichas vem logo abaixo; Ajustes fica recolhido.',
      build: function (a) {
        var scroll =
          secao('Situação', 'Hora do último rascunho — se fechar a aba, a ficha volta sozinha.',
            '<div class="sb-hero">' + rascunho(a) + '</div>') +
          secao('Ações rápidas', 'As duas ações que abrem o trabalho.',
            btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', onclick: 'abrirPreenchimentoRapido()' }) +
            btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', onclick: 'novaFicha()' })) +
          orientacoes(a) +
          secao('Minhas fichas <span class="sb-badge-v13">1 por cliente</span>', 'O mesmo nome atualiza, outro nome cria outro.', fichas({ amostra: a })) +
          secao('Preferências', 'Número da próxima ficha, nuvem e pasta de exportação — recolhidos.',
            '<details class="sb-mais"><summary>Mostrar ajustes</summary>' + ajustes({ amostra: a }) + '</details>');
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) + fBaixar() +
          '<div class="sb-grade4">' +
          '<button type="button" class="sb-Grade" onclick="exportarPNG()" title="Baixar a página atual (PNG)">' + ic('camera') + '<span>PNG</span></button>' +
          '<button type="button" class="sb-Grade" onclick="exportarPDF()" title="Imprimir ou salvar em PDF pelo navegador (Ctrl+P)">' + ic('print') + '<span>PDF</span></button>' +
          '<button type="button" class="sb-Grade sb-Grade-recibo sb-recibo" onclick="abrirReciboDaFicha()" title="Recibo de pagamento (total ou parcial)">🧾 <span>Recibo</span></button>' +
          '<button type="button" class="sb-Grade sb-Grade-msg sb-msg" onclick="abrirMensagemCliente()" title="Mensagem de WhatsApp com o resumo">' + ic('copy') + '<span>Mensagem</span></button>' +
          '</div>' + fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 04 · ABAS — 3 abas curtas */
    abas: {
      num: '04', nome: 'Abas curtas', largura: 296,
      tag: '3 abas · sem rolagem longa',
      desc: 'O conteúdo se divide em 3 abas — Ações, Fichas e Ajustes — cada uma com pouca coisa. O rodapé de ações fica sempre visível em qualquer aba. (As abas funcionam de verdade.)',
      build: function (a) {
        var scroll =
          '<div class="sb-tabs" data-sb-tabs>' +
          '<button type="button" class="sb-tab on" data-i="1">Ações</button>' +
          '<button type="button" class="sb-tab" data-i="2">Fichas</button>' +
          '<button type="button" class="sb-tab" data-i="3">Ajustes</button></div>' +
          '<div class="sb-pane on" data-i="1">' +
          secao('Ações', 'Comece do zero ou preencha num clique',
            btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', onclick: 'abrirPreenchimentoRapido()' }) +
            btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', onclick: 'novaFicha()' })) +
          orientacoes(a) +
          secao('Rascunho', 'Enquanto você digita, a ficha é guardada sozinha neste navegador', rascunho(a)) +
          '</div>' +
          '<div class="sb-pane" data-i="2">' +
          secao('Minhas fichas <span class="sb-badge-v13">1 por cliente</span>', 'Um backup por cliente: o mesmo nome atualiza, outro nome cria outro', fichas({ amostra: a })) +
          '</div>' +
          '<div class="sb-pane" data-i="3">' +
          secao('Ajustes', 'Número da próxima ficha e pasta de exportação', ajustes({ amostra: a })) +
          '</div>';
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) + fBaixar() + fExportRow() + fRecibo() + fMsg() + fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 05 · COMPACTA — densa, tudo numa tela */
    compacta: {
      num: '05', nome: 'Compacta densa', largura: 296,
      tag: 'tudo numa tela · sem enrolação',
      desc: 'Espaçamentos enxutos e linhas de um só andar: quase nada de rolagem. O rodapé vira uma grade 2×3 com as ações de saída.',
      build: function (a) {
        var scroll =
          secao('Ficha', 'Preencha num clique ou comece do zero.',
            btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', onclick: 'abrirPreenchimentoRapido()' }) +
            btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', onclick: 'novaFicha()' })) +
          orientacoes(a) +
          secao('Andamento', 'O rascunho se salva sozinho — restaure ou descarte aqui.', rascunho(a)) +
          secao('Minhas fichas', 'Um backup por cliente — o mesmo nome atualiza.', fichas({ amostra: a })) +
          secao('Ajustes', 'Nº da próxima ficha e pasta.', ajustes({ amostra: a }));
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) +
          '<div class="sb-foot-grid">' + fBaixar() + fExportRow() + fRecibo() + fMsg() + '</div>' + fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 06 · ASSISTENTE — conversa amigável */
    assistente: {
      num: '06', nome: 'Assistente', largura: 296,
      tag: 'conversa · letra maior',
      desc: 'O menu fala com você: “Vamos começar?”, “Fica guardado 💾”. Letra maior, cantos redondos e uma barra de progresso dos dados da ficha.',
      build: function (a) {
        var scroll =
          secao('Vamos começar?', 'Preencha num clique ou na mão — a ficha salva sozinha.',
            '<div class="sb-progresso"><span>📖</span><span>Dados da ficha</span><div class="sb-progresso-p"><i></i></div><span>60%</span></div>' +
            btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', sub: 'Leva menos de 1 minuto', onclick: 'abrirPreenchimentoRapido()' }) +
            btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', sub: 'Começa outra em branco', onclick: 'novaFicha()' })) +
          orientacoes(a) +
          secao('Fica guardado 💾', 'Enquanto você digita, o rascunho se salva sozinho neste navegador.', rascunho(a)) +
          secao('Suas fichas <span class="sb-badge-v13">1 por cliente</span>', 'O mesmo nome atualiza, outro nome cria outro.', fichas({ amostra: a })) +
          secao('Ajustes', 'Número da próxima ficha e pasta de exportação.', ajustes({ amostra: a }));
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) + fBaixar() + fExportRow() + fRecibo() + fMsg() + fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 07 · DUPLO — duas colunas, menu largo */
    duplo: {
      num: '07', nome: 'Painel duplo', largura: 430,
      tag: '2 colunas · menu largo',
      desc: 'O menu cresce para 430 px e vira duas colunas: ações e rascunho à esquerda, fichas e ajustes à direita — menos troca de contexto, tudo mais à mão.',
      build: function (a) {
        var scroll =
          '<div class="sb-duas">' +
          '<div class="sb-coluna">' +
          secao('Ficha', 'Preencha num clique', btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', onclick: 'abrirPreenchimentoRapido()' }) +
            btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', onclick: 'novaFicha()' })) +
          orientacoes(a) +
          secao('Rascunho', 'Salva sozinho enquanto você digita', rascunho(a)) +
          '</div>' +
          '<div class="sb-coluna">' +
          secao('Minhas fichas <span class="sb-badge-v13">1 por cliente</span>', 'O mesmo nome atualiza, outro nome cria outro', fichas({ amostra: a })) +
          secao('Ajustes', 'Nº da próxima ficha e pasta', ajustes({ amostra: a })) +
          '</div></div>';
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) +
          '<div class="sb-foot-barra">' + fBaixar() + fRecibo() + '</div>' +
          '<div class="sb-foot-barra">' + fExportRow() + fMsg() + '</div>' +
          fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 08 · LISTÃO — uma lista única, na ordem de uso */
    listao: {
      num: '08', nome: 'Listão', largura: 296,
      tag: 'lista única · ordem de uso',
      desc: 'Todas as ações do dia em uma lista única numerada, na ordem em que você usa — sem seções para procurar. Ajustes fica no fim, discretamente.',
      build: function (a) {
        var linha = function (n, o) {
          return '<div class="sb-linha">' + '<span class="sb-linha-n">' + n + '</span>' +
            '<button type="button" class="sb-btn ' + (o.cls || '') + '" onclick="' + o.onclick + '" title="' + esc(o.title || o.label) + '">' +
            '<span class="sb-btn-icon">' + ic(o.icon) + '</span><span class="sb-btn-label">' + o.label + '</span></button></div>';
        };
        var scroll =
          secao('Do início ao recibo', 'A ordem certa, uma linha por ação — de cima para baixo.',
            linha(1, { icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', onclick: 'abrirPreenchimentoRapido()', title: 'Preenche tudo num clique' }) +
            linha(2, { icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', onclick: 'novaFicha()', title: 'Começa outra em branco' }) +
            linha(3, { icon: 'download', label: 'Baixar (escolher páginas)', onclick: 'abrirV7Download()', title: 'Baixar em PDF' }) +
            linha(4, { icon: 'print', label: 'PDF (Ctrl+P)', onclick: 'exportarPDF()', title: 'Imprimir ou salvar em PDF' }) +
            linha(5, { icon: 'camera', label: 'PNG da página', onclick: 'exportarPNG()', title: 'Baixar a página atual' }) +
            linha(6, { icon: 'save', label: 'Salvar ficha em Minhas fichas', onclick: 'v8SalvarFicha()', title: 'Salvar o backup deste cliente' }) +
            linha(7, { icon: 'folderopen', label: 'Importar backup (.json)', onclick: "$(\'fichaJsonInput\').click()", title: 'Importar backup' }) +
            linha(8, { icon: 'upload', label: 'Exportar só esta ficha', onclick: 'exportarFichaJSON()', title: 'Baixar esta ficha em .json' }) +
            linha(9, { icon: 'copy', label: 'Copiar mensagem (WhatsApp)', onclick: 'abrirMensagemCliente()', title: 'Mensagem com o resumo' }) +
            linha(10, { icon: 'save', label: 'Recibo de pagamento', onclick: 'abrirReciboDaFicha()', title: 'Recibo total ou parcial' })) +
          secao('Lembretes e andamento', 'Orientações para o cliente e o rascunho automático.',
            orientacoes(a) + rascunho(a)) +
          secao('Minhas fichas', 'Lista de backups por cliente — a ficha aberta fica marcada.',
            fichas({ amostra: a })) +
          secao('Ajustes', 'Número da próxima ficha e pasta de exportação.', ajustes({ amostra: a }));
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) + fBaixar() + fExportRow() + fRecibo() + fMsg() + fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 09 · CARTÕES — ícone grande + explicação em cada ação */
    cartoes: {
      num: '09', nome: 'Cartões didáticos', largura: 296,
      tag: 'explicações à vista',
      desc: 'Cada botão vira um cartãozinho com ícone grande e uma linha dizendo o que ele faz — o menu explica a si mesmo, não precisa memorizar nada.',
      build: function (a) {
        var scroll =
          secao('Começar', 'Dois jeitos de começar — os dois caem no mesmo lugar.',
            btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', sub: 'Preenche cliente, modelos e grade num clique', onclick: 'abrirPreenchimentoRapido()' }) +
            btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', icobg: '#7C5CF0', sub: 'Começa outra ficha em branco (o nº avança)', onclick: 'novaFicha()' })) +
          orientacoes(a) +
          secao('Andamento', 'Como está o seu trabalho agora.', rascunho(a)) +
          secao('Minhas fichas <span class="sb-badge-v13">1 por cliente</span>', 'Um backup por cliente: o mesmo nome atualiza, outro nome cria outro.', fichas({ amostra: a })) +
          secao('Ajustes', 'Número da próxima ficha e pasta de exportação.', ajustes({ amostra: a }));
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) + fBaixar() + fExportRow() + fRecibo() + fMsg() + fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 10 · ZEBRA — identidade Vooalto (preto + rosa) */
    zebra: {
      num: '10', nome: 'Zebra Vooalto', largura: 296,
      tag: 'marca forte · preto + rosa',
      desc: 'A identidade da proposta de venda no menu: cabeçalho preto com corte rosa, seções em etiquetas pretas e botões “adesivo” com contorno e sombra dura.',
      build: function (a) {
        var scroll =
          secao('Ficha', 'Comece do zero ou preencha os dados principais num clique',
            btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', onclick: 'abrirPreenchimentoRapido()' }) +
            btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', onclick: 'novaFicha()' })) +
          orientacoes(a) +
          secao('Rascunho', 'Enquanto você digita, a ficha é guardada sozinha neste navegador', rascunho(a)) +
          secao('Minhas fichas', 'Um backup por cliente — o mesmo nome atualiza, outro nome cria outro.', fichas({ amostra: a })) +
          secao('Ajustes', 'Número da próxima ficha e pasta de exportação.', ajustes({ amostra: a }));
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) + fBaixar() + fExportRow() + fRecibo() + fMsg() + fVers();
        return { scroll: scroll, footer: footer };
      }
    },

    /* 11 · LIMPO — cabeçalho V10, ações principais, gerenciamento e fileira inferior */
    limpo: {
      num: '11', nome: 'Limpo V10', largura: 296,
      tag: 'cabeçalho V10 · organização limpa',
      desc: 'Cabeçalho VOOALTO com badge V10 e chip de versão, ações principais em rosa #E0278A, gerenciamento com o botão grande Minhas Fichas, rascunho compacto, orientações e uma fileira inferior discreta com os ajustes e a exportação.',
      build: function (a) {
        var scroll =
          '<div class="sb-limpo-hd">' +
            '<div class="sb-limpo-logo">' +
              '<span class="sb-limpo-logo-i">V</span>' +
              '<span class="sb-limpo-logo-b">VOOALTO</span>' +
              '<span class="sb-limpo-badge">V10</span>' +
            '</div>' +
            '<div class="sb-limpo-sub">Ficha Técnica</div>' +
            '<span class="sb-limpo-ver">v10.27</span>' +
          '</div>' +
          secao('Ações principais', 'As duas entradas que todo mundo usa primeiro: preencher tudo num clique ou começar do zero.',
            btn({ icon: 'bolt', cls: 'sb-btn-primary', label: 'Preenchimento rápido', onclick: 'abrirPreenchimentoRapido()' }) +
            btn({ icon: 'fileplus', cls: 'sb-btn-accent', label: 'Nova ficha', onclick: 'novaFicha()' })) +
          secao('Gerenciamento', 'Minhas fichas salvas em um clique, o rascunho da ficha aberta e o controle das orientações.',
            btn({ icon: 'folder', cls: 'sb-btn-limpo-fichas', label: 'Minhas Fichas', onclick: 'abrirMiniaturasFichas()', badge: 'N' }) +
            rascunho(a) +
            orientacoes(a)) +
          secao('Minhas fichas', 'Lista de backups deste navegador, com busca por cliente ou número.', fichas({ amostra: a })) +
          secao('Ajustes', 'Número da próxima ficha, nuvem, pasta e as ferramentas da fileira inferior.', ajustes({ amostra: a }));
        var footer = fIcons({ amostra: a }) + fSalvar({ amostra: a }) + fBaixar() + fExportRow() + fRecibo() + fMsg() + fVers();
        return { scroll: scroll, footer: footer };
      }
    }
  };

  var ORDEM = ['fluxo', 'classico', 'status', 'abas', 'compacta', 'assistente', 'duplo', 'listao', 'cartoes', 'zebra', 'limpo'];

  /* ═══════════════ CSS (base dos previews + variações por layout) ═══════════════ */
  var CSS = [
    /* ── base dos previews (.mm-prev): só entra onde o CSS do app não existe ── */
    '.mm-prev{--v10-surface:#0a0d13;--v10-surface-2:#0f131a;--v10-surface-3:#151a23;--v10-line:rgba(255,255,255,.08);--v10-line-2:rgba(255,255,255,.16);--v10-t1:#e9eef7;--v10-t2:#8d99ac;--v10-t3:#66707f;--v10-hover:rgba(255,255,255,.055);--v10-active:rgba(255,255,255,.09);--v10-sel:rgba(240,68,159,.16);--v10-pink:#F0449F;--v10-pink-2:#F86BB6;--v10-err:#fca5a5;--v10-err-bg:rgba(252,165,165,.12);--v10-ok:#4ade80;--v10-warn:#fbbf24;--v10-warn-bg:rgba(251,191,36,.14)}',
    '.mm-prev.claro{--v10-surface:#ffffff;--v10-surface-2:#f5f6fb;--v10-surface-3:#eceef8;--v10-line:rgba(23,23,42,.12);--v10-line-2:rgba(23,23,42,.22);--v10-t1:#17172a;--v10-t2:#4b5468;--v10-t3:#78839b;--v10-hover:rgba(23,23,42,.05);--v10-active:rgba(23,23,42,.09);--v10-sel:rgba(212,24,122,.10);--v10-pink:#D4187A;--v10-pink-2:#F0449F;--v10-err:#b91c1c;--v10-err-bg:rgba(185,28,28,.09);--v10-ok:#15803d;--v10-warn:#b45309;--v10-warn-bg:rgba(180,83,9,.10)}',
    '.mm-prev{position:relative;width:296px;height:780px;display:flex;flex-direction:column;overflow:hidden;background:var(--v10-surface);color:var(--v10-t1);border:1px solid var(--v10-line-2);border-radius:12px;font-family:\'Segoe UI\',system-ui,-apple-system,sans-serif;font-size:11px;box-shadow:0 10px 30px rgba(0,0,0,.3);user-select:none}',
    '.mm-prev.claro{box-shadow:0 10px 30px rgba(23,23,42,.12)}',
    '.mm-prev .mm-logo{display:flex;align-items:center;gap:10px;height:54px;padding:0 12px;flex-shrink:0;border-bottom:1px solid var(--v10-line)}',
    '.mm-prev .mm-logo-i{width:30px;height:30px;border-radius:8px;background:linear-gradient(150deg,#F0449F,#A81160);display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:900;color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}',
    '.mm-prev .mm-logo-b{font-size:8.5px;font-weight:800;color:var(--v10-t3);letter-spacing:2.2px;line-height:1.45}',
    '.mm-prev .mm-logo-s{font-size:12px;font-weight:700;color:var(--v10-t1);line-height:1.25}',
    '.mm-prev .mm-logo-ver{margin-left:auto;font-size:8px;font-weight:800;color:var(--v10-t3);border:1px solid var(--v10-line-2);border-radius:4px;padding:2px 4px;letter-spacing:.6px}',
    '.mm-prev .mm-scroll{flex:1;overflow-y:auto;overflow-x:hidden;padding-bottom:10px;scrollbar-width:thin;scrollbar-color:var(--v10-line-2) transparent}',
    '.mm-prev .mm-scroll::-webkit-scrollbar{width:7px}.mm-prev .mm-scroll::-webkit-scrollbar-thumb{background:var(--v10-line-2);border-radius:8px}',
    /* base dos blocos (vale no app via #sidebar e nos previews) */
    '#sidebar .sb-section,.mm-prev .sb-section{margin-bottom:2px}',
    '#sidebar .sb-section-title,.mm-prev .sb-section-title{font-size:9px;font-weight:800;color:var(--v10-t3);letter-spacing:1.7px;text-transform:uppercase;padding:15px 14px 3px;white-space:nowrap;overflow:hidden;display:flex;align-items:center;gap:2px}',
    '#sidebar .sb-section-desc,.mm-prev .sb-section-desc{font-size:9.5px;font-weight:500;color:var(--v10-t2);padding:0 14px 9px;line-height:1.4}',
    '#sidebar .sb-btn,.mm-prev .sb-btn{display:flex;align-items:center;gap:9px;width:calc(100% - 20px);margin:0 10px 3px;height:33px;padding:0 9px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--v10-t2);font-family:inherit;font-size:11.5px;font-weight:600;cursor:pointer;text-align:left;white-space:nowrap;transition:background .13s,color .13s,border-color .13s}',
    '#sidebar .sb-btn:hover,.mm-prev .sb-btn:hover{background:var(--v10-hover);color:var(--v10-t1)}',
    '#sidebar .sb-btn-icon,.mm-prev .sb-btn-icon{width:18px;height:18px;flex-shrink:0;display:flex;align-items:center;justify-content:center;opacity:.75}',
    '#sidebar .sb-btn-icon svg,.mm-prev .sb-btn-icon svg{width:15px;height:15px;display:block;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}',
    '#sidebar .sb-btn-label,.mm-prev .sb-btn-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '#sidebar .sb-btn-primary,.mm-prev .sb-btn-primary{height:37px;font-size:11.5px;font-weight:700;color:#fff;border-color:transparent;background:linear-gradient(180deg,#E0278A,#C4146F);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 2px 8px rgba(212,24,122,.3)}',
    '#sidebar .sb-btn-primary:hover,.mm-prev .sb-btn-primary:hover{background:linear-gradient(180deg,#EC3597,#CE1A78);color:#fff}',
    '#sidebar .sb-btn-primary .sb-btn-icon,.mm-prev .sb-btn-primary .sb-btn-icon{opacity:1}',
    '#sidebar .sb-btn-accent,.mm-prev .sb-btn-accent{height:35px;font-size:11.5px;font-weight:600;color:var(--v10-t1);background:var(--v10-hover);border-color:var(--v10-line)}',
    '#sidebar .sb-busca,.mm-prev .sb-busca{display:flex;align-items:center;gap:8px;margin:0 10px 7px;height:31px;padding:0 9px;border:1px solid var(--v10-line-2);border-radius:8px;background:var(--v10-surface-2);color:var(--v10-t3)}',
    '#sidebar .sb-busca svg,.mm-prev .sb-busca svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}',
    '#sidebar .sb-busca input,.mm-prev .sb-busca input{flex:1;min-width:0;border:none;background:transparent;color:var(--v10-t1);font-family:inherit;font-size:11px;outline:none}',
    '#sidebar .sb-busca button,.mm-prev .sb-busca button{border:none;background:none;color:var(--v10-t3);font-size:11px;cursor:pointer}',
    '#sidebar .sb-ficha,.mm-prev .sb-ficha{display:flex;align-items:center;gap:8px;margin:0 10px 4px;padding:7px 9px;border:1px solid var(--v10-line);border-radius:8px;background:var(--v10-surface-2);cursor:pointer}',
    '#sidebar .sb-ficha .sb-ficha-txt,.mm-prev .sb-ficha .sb-ficha-txt{flex:1;min-width:0}',
    '#sidebar .sb-ficha b,.mm-prev .sb-ficha b{display:block;font-size:10.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--v10-t1)}',
    '#sidebar .sb-ficha small,.mm-prev .sb-ficha small{display:block;font-size:8.5px;color:var(--v10-t3);margin-top:1px}',
    '#sidebar .sb-ficha .sb-ficha-act,.mm-prev .sb-ficha .sb-ficha-act{display:flex;gap:3px}',
    '#sidebar .sb-ficha .sb-ficha-act button,.mm-prev .sb-ficha .sb-ficha-act button{width:20px;height:20px;border:none;border-radius:5px;background:transparent;color:var(--v10-t3);display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:9px}',
    '#sidebar .sb-ficha .sb-ficha-act svg,.mm-prev .sb-ficha .sb-ficha-act svg{width:11px;height:11px;fill:none;stroke:currentColor;stroke-width:2}',
    '#sidebar .sb-ficha.aberta,.mm-prev .sb-ficha.aberta{border-color:rgba(212,24,122,.5);background:var(--v10-sel)}',
    '#sidebar .sb-divider,.mm-prev .sb-divider{height:1px;background:var(--v10-line);margin:8px 14px}',
    /* V10.27.3 — o par Importar/Exportar divide uma linha (antes eram duas de
       31px). Na prévia miniatura da galeria continua empilhado: 150px não
       comportaria os dois rótulos. */
    '#sidebar .sb-pair{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:0 10px 3px}',
    '.mm-prev .sb-pair{display:grid;grid-template-columns:1fr;gap:4px;margin:0 10px 3px}',
    '#sidebar .sb-field,.mm-prev .sb-field{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 10px 5px;padding:0 10px;height:33px;border-radius:7px;background:var(--v10-surface-2)}',
    '#sidebar .sb-field-label,.mm-prev .sb-field-label{font-size:10.5px;font-weight:600;color:var(--v10-t2);white-space:nowrap}',
    '#sidebar .sb-field input,.mm-prev .sb-field input{width:58px;height:23px;padding:0 4px;text-align:center;border:1px solid var(--v10-line-2);border-radius:5px;background:var(--v10-surface-3);color:var(--v10-t1);font-family:inherit;font-size:10.5px;font-weight:700;outline:none}',
    '#sidebar .sb-hint,.mm-prev .sb-hint{font-size:9px;color:var(--v10-t3);padding:0 14px 8px;line-height:1.45}',
    '#sidebar .sb-draft,.mm-prev .sb-draft{margin:0 10px 4px;padding:9px 10px;border:1px solid var(--v10-line);border-radius:9px;background:var(--v10-surface-2)}',
    '#sidebar .v7-save-chip,.mm-prev .v7-save-chip{display:flex;align-items:center;gap:5px;font-size:9px;font-weight:600;color:var(--v10-t3);padding:0 0 8px}',
    '#sidebar .v7-save-chip::before,.mm-prev .v7-save-chip::before{content:\'\';width:5px;height:5px;border-radius:50%;background:var(--v10-t3)}',
    '#sidebar .v7-save-chip.salvo::before,.mm-prev .v7-save-chip.salvo::before{background:var(--v10-ok)}',
    '#sidebar .sb-draft-note,.mm-prev .sb-draft-note{font-size:9px;color:var(--v10-t3);line-height:1.45;padding-bottom:7px}',
    '#sidebar .sb-draft-actions,.mm-prev .sb-draft-actions{display:flex;gap:4px}',
    '#sidebar .sb-draft-btn,.mm-prev .sb-draft-btn{flex:1;height:26px;border:1px solid var(--v10-line-2);border-radius:6px;background:var(--v10-surface-3);color:var(--v10-t1);font-family:inherit;font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
    '#sidebar .sb-badge-v13,.mm-prev .sb-badge-v13{font-size:8px;font-weight:800;letter-spacing:.4px;background:var(--v10-sel);color:var(--v10-pink);border-radius:999px;padding:1.5px 6px}',
    '#sidebar .nuvem-conta,.mm-prev .nuvem-conta{display:flex;flex-direction:column;gap:2px;margin:6px 2px 2px;padding:9px 11px;background:rgba(59,130,246,.10);border:1px solid rgba(59,130,246,.28);border-radius:10px}',
    '#sidebar .nuvem-conta .rot,.mm-prev .nuvem-conta .rot{font-size:9px;font-weight:800;letter-spacing:.4px;text-transform:uppercase;color:var(--v10-t3)}',
    '#sidebar .nuvem-conta .val,.mm-prev .nuvem-conta .val{font-size:22px;font-weight:900;line-height:1.1;color:var(--v10-t1);font-variant-numeric:tabular-nums}',
    '#sidebar .nuvem-conta .sub,.mm-prev .nuvem-conta .sub{font-size:9px;color:var(--v10-t3);line-height:1.4}',
    '#sidebar .sb-orient-mock,.mm-prev .sb-orient-mock, #sidebar [data-vo-control="ficha"],.mm-prev [data-slot="orientacoes"] .vo-control{margin:2px 10px 8px;padding:8px 10px;border:1px dashed var(--v10-line-2);border-radius:9px;background:var(--v10-surface-2)}',
    '#sidebar .sb-orient-mock label,.mm-prev .sb-orient-mock label{display:flex;align-items:center;gap:7px;font-size:10.5px;font-weight:700;color:var(--v10-t1);cursor:pointer}',
    '#sidebar .sb-orient-mock .sb-orient-row,.mm-prev .sb-orient-mock .sb-orient-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-left:21px;margin-top:4px;font-size:9px;color:var(--v10-t3)}',
    '#sidebar .sb-orient-mock .sb-orient-row a,.mm-prev .sb-orient-mock .sb-orient-row a{color:var(--v10-pink);font-weight:800}',
    '#sidebar .sb-orient-mock .sb-orient-pos,.mm-prev .sb-orient-mock .sb-orient-pos{display:flex;align-items:center;gap:5px;margin-top:7px;padding-left:21px;font-size:9px;color:var(--v10-t3)}',
    '#sidebar .sb-orient-mock .sb-orient-pos b,.mm-prev .sb-orient-mock .sb-orient-pos b{flex:1;text-align:center;padding:4px 0;border:1px solid var(--v10-line-2);border-radius:6px;background:var(--v10-surface-3);font-size:9px;color:var(--v10-t2)}',
    '#sidebar .sb-orient-mock .sb-orient-pos b.on,.mm-prev .sb-orient-mock .sb-orient-pos b.on{background:#D4187A;border-color:#D4187A;color:#fff}',
    /* rodapé */
    /* V10.27.3 — rodapé em grade de duas colunas: "Gerar recibo" e "Copiar
       mensagem" dividem a última linha (eram 32px + 5px de sobra em duas). Tudo
       que não tem par continua ocupando a linha inteira, inclusive os invólucros
       próprios de alguns layouts (.sb-foot-grid, .sb-foot-barra). */
    '#sidebar .sb-footer{flex-shrink:0;border-top:1px solid var(--v10-line);background:var(--v10-surface);padding:7px 10px 5px;display:grid;grid-template-columns:1fr 1fr;gap:5px}',
    '.mm-prev .mm-foot{flex-shrink:0;border-top:1px solid var(--v10-line);background:var(--v10-surface);padding:7px 10px 5px;display:flex;flex-direction:column;gap:5px}',
    '#sidebar .sb-footer>*{grid-column:1/-1}',
    '#sidebar .sb-footer>.sb-recibo,#sidebar .sb-footer>.sb-msg{grid-column:auto;margin-top:0;min-width:0}',
    '#sidebar .sb-top-actions,.mm-prev .sb-top-actions{display:flex;align-items:center;gap:2px;margin-bottom:1px}',
    '#sidebar .sb-iconbtn,.mm-prev .sb-iconbtn{width:30px;height:26px;padding:0;border:none;border-radius:5px;background:transparent;color:var(--v10-t3);cursor:pointer;display:flex;align-items:center;justify-content:center}',
    '#sidebar .sb-iconbtn svg,.mm-prev .sb-iconbtn svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
    '#sidebar .sb-iconbtn.push,.mm-prev .sb-iconbtn.push{margin-left:auto}',
    '#sidebar .sb-save,.mm-prev .sb-save{display:flex;align-items:center;gap:8px;width:100%;height:38px;padding:0 11px;border:none;border-radius:8px;cursor:pointer;font-family:inherit;color:#fff;background:linear-gradient(180deg,#E0278A,#C4146F);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 2px 10px rgba(212,24,122,.32)}',
    '#sidebar .sb-save svg,.mm-prev .sb-save svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}',
    '#sidebar .sb-save-label,.mm-prev .sb-save-label{font-size:12px;font-weight:800;white-space:nowrap}',
    '#sidebar .ficha-readiness,.mm-prev .ficha-readiness{margin-left:auto;min-width:0;font-size:8px;font-weight:800;padding:3px 6px;border-radius:20px;white-space:nowrap;text-transform:uppercase;letter-spacing:.4px;background:rgba(0,0,0,.26);color:rgba(255,255,255,.78)}',
    '#sidebar .sb-footer-btn,.mm-prev .sb-footer-btn{display:flex;align-items:center;justify-content:center;gap:7px;width:100%;height:32px;padding:0 10px;border:1px solid var(--v10-line-2);border-radius:7px;background:var(--v10-hover);color:var(--v10-t1);font-family:inherit;font-size:10.5px;font-weight:700;cursor:pointer}',
    '#sidebar .sb-footer-btn svg,.mm-prev .sb-footer-btn svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}',
    '#sidebar .sb-export-row,.mm-prev .sb-export-row{display:flex;gap:5px}',
    '#sidebar .sb-footer>.sb-recibo,#sidebar .sb-footer>.sb-msg{height:30px;padding:0 7px;gap:5px;font-size:10px;white-space:nowrap}',
    '#sidebar .sb-footer>.sb-recibo span:last-child,#sidebar .sb-footer>.sb-msg span:last-child{overflow:hidden;text-overflow:ellipsis}',
    '#sidebar .sb-export-half,.mm-prev .sb-export-half{flex:1;width:auto;height:28px;font-size:10px;font-weight:600;background:transparent;border-color:var(--v10-line);color:var(--v10-t2)}',
    '#sidebar .sb-recibo,.mm-prev .sb-recibo{margin-top:5px;border-color:rgba(212,24,122,.45);background:rgba(212,24,122,.10);color:#E0278A;font-weight:800}',
    '.mm-prev .sb-recibo{color:#F86BB6}',
    '#sidebar .sb-msg,.mm-prev .sb-msg{margin-top:5px;border-color:rgba(37,211,102,.45);background:rgba(37,211,102,.10);color:#25D366;font-weight:800}',
    '#sidebar .sb-version,.mm-prev .sb-version{font-size:7.5px;color:var(--v10-t3);text-align:center;letter-spacing:1.2px;padding-top:1px;opacity:.65}',
    /* foco */
    '#sidebar button:focus-visible,.mm-prev button:focus-visible{outline:2px solid rgba(212,24,122,.75);outline-offset:1px}',

    /* ═══ variações por estrutura — cada layout com identidade própria ═══
       Seletores genéricos [data-menu="x"] valem no app (#sidebar) e nas
       prévias (.mm-prev); só logo e rodapé (que mudam de nome) recebem
       regras emparelhadas #sidebar[...] / .mm-prev[...]. */

    /* ── 01 · FLUXO GUIADO — trilha rosa com passos grandes e legendas ── */
    '[data-menu="fluxo"] .sb-passo{display:flex;gap:10px;margin:0 12px 2px;position:relative;padding-bottom:10px}',
    '[data-menu="fluxo"] .sb-passo::before{content:\'\';position:absolute;left:14px;top:32px;bottom:2px;width:2px;background:linear-gradient(180deg,var(--v10-pink),var(--v10-line-2));border-radius:2px}',
    '[data-menu="fluxo"] .sb-passo:last-of-type::before{display:none}',
    '[data-menu="fluxo"] .sb-passo-n{width:29px;height:29px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:900;color:#fff;background:linear-gradient(150deg,#F0449F,#A81160);box-shadow:0 2px 8px rgba(212,24,122,.35);z-index:1}',
    '[data-menu="fluxo"] .sb-passo.feito .sb-passo-n{outline:2px solid rgba(212,24,122,.35);outline-offset:2px}',
    '[data-menu="fluxo"] .sb-passo-tit{font-size:13px;font-weight:800;padding-top:6px}',
    '[data-menu="fluxo"] .sb-passo .sb-section-desc{padding:0 0 5px;font-size:9.5px}',
    '[data-menu="fluxo"] .sb-passo-corpo .sb-btn{width:calc(100% - 4px);margin:0 0 3px 4px;border-radius:9px}',
    '[data-menu="fluxo"] .sb-btn .sb-sub{display:block;font-size:8.5px;font-weight:500;color:var(--v10-t3);white-space:normal;line-height:1.3}',
    '[data-menu="fluxo"] .sb-btn-primary .sb-sub{color:rgba(255,255,255,.75)}',
    '[data-menu="fluxo"] .sb-grupo-lbl{display:inline-flex;align-items:center;gap:5px;margin:8px 10px 3px;font-size:8.5px;font-weight:900;letter-spacing:1.6px;text-transform:uppercase;color:var(--v10-pink);background:var(--v10-sel);border-radius:999px;padding:3px 10px}',
    '[data-menu="fluxo"] .sb-grupo-lbl::before{content:\'\';width:5px;height:5px;border-radius:50%;background:var(--v10-pink)}',

    /* ── 02 · CLÁSSICO — a estrutura de sempre (baseline, sem alteração) ── */

    /* ── 03 · PAINEL DE STATUS — dashboard com hero degradado e tiles ── */
    '[data-menu="status"] .sb-hero{margin:0;padding:12px;border-radius:14px;background:linear-gradient(135deg,#E0278A 0%,#5b1438 55%,#101426 100%);box-shadow:0 8px 24px rgba(212,24,122,.3)}',
    '[data-menu="status"] .sb-hero .sb-draft{margin:0;padding:0;border:none;background:transparent}',
    '[data-menu="status"] .sb-hero .v7-save-chip{font-size:9px;font-weight:900;letter-spacing:1.6px;text-transform:uppercase;color:rgba(255,255,255,.85)}',
    '[data-menu="status"] .sb-hero .v7-save-chip::before{background:#ff9ec8}',
    '[data-menu="status"] .sb-hero .sb-draft-note{color:rgba(255,255,255,.72)}',
    '[data-menu="status"] .sb-hero .sb-draft-btn{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.32);color:#fff}',
    '[data-menu="status"] .sb-hero .sb-draft-btn:hover{background:rgba(255,255,255,.24)}',
    '[data-menu="status"] .sb-grade4{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0 2px}',
    '[data-menu="status"] .sb-Grade{height:46px;border-radius:12px;border:1px solid var(--v10-line);background:var(--v10-surface-2);color:var(--v10-t1);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-family:inherit;font-size:9.5px;font-weight:800;cursor:pointer;transition:transform .12s}',
    '[data-menu="status"] .sb-Grade svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
    '[data-menu="status"] .sb-Grade:hover{transform:translateY(-1px)}',
    '[data-menu="status"] .sb-Grade-recibo{border-color:rgba(212,24,122,.5);background:rgba(212,24,122,.12);color:#E0278A}',
    '[data-menu="status"] .sb-Grade-msg{border-color:rgba(37,211,102,.5);background:rgba(37,211,102,.12);color:#1fb857}',
    '[data-menu="status"] .sb-mais{margin:0 12px 8px;border:1px solid var(--v10-line);border-radius:10px;background:var(--v10-surface-2)}',
    '[data-menu="status"] .sb-mais summary{padding:9px 11px;font-size:10.5px;font-weight:700;color:var(--v10-t2);cursor:pointer;list-style:none}',
    '[data-menu="status"] .sb-mais summary::before{content:\'▸ \';color:var(--v10-pink)}',
    '[data-menu="status"] .sb-mais[open] summary::before{content:\'▾ \'}',

    /* ── 04 · ABAS CURTAS — segmentos grandes com painéis animados ── */
    '[data-menu="abas"] .sb-tabs{display:flex;gap:5px;margin:12px 12px 10px;padding:5px;border-radius:14px;background:var(--v10-surface-2);border:1px solid var(--v10-line)}',
    '[data-menu="abas"] .sb-tab{flex:1;height:34px;border:none;border-radius:10px;background:transparent;color:var(--v10-t2);font-family:inherit;font-size:11px;font-weight:800;cursor:pointer}',
    '[data-menu="abas"] .sb-tab.on{background:linear-gradient(180deg,#E0278A,#C4146F);color:#fff;box-shadow:0 3px 10px rgba(212,24,122,.35)}',
    '[data-menu="abas"] .sb-pane{display:none}',
    '[data-menu="abas"] .sb-pane.on{display:block;animation:mmPane .18s ease}',
    '[data-menu="abas"] .sb-section-title{padding-top:6px}',

    /* ── 05 · COMPACTA DENSA — cantos retos, réguas e zero desperdício ── */
    '[data-menu="compacta"] .sb-section-title{margin:0 12px;padding:10px 0 3px;font-size:8px;letter-spacing:1.3px;border-bottom:1px solid var(--v10-line)}',
    '[data-menu="compacta"] .sb-section-desc{padding:3px 12px 6px}',
    '[data-menu="compacta"] .sb-btn{height:27px;margin:0 12px 2px;border-radius:5px;font-size:10.5px}',
    '[data-menu="compacta"] .sb-btn-primary{height:30px;border-radius:5px}',
    '[data-menu="compacta"] .sb-btn-accent{height:29px;border-radius:5px}',
    '[data-menu="compacta"] .sb-draft{padding:6px 8px;margin:0 12px 3px;border-radius:5px}',
    '[data-menu="compacta"] .sb-field{height:26px;margin:0 12px 3px;border-radius:5px}',
    '[data-menu="compacta"] .sb-ficha{padding:4px 7px;margin:0 12px 2px;border-radius:5px}',
    '[data-menu="compacta"] .sb-busca{height:26px;margin:0 12px 4px;border-radius:5px}',
    '[data-menu="compacta"] .sb-divider{margin:6px 12px}',
    '[data-menu="compacta"] .sb-foot-grid{display:grid;grid-template-columns:1fr 1fr;gap:3px;align-items:stretch}',
    '[data-menu="compacta"] .sb-foot-grid .sb-footer-btn{height:25px;font-size:9px;margin-top:0;border-radius:5px}',
    '[data-menu="compacta"] .sb-recibo{margin-top:0}',
    '[data-menu="compacta"] .sb-msg{margin-top:0}',
    '[data-menu="compacta"] .sb-save{height:30px;border-radius:5px}',

    /* ── 06 · ASSISTENTE — violeta, bolhas redondas e tom de conversa ── */
    '#sidebar[data-menu="assistente"],.mm-prev[data-menu="assistente"]{--v10-pink:#7C5CF0;--v10-pink-2:#9B7BFF;--v10-sel:rgba(124,92,240,.14)}',
    '[data-menu="assistente"] .sb-section-title{font-size:10.5px;letter-spacing:.3px;text-transform:none;padding:14px 16px 3px;color:var(--v10-t1)}',
    '[data-menu="assistente"] .sb-section-desc{font-size:10px;padding:0 16px 10px}',
    '[data-menu="assistente"] .sb-btn{height:40px;border-radius:14px;margin:0 12px 6px;background:var(--v10-surface-2);border-color:var(--v10-line)}',
    '[data-menu="assistente"] .sb-btn .sb-sub{display:block;font-size:9px;font-weight:500;color:var(--v10-t3);white-space:normal;line-height:1.3}',
    '[data-menu="assistente"] .sb-btn-primary{height:44px;border-radius:16px;border:none;background:linear-gradient(180deg,#7C5CF0,#5B3FD6);box-shadow:0 3px 12px rgba(124,92,240,.35)}',
    '[data-menu="assistente"] .sb-btn-primary:hover{background:linear-gradient(180deg,#8D6EFA,#6A4EE0);color:#fff}',
    '[data-menu="assistente"] .sb-btn-primary .sb-sub{color:rgba(255,255,255,.75)}',
    '[data-menu="assistente"] .sb-btn-accent{height:40px;border-radius:16px}',
    '[data-menu="assistente"] .sb-progresso{display:flex;align-items:center;gap:6px;margin:2px 12px 8px;padding:9px 11px;border-radius:14px;background:rgba(124,92,240,.10);border:1px solid rgba(124,92,240,.25);font-size:9.5px;font-weight:700;color:var(--v10-t2)}',
    '[data-menu="assistente"] .sb-progresso-p{flex:1;height:6px;border-radius:6px;background:rgba(124,92,240,.18);overflow:hidden}',
    '[data-menu="assistente"] .sb-progresso-p i{display:block;height:100%;width:60%;background:linear-gradient(90deg,#9B7BFF,#5B3FD6);border-radius:6px}',
    '[data-menu="assistente"] .sb-draft{border-radius:14px;margin:0 12px 4px}',
    '[data-menu="assistente"] .sb-ficha{border-radius:12px;margin:0 12px 5px}',
    '[data-menu="assistente"] .sb-busca{border-radius:12px;margin:0 12px 6px}',
    '[data-menu="assistente"] .sb-save{height:42px;border-radius:14px;background:linear-gradient(180deg,#7C5CF0,#5B3FD6);box-shadow:0 2px 10px rgba(124,92,240,.32)}',
    '[data-menu="assistente"] .sb-footer-btn{height:34px;border-radius:12px}',
    '[data-menu="assistente"] .sb-recibo{border-color:rgba(124,92,240,.45);background:rgba(124,92,240,.10);color:#7C5CF0}',

    /* ── 07 · PAINEL DUPLO — cabeçalho em faixa e colunas separadas ── */
    '#sidebar[data-menu="duplo"] .sb-logo{background:linear-gradient(120deg,#101426 45%,#2D3F55 100%);border-bottom:none}',
    '.mm-prev[data-menu="duplo"] .mm-logo{background:linear-gradient(120deg,#101426 45%,#2D3F55 100%);border-bottom:none}',
    '#sidebar[data-menu="duplo"] .sb-logo-text .sb-logo-brand{color:rgba(255,255,255,.55)}',
    '#sidebar[data-menu="duplo"] .sb-logo-text .sb-logo-sub{color:#fff}',
    '.mm-prev[data-menu="duplo"] .mm-logo-b{color:rgba(255,255,255,.55)}',
    '.mm-prev[data-menu="duplo"] .mm-logo-s{color:#fff}',
    '#sidebar[data-menu="duplo"] .sb-logo-ver{border-color:rgba(255,255,255,.3);color:rgba(255,255,255,.75)}',
    '.mm-prev[data-menu="duplo"] .mm-logo-ver{border-color:rgba(255,255,255,.3);color:rgba(255,255,255,.75)}',
    '[data-menu="duplo"] .sb-duas{display:grid;grid-template-columns:1fr 1fr;gap:0;padding:0 8px;align-items:start}',
    '[data-menu="duplo"] .sb-coluna{min-width:0;padding:0 4px}',
    '[data-menu="duplo"] .sb-coluna+.sb-coluna{border-left:1px solid var(--v10-line)}',
    '[data-menu="duplo"] .sb-section-title{padding:11px 8px 2px;font-size:8.5px;white-space:normal}',
    '[data-menu="duplo"] .sb-section-desc{padding:0 8px 6px;font-size:8.5px}',
    '[data-menu="duplo"] .sb-btn{width:calc(100% - 8px);margin:0 0 3px 4px;font-size:10px;height:30px;border-radius:7px}',
    '[data-menu="duplo"] .sb-btn-primary{height:33px}',
    '[data-menu="duplo"] .sb-btn-accent{height:31px}',
    '[data-menu="duplo"] .sb-busca{margin:0 4px 5px;height:27px}',
    '[data-menu="duplo"] .sb-ficha{margin:0 4px 3px;padding:5px 7px}',
    '[data-menu="duplo"] .sb-draft{margin:0 4px 3px;padding:6px 8px}',
    '[data-menu="duplo"] .sb-field{margin:0 4px 4px;height:28px}',
    '[data-menu="duplo"] .sb-foot-barra{display:flex;gap:5px}',
    '[data-menu="duplo"] .sb-foot-barra .sb-footer-btn{flex:1;margin-top:0}',
    '[data-menu="duplo"] .sb-foot-barra .sb-export-row{flex:1}',
    '[data-menu="duplo"] .sb-foot-barra .sb-export-half{width:auto;height:30px}',

    /* ── 08 · LISTÃO — linhas com régua, números quadrados, zero cartão ── */
    '[data-menu="listao"] .sb-linha{display:flex;align-items:center;gap:9px;margin:0 12px;border-bottom:1px solid var(--v10-line)}',
    '[data-menu="listao"] .sb-linha-n{width:20px;height:20px;border-radius:6px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:9.5px;font-weight:900;border:1.5px solid var(--v10-pink);color:var(--v10-pink);background:transparent}',
    '[data-menu="listao"] .sb-linha .sb-btn{flex:1;width:auto;margin:0;height:32px;border-radius:0;background:transparent;padding:0 6px;font-weight:600}',
    '[data-menu="listao"] .sb-linha .sb-btn:hover{background:var(--v10-hover)}',
    '[data-menu="listao"] .sb-linha .sb-btn-primary,[data-menu="listao"] .sb-linha .sb-btn-accent{background:transparent;color:var(--v10-pink);font-weight:800;box-shadow:none;height:32px}',
    '[data-menu="listao"] .sb-linha .sb-btn-accent{color:var(--v10-t1);background:transparent}',
    '[data-menu="listao"] .sb-section-title{padding:12px 14px 2px}',

    /* ── 09 · CARTÕES DIDÁTICOS — tiles de ícone coloridos e explicação ── */
    '[data-menu="cartoes"] .sb-btn{height:auto;align-items:center;border-radius:14px;border:1px solid var(--v10-line);background:var(--v10-surface);box-shadow:0 2px 10px rgba(0,0,0,.10);padding:10px 12px;margin:0 12px 7px;white-space:normal}',
    '[data-menu="cartoes"] .sb-btn-icon{width:34px;height:34px;border-radius:10px;background:var(--v10-surface-3)}',
    '[data-menu="cartoes"] .sb-btn-icon svg{width:17px;height:17px}',
    '[data-menu="cartoes"] .sb-btn-primary{border:none;box-shadow:0 4px 14px rgba(212,24,122,.35)}',
    '[data-menu="cartoes"] .sb-btn-primary .sb-btn-icon{background:rgba(255,255,255,.22)}',
    '[data-menu="cartoes"] .sb-btn .sb-sub{display:block;font-size:9px;font-weight:500;color:var(--v10-t3);white-space:normal;line-height:1.35;margin-top:2px}',
    '[data-menu="cartoes"] .sb-btn-primary .sb-sub{color:rgba(255,255,255,.78)}',
    '[data-menu="cartoes"] .sb-footer-btn{border-radius:10px}',

    /* ── 10 · ZEBRA VOOALTO — papel, preto e rosa: identidade da proposta ── */
    '#sidebar[data-menu="zebra"]{--v10-surface:#f6f4ef;--v10-surface-2:#ffffff;--v10-surface-3:#efece5;--v10-line:rgba(11,11,11,.14);--v10-line-2:rgba(11,11,11,.75);--v10-t1:#0b0b0b;--v10-t2:#3d3d3d;--v10-t3:#8a8a8a;--v10-hover:rgba(11,11,11,.06);--v10-active:rgba(11,11,11,.1);--v10-sel:rgba(212,24,122,.12)}',
    '.mm-prev[data-menu="zebra"]{--v10-surface:#f6f4ef;--v10-surface-2:#ffffff;--v10-surface-3:#efece5;--v10-line:rgba(11,11,11,.14);--v10-line-2:rgba(11,11,11,.75);--v10-t1:#0b0b0b;--v10-t2:#3d3d3d;--v10-t3:#8a8a8a;--v10-hover:rgba(11,11,11,.06);--v10-active:rgba(11,11,11,.1);--v10-sel:rgba(212,24,122,.12)}',
    '.mm-prev[data-menu="zebra"]{border:2px solid #0b0b0b}',
    '#sidebar[data-menu="zebra"] .sb-logo,.mm-prev[data-menu="zebra"] .mm-logo{background:#0b0b0b;border-bottom:none;position:relative}',
    '#sidebar[data-menu="zebra"] .sb-logo::after,.mm-prev[data-menu="zebra"] .mm-logo::after{content:\'\';position:absolute;left:0;right:0;bottom:-4px;height:4px;background:linear-gradient(100deg,#D4187A 0 55%,#0b0b0b 55% 100%)}',
    '#sidebar[data-menu="zebra"] .sb-logo-icon,.mm-prev[data-menu="zebra"] .mm-logo-i{border-radius:6px;background:#D4187A;box-shadow:none}',
    '#sidebar[data-menu="zebra"] .sb-logo-text .sb-logo-brand,.mm-prev[data-menu="zebra"] .mm-logo-b{color:#9c9c9c}',
    '#sidebar[data-menu="zebra"] .sb-logo-text .sb-logo-sub,.mm-prev[data-menu="zebra"] .mm-logo-s{color:#fff}',
    '#sidebar[data-menu="zebra"] .sb-logo-ver,.mm-prev[data-menu="zebra"] .mm-logo-ver{border-color:#5a5a5a;color:#cfcfcf}',
    '[data-menu="zebra"] .sb-section-title{display:inline-flex;align-items:center;background:#0b0b0b;color:#fff;border-radius:5px;padding:4px 10px;margin:12px 0 0 12px;letter-spacing:1.6px;font-size:8.5px}',
    '[data-menu="zebra"] .sb-section-desc{padding:7px 14px 8px}',
    '#sidebar[data-menu="zebra"] .sb-btn,.mm-prev[data-menu="zebra"] .sb-btn{border:2px solid #0b0b0b;border-radius:9px;background:#ffffff;color:#0b0b0b;font-weight:700;box-shadow:3px 3px 0 #0b0b0b;margin:0 12px 8px;height:34px;transition:transform .1s,box-shadow .1s,background .1s}',
    '#sidebar[data-menu="zebra"] .sb-btn:hover,.mm-prev[data-menu="zebra"] .sb-btn:hover{transform:translate(-1px,-1px);box-shadow:4px 4px 0 #0b0b0b;background:#fff}',
    '[data-menu="zebra"] .sb-btn-primary{background:#D4187A;color:#fff}',
    '[data-menu="zebra"] .sb-btn-primary:hover{background:#E0278A}',
    '#sidebar[data-menu="zebra"] .sb-busca,.mm-prev[data-menu="zebra"] .sb-busca{border:2px solid #0b0b0b;border-radius:8px;background:#fff;color:#6b6b6b}',
    '#sidebar[data-menu="zebra"] .sb-busca input,.mm-prev[data-menu="zebra"] .sb-busca input{color:#0b0b0b}',
    '#sidebar[data-menu="zebra"] .sb-ficha,.mm-prev[data-menu="zebra"] .sb-ficha{border:1.6px solid rgba(11,11,11,.5);border-radius:8px;background:#fff}',
    '#sidebar[data-menu="zebra"] .sb-ficha b,.mm-prev[data-menu="zebra"] .sb-ficha b{color:#0b0b0b}',
    '#sidebar[data-menu="zebra"] .sb-ficha small,.mm-prev[data-menu="zebra"] .sb-ficha small{color:#8a8a8a}',
    '#sidebar[data-menu="zebra"] .sb-ficha.aberta,.mm-prev[data-menu="zebra"] .sb-ficha.aberta{border-color:#0b0b0b;box-shadow:2px 2px 0 #D4187A}',
    '#sidebar[data-menu="zebra"] .sb-ficha .sb-ficha-act button,.mm-prev[data-menu="zebra"] .sb-ficha .sb-ficha-act button{color:#8a8a8a}',
    '#sidebar[data-menu="zebra"] .sb-draft,.mm-prev[data-menu="zebra"] .sb-draft{border:2px solid #0b0b0b;border-radius:9px;box-shadow:3px 3px 0 #0b0b0b;background:#fff}',
    '#sidebar[data-menu="zebra"] .sb-draft-btn,.mm-prev[data-menu="zebra"] .sb-draft-btn{border:1.6px solid #0b0b0b;border-radius:6px;background:#fff;color:#0b0b0b;font-weight:700}',
    '#sidebar[data-menu="zebra"] .sb-field,.mm-prev[data-menu="zebra"] .sb-field{border:1.6px solid rgba(11,11,11,.5);border-radius:8px;background:#fff}',
    '#sidebar[data-menu="zebra"] .sb-field input,.mm-prev[data-menu="zebra"] .sb-field input{border-color:#0b0b0b;background:#fff;color:#0b0b0b}',
    '#sidebar[data-menu="zebra"] .sb-hint,.mm-prev[data-menu="zebra"] .sb-hint{color:#8a8a8a}',
    '#sidebar[data-menu="zebra"] .sb-badge-v13,.mm-prev[data-menu="zebra"] .sb-badge-v13{background:rgba(212,24,122,.12);color:#C4146F;border:1px solid rgba(212,24,122,.4)}',
    '#sidebar[data-menu="zebra"] .nuvem-conta,.mm-prev[data-menu="zebra"] .nuvem-conta{background:#fff;border:2px solid #0b0b0b;box-shadow:3px 3px 0 #0b0b0b;border-radius:9px}',
    '#sidebar[data-menu="zebra"] .nuvem-conta .val,.mm-prev[data-menu="zebra"] .nuvem-conta .val{color:#0b0b0b}',
    '[data-menu="zebra"] .sb-orient-mock{border:2px dashed rgba(11,11,11,.55);background:#fff;border-radius:9px}',
    '#sidebar[data-menu="zebra"] .sb-footer,.mm-prev[data-menu="zebra"] .mm-foot{background:#0b0b0b;border-top:none}',
    '#sidebar[data-menu="zebra"] .sb-iconbtn{color:#9c9c9c}',
    '#sidebar[data-menu="zebra"] .sb-iconbtn:hover{background:rgba(255,255,255,.1);color:#fff}',
    '#sidebar[data-menu="zebra"] .sb-save,.mm-prev[data-menu="zebra"] .sb-save{background:#D4187A;border:2px solid #fff;box-shadow:none}',
    '#sidebar[data-menu="zebra"] .sb-footer-btn,.mm-prev[data-menu="zebra"] .sb-footer-btn{background:#161616;border-color:#3c3c3c;color:#eee}',
    '#sidebar[data-menu="zebra"] .sb-footer-btn:hover,.mm-prev[data-menu="zebra"] .sb-footer-btn:hover{background:#1f1f1f}',
    '#sidebar[data-menu="zebra"] .sb-export-half,.mm-prev[data-menu="zebra"] .sb-export-half{background:transparent;border-color:#3c3c3c;color:#bbb}',
    '#sidebar[data-menu="zebra"] .sb-recibo,.mm-prev[data-menu="zebra"] .sb-recibo{background:rgba(212,24,122,.22);color:#ff9ec8;border-color:rgba(212,24,122,.7)}',
    '#sidebar[data-menu="zebra"] .sb-msg,.mm-prev[data-menu="zebra"] .sb-msg{background:rgba(37,211,102,.14);color:#63e7a1;border-color:rgba(37,211,102,.6)}',
    '#sidebar[data-menu="zebra"] .sb-version,.mm-prev[data-menu="zebra"] .sb-version{color:#8a8a8a}',

    /* ── 11 · LIMPO V10 — cabeçalho V10, ações rosas, fileira inferior discreta ── */
    '[data-menu="limpo"] .sb-limpo-hd{margin:12px 12px 2px;padding:10px 11px 11px;border:1px solid var(--v10-line-2);border-radius:12px;background:linear-gradient(160deg,var(--v10-surface),var(--v10-surface-2));display:flex;flex-direction:column;gap:3px}',
    '[data-menu="limpo"] .sb-limpo-logo{display:flex;align-items:center;gap:7px}',
    '[data-menu="limpo"] .sb-limpo-logo-i{width:24px;height:24px;border-radius:7px;background:linear-gradient(150deg,#E0278A,#A81160);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}',
    '[data-menu="limpo"] .sb-limpo-logo-b{font-size:12.5px;font-weight:900;color:var(--v10-t1);letter-spacing:1.6px}',
    '[data-menu="limpo"] .sb-limpo-badge{margin-left:auto;font-size:8px;font-weight:900;color:#fff;background:#E0278A;border-radius:5px;padding:2px 5px;letter-spacing:1px}',
    '[data-menu="limpo"] .sb-limpo-sub{font-size:11px;font-weight:700;color:var(--v10-t2)}',
    '[data-menu="limpo"] .sb-limpo-ver{align-self:flex-end;font-size:8px;font-weight:800;color:var(--v10-t3);border:1px solid var(--v10-line-2);border-radius:5px;padding:1px 5px}',
    '[data-menu="limpo"] .sb-btn-limpo-fichas{height:44px;margin:0 12px 4px;border-color:rgba(212,24,122,.55);background:rgba(212,24,122,.10);color:#E0278A;font-weight:800;box-shadow:none}',
    '[data-menu="limpo"] .sb-btn-limpo-fichas:hover{background:rgba(212,24,122,.18);color:#E0278A;border-color:rgba(212,24,122,.8)}',
    '[data-menu="limpo"] .sb-btn-limpo-fichas .sb-btn-icon{opacity:1}',
    '[data-menu="limpo"] .sb-section-desc{padding-bottom:11px}',

    /* animação dos painéis de abas */
    '@keyframes mmPane{from{opacity:.25;transform:translateY(4px)}to{opacity:1;transform:none}}',

    /* seletor dentro do app */
    '.mm-modal{position:fixed;inset:0;z-index:100001;display:none;align-items:center;justify-content:center;background:rgba(2,4,9,.7);padding:22px}',
    '.mm-modal.vis{display:flex}',
    '.mm-modal-card{width:min(1180px,96vw);max-height:90vh;overflow:auto;background:var(--v10-surface);color:var(--v10-t1);border:1px solid var(--v10-line-2);border-radius:16px;box-shadow:0 24px 80px rgba(0,0,0,.5);padding:18px 20px 16px;position:relative}',
    '.mm-modal-card h3{margin:0 0 4px;font-size:16px;font-weight:800}',
    '.mm-modal-sub{font-size:11.5px;color:var(--v10-t3);margin-bottom:14px;line-height:1.5}',
    '.mm-modal-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}',
    '.mm-modal-card-x{position:absolute;top:12px;right:14px;width:32px;height:32px;border-radius:50%;border:1px solid var(--v10-line-2);background:var(--v10-surface-2);color:var(--v10-t1);font-size:14px;cursor:pointer}',
    '.mm-item{border:1px solid var(--v10-line);border-radius:14px;overflow:hidden;background:var(--v10-surface-2);display:flex;flex-direction:column;transition:border-color .15s,box-shadow .15s}',
    '.mm-item:hover{border-color:rgba(240,68,159,.55)}',
    '.mm-item.atual{border-color:var(--v10-pink);box-shadow:0 0 0 1px var(--v10-pink) inset}',
    '.mm-item-head{display:flex;align-items:flex-start;gap:9px;padding:11px 13px 8px}',
    '.mm-item-num{font-size:19px;font-weight:900;color:var(--v10-pink);line-height:1}',
    '.mm-item-tit{flex:1;min-width:0}',
    '.mm-item-tit b{display:block;font-size:13px;font-weight:800}',
    '.mm-item-tit small{display:block;font-size:9.5px;color:var(--v10-t3);margin-top:3px;text-transform:uppercase;letter-spacing:.5px}',
    '.mm-item-selo{display:none;font-size:9.5px;font-weight:900;background:var(--v10-pink);color:#fff;border-radius:999px;padding:3px 9px;flex-shrink:0}',
    '.mm-item.atual .mm-item-selo{display:inline-block}',
    '.mm-prev-host{height:430px;overflow:auto;display:flex;justify-content:center;padding:14px 12px 16px;background:radial-gradient(rgba(128,140,160,.22) 1px,transparent 1.6px);background-size:16px 16px;scrollbar-width:thin}',
    '.mm-item-desc{padding:10px 13px;font-size:11px;line-height:1.5;color:var(--v10-t2)}',
    '.mm-item-foot{padding:0 13px 13px;display:flex;gap:8px}',
    '.mm-item-foot button{flex:1;height:32px;border-radius:9px;cursor:pointer;font-family:inherit;font-size:11.5px;font-weight:800;border:1px solid var(--v10-line-2);background:var(--v10-surface-3);color:var(--v10-t1)}',
    '.mm-item-foot button:hover{border-color:var(--v10-pink);color:var(--v10-pink)}',
    '.mm-item-foot button.pri{border:none;color:#fff;background:linear-gradient(180deg,#E0278A,#C4146F)}',
    '.mm-item-foot button.pri:hover{filter:brightness(1.08);color:#fff}',
    '.mm-foot-links{display:flex;align-items:center;gap:10px;margin-top:14px;font-size:11px;color:var(--v10-t3)}',
    '.mm-foot-links a,.mm-foot-links button{color:var(--v10-pink);font-weight:800;background:none;border:none;cursor:pointer;font-family:inherit;font-size:11px;text-decoration:underline;padding:0}'
  ].join('\n');

  function injetarCSS() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('vaMenuLayoutsCss')) return;
    var s = document.createElement('style');
    s.id = 'vaMenuLayoutsCss';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* Troca id="..." por data-amostra="..." (prévias não podem duplicar ids) */
  function semIds(html) {
    return html
      .replace(/\sid="[^"]*"/g, '')
      .replace(/\son[a-z]+="[^"]*"/g, '')
      .replace(/\sdata-vo-control="[^"]*"/g, '');
  }

  /* Amostras para os placeholders em modo prévia */
  function preencherAmostra(html) {
    return html
      .replace('%%ORIENTACOES%%', orientacoes(true))
      .replace('%%DRAFT_BOX%%', rascunho(true))
      .replace('%%FICHAS_LIST%%', '')
      .replace('%%FICHAS_BUSCA%%', AMOSTRA.busca)
      .replace('%%NUVEM_BOX%%', '<div class="nuvem-conta"><div class="rot">Fichas já produzidas</div><div class="val">54</div><div class="sub">número salvo na nuvem · avança sozinho</div></div>')
      .replace('%%PROXNUM%%', AMOSTRA.proxnum)
      .replace('%%PASTA_INFO%%', '')
      .replace('%%READINESS_CL%%', AMOSTRA.readiness_cl)
      .replace('%%READINESS%%', AMOSTRA.readiness)
      .replace(/%%UNDODIS%%/g, 'disabled')
      .replace(/%%REDODIS%%/g, 'disabled');
  }

  /* Monta um layout.
     modo app: capt = objeto com os pedaços vivos (ver capturarNoApp) */
  function construir(key, amostra, capt) {
    var def = MENUS[key];
    if (!def) return null;
    var partes = def.build(!!amostra);
    var scroll = partes.scroll, footer = partes.footer;
    if (amostra) {
      scroll = semIds(preencherAmostra(scroll));
      footer = semIds(preencherAmostra(footer)).replace(/%%[A-Z_]+%%/g, '');
      return { scroll: scroll, footer: footer, def: def };
    }
    var c = capt || {};
    scroll = scroll
      .replace('%%ORIENTACOES%%', '<div data-slot="orientacoes"></div>')
      .replace('%%DRAFT_BOX%%', c.draftBox || '')
      .replace('%%FICHAS_LIST%%', c.fichasList || '')
      .replace('%%FICHAS_BUSCA%%', c.busca != null ? c.busca : '')
      .replace('%%NUVEM_BOX%%', c.nuvem || '')
      .replace('%%PROXNUM%%', c.proxnum != null ? c.proxnum : '')
      .replace('%%PASTA_INFO%%', c.pastaInfo || '');
    footer = footer
      .replace('%%READINESS_CL%%', c.readinessCl || 'ficha-readiness')
      .replace('%%READINESS%%', c.readiness != null ? c.readiness : 'verificando…')
      .replace(/%%UNDODIS%%/g, c.undoDis ? 'disabled' : '')
      .replace(/%%REDODIS%%/g, c.redoDis ? 'disabled' : '');
    footer = footer.replace(/%%[A-Z_]+%%/g, '');
    scroll = scroll.replace(/%%[A-Z_]+%%/g, '');
    return { scroll: scroll, footer: footer, def: def };
  }

  /* Abas do layout 04 — um handler global vale no app e nas prévias */
  function ligarAbas(doc) {
    doc = doc || document;
    doc.addEventListener('click', function (ev) {
      var alvo = ev.target && ev.target.closest ? ev.target.closest('.sb-tab') : null;
      if (!alvo) return;
      var barra = alvo.closest('[data-sb-tabs]');
      if (!barra) return;
      var i = alvo.getAttribute('data-i');
      barra.querySelectorAll('.sb-tab').forEach(function (t) { t.classList.toggle('on', t === alvo); });
      var host = barra.parentElement;
      host.querySelectorAll(':scope > .sb-pane').forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-i') === i); });
    });
  }

  window.VooaltoMenuLayouts = {
    KEY: KEY,
    KEY_LEGADO: KEY_LEGADO,
    MENUS: MENUS,
    ORDEM: ORDEM,
    AMOSTRA: AMOSTRA,
    ic: ic,
    esc: esc,
    injetarCSS: injetarCSS,
    construir: construir,
    ligarAbas: ligarAbas,
    semIds: semIds
  };
})();
