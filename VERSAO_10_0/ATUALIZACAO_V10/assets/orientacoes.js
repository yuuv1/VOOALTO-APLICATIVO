/* VOOALTO — página opcional de orientações ao cliente. Compartilhada pela
   galeria, Ficha Técnica e Orçamento; não depende de bibliotecas externas. */
(function (root) {
  'use strict';

  var KEY = 'vooalto_orientacoes_v1';
  var DEFAULT = { model: 5, ficha: false, orcamento: false, chosen: true, fichaPosicao: 'ultima' };
  var SELECTION_VERSION = 2;
  var modules = {};
  var LOGO = '../assets/logo_empresa.png';
  var MODELOS = [
    { id: 1, nome: 'Essencial', categoria: 'essenciais', tag: 'Essencial', detalhe: 'Cinco lembretes em blocos.', descricao: 'Cinco lembretes em blocos, com leitura rápida.', layout: 'essential' },
    { id: 2, nome: 'Checklist de aprovação', categoria: 'essenciais', tag: 'Checklist', detalhe: 'Marque cada ponto antes de aprovar.', descricao: 'Uma lista com cinco caixas para conferir.', layout: 'checklist' },
    { id: 3, nome: 'Guia visual', categoria: 'visuais', tag: 'Visual', detalhe: 'Lembretes com ilustrações simples.', descricao: 'Ilustrações leves e cinco lembretes curtos.', layout: 'visual' },
    { id: 4, nome: 'Tradicional × Babylook', categoria: 'visuais', tag: 'Comparativo', detalhe: 'As duas modelagens lado a lado.', descricao: 'Comparação simples entre tradicional e babylook.', layout: 'comparison' },
    { id: 5, nome: 'Passo a passo', categoria: 'organizados', tag: 'Processo', detalhe: 'Cinco pontos em sequência.', descricao: 'Cinco lembretes em uma linha de leitura.', layout: 'steps', recomendado: true },
    { id: 6, nome: 'Ficha de atenção', categoria: 'organizados', tag: 'Tabela', detalhe: 'Uma tabela simples de conferência.', descricao: 'Cinco pontos organizados em duas colunas.', layout: 'technical' },
    { id: 7, nome: 'Editorial moderno', categoria: 'visuais', tag: 'Editorial', detalhe: 'Títulos grandes e pouco texto.', descricao: 'Tipografia marcante e lembretes diretos.', layout: 'editorial' },
    { id: 8, nome: 'Resumo em 5 pontos', categoria: 'essenciais', tag: 'Compacto', detalhe: 'O essencial em cinco cartões.', descricao: 'Cinco cartões curtos para consultar rápido.', layout: 'compact' },
    { id: 9, nome: 'Perguntas frequentes', categoria: 'organizados', tag: 'Perguntas', detalhe: 'Perguntas e respostas curtas.', descricao: 'Cinco dúvidas com respostas de uma linha.', layout: 'faq' },
    { id: 10, nome: 'Mapa de produção', categoria: 'visuais', tag: 'Mapa', detalhe: 'O pedido em um só olhar.', descricao: 'Um fluxo simples e cinco lembretes.', layout: 'map' }
  ];

  var TOPICOS = [
    { id: 'tecido', titulo: 'Confira tecidos e prazos.', curto: 'Tecidos e prazos', icone: 'fabric', pergunta: 'O que conferir primeiro?', texto: '', resumo: '', resposta: 'Confira tecidos e prazos.' },
    { id: 'aplicacoes', titulo: 'Confira aplicações e arte.', curto: 'Aplicações e arte', icone: 'spark', pergunta: 'E as aplicações?', texto: '', resumo: '', resposta: 'Confira aplicações e arte.' },
    { id: 'medidas', titulo: 'Confira o tamanho das aplicações.', curto: 'Tamanho das aplicações', icone: 'ruler', pergunta: 'Qual o tamanho das aplicações?', texto: 'Medidas em cm.', resumo: 'Medidas em cm.', resposta: 'Confira as medidas em cm.' },
    { id: 'grade', titulo: 'Confira a grade de tamanhos.', curto: 'Grade de tamanhos', icone: 'grid', pergunta: 'E a grade de tamanhos?', texto: 'Tamanhos e quantidades.', resumo: 'Tamanhos e quantidades.', resposta: 'Confira tamanhos e quantidades.' },
    { id: 'babylook', titulo: 'Confira babylook e tradicional.', curto: 'Babylook e tradicional', icone: 'shirt', pergunta: 'Babylook é igual à tradicional?', texto: 'Babylook mais ajustada; tradicional mais reta.', resumo: 'Babylook mais ajustada; tradicional mais reta.', resposta: 'Babylook mais ajustada; tradicional mais reta.' }
  ];

  var ICONS = {
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3 2"/>',
    fabric: '<path d="M5 4h14v16H5zM5 8h14M5 12h14M5 16h14M9 4v16M15 4v16"/>',
    spark: '<path d="m12 3 2.1 5.9L20 11l-5.9 2.1L12 19l-2.1-5.9L4 11l5.9-2.1L12 3ZM19 3v4M17 5h4M5 17v4M3 19h4"/>',
    ruler: '<path d="M4 7h16v10H4zM8 7v4M12 7v3M16 7v4"/>',
    grid: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M4 15h16M10 4v16M15 4v16"/>',
    shirt: '<path d="m8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3c-.6 2-1.7 3-4 3S8.6 6 8 4Z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.1"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h6"/>',
    printer: '<path d="M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M6 14h12v7H6zM18 12h.01"/>',
    compare: '<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/><path d="M6 8h1M6 12h1M17 8h1M17 12h1"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    external: '<path d="M13 5h6v6m0-6-9 9M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    back: '<path d="M20 12H5m6 6-6-6 6-6"/>'
  };

  function icon(name, cls) { return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.info) + '</svg>'; }
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function model(id) { return MODELOS.find(function (m) { return m.id === Number(id); }) || MODELOS.find(function (m) { return m.id === DEFAULT.model; }); }
  /* Posição da página de orientações na ficha: 'primeira' ou 'ultima' (padrão histórico). */
  function fichaPosicao(config) { return config && config.fichaPosicao === 'primeira' ? 'primeira' : 'ultima'; }
  function getConfig() {
    var config = Object.assign({}, DEFAULT);
    try {
      var saved = JSON.parse(root.localStorage.getItem(KEY) || '{}');
      if (saved && typeof saved === 'object') {
        if (saved.selectionVersion === SELECTION_VERSION) {
          if (saved.model && model(saved.model).id === Number(saved.model)) config.model = Number(saved.model);
          if (typeof saved.chosen === 'boolean') config.chosen = saved.chosen;
        }
        config.ficha = saved.ficha === true;
        config.orcamento = saved.orcamento === true;
        config.fichaPosicao = fichaPosicao(saved);
      }
    } catch (e) {}
    return config;
  }
  function setConfig(patch) {
    var config = Object.assign(getConfig(), patch || {});
    if (!MODELOS.some(function (m) { return m.id === Number(config.model); })) config.model = DEFAULT.model;
    else config.model = Number(config.model);
    config.ficha = config.ficha === true; config.orcamento = config.orcamento === true; config.chosen = config.chosen === true;
    config.fichaPosicao = fichaPosicao(config);
    try { root.localStorage.setItem(KEY, JSON.stringify(Object.assign({ selectionVersion: SELECTION_VERSION }, config))); } catch (e) {}
    if (root.document) { var ev = root.document.createEvent('Event'); ev.initEvent('vooalto-orientacoes-change', false, false); root.document.dispatchEvent(ev); }
    return config;
  }
  function subscribe(callback) {
    if (!root.document) return function () {};
    function change() { callback(getConfig()); }
    function storage(e) { if (!e || e.key === KEY || e.key === null) change(); }
    root.document.addEventListener('vooalto-orientacoes-change', change);
    root.addEventListener('storage', storage);
    root.addEventListener('focus', change);
    return function () { root.document.removeEventListener('vooalto-orientacoes-change', change); root.removeEventListener('storage', storage); root.removeEventListener('focus', change); };
  }

  function logo() { return '<img class="vo-logo" src="' + LOGO + '" alt="Vooalto Uniformes" width="1400" height="437">'; }
  function header(title, subtitle, id, extra) {
    return '<header class="vo-header"><div class="vo-brand">' + logo() + '</div><div class="vo-header-meta"><span>ORIENTAÇÕES AO CLIENTE</span><strong>MODELO ' + String(id).padStart(2, '0') + '</strong></div></header><div class="vo-title-block ' + (extra || '') + '"><div class="vo-eyebrow">ANTES DE APROVAR</div><h1>' + title + '</h1>' + (subtitle ? '<p>' + subtitle + '</p>' : '') + '</div>';
  }
  function footer(id) { return '<footer class="vo-footer"><span><b>VOOALTO</b> UNIFORMES</span><span>MODELO ' + String(id).padStart(2, '0') + ' <b>•</b> 01</span></footer>'; }
  function number(i) { return String(i + 1).padStart(2, '0'); }
  function copy(text) { return text ? '<p>' + text + '</p>' : ''; }
  function block(i, type) {
    var t = TOPICOS[i];
    return '<section class="vo-block ' + (type || '') + '"><div class="vo-block-head"><span class="vo-icon">' + icon(t.icone) + '</span><h2>' + t.titulo + '</h2></div>' + copy(t.resumo) + '</section>';
  }
  function miniBlock(i, type) {
    var t = TOPICOS[i];
    return '<section class="vo-mini ' + (type || '') + '"><span class="vo-mini-num">' + number(i) + '</span><div><h2>' + t.titulo + '</h2>' + copy(t.resumo) + '</div></section>';
  }
  function note() { return '<aside class="vo-note"><span>' + icon('info') + '</span><p>Dúvidas? Fale com a Vooalto.</p></aside>'; }

  function shirt(type) {
    var baby = type === 'baby';
    var silhouette = baby ? 'M65 29 43 37 20 62 38 81 52 70 57 150Q82 158 107 150L112 70 126 81 144 62 121 37 99 29Q82 48 65 29Z' : 'M63 29 42 37 18 63 37 82 52 70 52 153H112V70L127 82 146 63 122 37 101 29Q82 46 63 29Z';
    return '<svg class="vo-shirt ' + (baby ? 'vo-baby' : 'vo-trad') + '" viewBox="0 0 164 180" fill="none" aria-hidden="true"><path d="' + silhouette + '" fill="white" stroke="#202838" stroke-width="2.3" stroke-linejoin="round"/><path d="M65 29q17 23 34 0M52 70l-2-18m62 18 2-18M53 145h58" stroke="#202838" stroke-width="1.3" stroke-linecap="round"/><path d="M59 36q23 19 46 0" stroke="#d4187a" stroke-width="1.3" stroke-linecap="round"/></svg>';
  }
  function figures(detail) {
    return '<div class="vo-figures"><figure>' + shirt('trad') + '<figcaption><b>TRADICIONAL</b>' + (detail ? '<span>Mais reta</span>' : '') + '</figcaption></figure><figure>' + shirt('baby') + '<figcaption><b>BABYLOOK</b>' + (detail ? '<span>Mais ajustada</span>' : '') + '</figcaption></figure></div>';
  }
  function grid(indexes, cls) { return '<div class="vo-grid vo-grid-five ' + (cls || '') + '">' + indexes.map(function (i) { return block(i); }).join('') + '</div>'; }

  function essential(id) {
    return header('Antes de aprovar<span>.</span>', '', id) + grid([0,1,2,3,4]) + note() + footer(id);
  }
  function checklist(id) {
    return header('Confira antes<br>de aprovar<span>.</span>', '', id) + '<div class="vo-checklist">' + TOPICOS.map(function (t, i) { return '<section><div class="vo-check"><span></span></div><div class="vo-check-content"><div class="vo-check-title"><span>' + number(i) + '</span><h2>' + t.titulo + '</h2></div>' + copy(t.resumo) + '</div></section>'; }).join('') + '</div>' + note() + footer(id);
  }
  function visual(id) {
    return header('O que conferir<span>?</span>', '', id) + '<div class="vo-visual-top">' + figures(false) + '</div>' + grid([0,1,2,3,4], 'vo-visual-grid') + note() + footer(id);
  }
  function comparison(id) {
    return header('Tradicional ×<br>Babylook<span>.</span>', '', id) + '<div class="vo-compare-panel">' + figures(true) + '<div class="vo-comparison-copy"><h2>' + TOPICOS[4].titulo + '</h2><p>O mesmo tamanho pode vestir diferente.</p></div></div>' + grid([0,1,2,3], 'vo-grid-four') + note() + footer(id);
  }
  function steps(id) {
    return header('Um passo antes<br>da produção<span>.</span>', '', id) + '<div class="vo-timeline">' + TOPICOS.map(function (t, i) { return '<section><div class="vo-timeline-num">' + number(i) + '</div><div><h2>' + t.titulo + '</h2>' + copy(t.resumo) + '</div></section>'; }).join('') + '</div>' + note() + footer(id);
  }
  function technical(id) {
    return header('Confira seu pedido<span>.</span>', '', id) + '<div class="vo-tech-table"><div class="vo-tech-row vo-tech-head"><span>PONTO</span><span>CONFERIDO</span></div>' + TOPICOS.map(function (t, i) { return '<section class="vo-tech-row"><div><b>' + number(i) + '</b><strong>' + t.titulo + '</strong></div><div class="vo-tech-status"><span class="vo-table-check" aria-hidden="true"></span>' + copy(t.resumo) + '</div></section>'; }).join('') + '</div>' + note() + footer(id);
  }
  function editorial(id) {
    return header('Tudo certo<span>?</span>', '', id, 'vo-title-editorial') + '<div class="vo-editorial-grid">' + TOPICOS.map(function (t, i) { return '<section><span>' + number(i) + '</span><h2>' + t.titulo + '</h2>' + copy(t.resumo) + '</section>'; }).join('') + '</div>' + note() + footer(id);
  }
  function compact(id) {
    return header('Confira em 5 pontos<span>.</span>', '', id) + '<div class="vo-compact-grid">' + TOPICOS.map(function (t, i) { return '<section><div><span>' + number(i) + '</span>' + icon(t.icone) + '</div><h2>' + t.titulo + '</h2>' + copy(t.resumo) + '</section>'; }).join('') + '</div>' + note() + footer(id);
  }
  function faq(id) {
    return header('Dúvidas rápidas<span>?</span>', '', id) + '<div class="vo-faq">' + TOPICOS.map(function (t, i) { return '<section><div class="vo-faq-q"><span>' + number(i) + '</span><h2>' + t.pergunta + '</h2><b>?</b></div><p>' + t.resposta + '</p></section>'; }).join('') + '</div>' + note() + footer(id);
  }
  function map(id) {
    return header('Seu pedido,<br>conferido<span>.</span>', '', id) + '<div class="vo-flow"><section><span>01</span><strong>CONFERIR</strong></section>' + icon('arrow') + '<section><span>02</span><strong>APROVAR</strong></section>' + icon('arrow') + '<section><span>03</span><strong>PRODUZIR</strong></section></div><div class="vo-map-grid">' + TOPICOS.map(function (_, i) { return miniBlock(i); }).join('') + '</div>' + note() + footer(id);
  }

  var LAYOUTS = { essential: essential, checklist: checklist, visual: visual, comparison: comparison, steps: steps, technical: technical, editorial: editorial, compact: compact, faq: faq, map: map };
  function render(id) { var m = model(id); return '<article class="vo-sheet vo-' + m.layout + '" data-modelo="' + m.id + '" aria-label="Modelo ' + m.id + ': ' + esc(m.nome) + '">' + LAYOUTS[m.layout](m.id) + '</article>'; }

  /* Controle FIXO do módulo: é aqui (salvo no navegador) que se decide
     manter ou não a página — a exportação não pergunta mais nada. Na ficha,
     logo abaixo, o botão alterna a posição: 1ª página ou última página. */
  function moduleControl(module, target) {
    if (!target) return;
    target.classList.add('vo-module-control');
    var posicao = module === 'ficha'
      ? '<div class="vo-posicao" role="group" aria-label="Posição da página de orientações na ficha técnica"><span class="vo-posicao-label">Posição</span><button type="button" data-vo-posicao="primeira" aria-pressed="false">1ª página</button><button type="button" data-vo-posicao="ultima" aria-pressed="false">Última página</button></div>'
      : '';
    target.innerHTML = '<div class="vo-module-row"><label><input type="checkbox" data-vo-toggle="' + module + '" aria-label="Manter a página de orientações no PDF"><span><strong>Incluir orientações no PDF</strong><small data-vo-current>Modelo 05 · Passo a passo</small></span></label><a href="../orientacoes/" target="_blank" rel="noopener" title="Ver os 10 modelos de orientação">Ver modelos ' + icon('external') + '</a></div>' + posicao;
    var input = target.querySelector('input');
    input.addEventListener('change', function () { var patch = {}; patch[module] = input.checked; setConfig(patch); });
    target.querySelectorAll('[data-vo-posicao]').forEach(function (button) {
      button.addEventListener('click', function () { setConfig({ fichaPosicao: button.getAttribute('data-vo-posicao') }); });
    });
  }

  function initModule(module) {
    if (!root.document) return null;
    if (modules[module]) return modules[module];
    var container = root.document.querySelector(module === 'ficha' ? '#pw' : '#preview-pages-container');
    var control = root.document.querySelector('[data-vo-control="' + module + '"]');
    if (!container || !control) return null;
    moduleControl(module, control);
    var host = root.document.getElementById('vo-attachment-' + module);
    if (!host) { host = root.document.createElement('div'); host.id = 'vo-attachment-' + module; host.className = 'vo-attachment'; host.hidden = true; container.appendChild(host); }
    var current = null, override = null, timer = null, busy = false;
    function posicaoAtual() { return module === 'ficha' ? fichaPosicao(getConfig()) : 'ultima'; }
    function alvoPrimeira() {
      var originals = Array.prototype.slice.call(container.querySelectorAll(module === 'ficha' ? '.folha,.folha-branca' : '.page'));
      if (!originals.length) return null;
      var first = originals[0];
      if (module !== 'ficha') return first;
      /* Na ficha cada folha tem um rótulo («— PÁGINA N —») logo antes dela:
         a página de orientações entra antes do rótulo, senão o «PÁGINA 1»
         ficaria por cima dela na tela (e a reordenação de páginas, que move
         folha+rótulo juntos, perderia a referência). */
      var label = root.document.getElementById('label_' + first.id);
      return label && label.parentNode === container ? label : first;
    }
    function noAlvo() {
      if (host.parentNode !== container) return false;
      if (posicaoAtual() === 'primeira') { var alvo = alvoPrimeira(); return !alvo || host.nextElementSibling === alvo; }
      return container.lastElementChild === host;
    }
    function position() {
      var originals = Array.prototype.slice.call(container.querySelectorAll(module === 'ficha' ? '.folha,.folha-branca' : '.page'));
      originals.forEach(function (el) { el.classList.remove('vo-before-attachment'); });
      host.classList.remove('vo-attachment--first');
      var visibles = originals.filter(function (el) { return !el.classList.contains('print-skip'); });
      if (posicaoAtual() === 'primeira') {
        host.classList.add('vo-attachment--first');
        var alvo = alvoPrimeira();
        if (alvo) { if (host.parentNode !== container || host.nextElementSibling !== alvo) container.insertBefore(host, alvo); }
        else if (host.parentNode !== container) container.appendChild(host);
        return;
      }
      if (host.parentNode !== container || container.lastElementChild !== host) container.appendChild(host);
      if (visibles.length) visibles[visibles.length - 1].classList.add('vo-before-attachment');
    }
    function update() {
      var config = getConfig(), m = model(config.model), input = control.querySelector('input'), currentEl = control.querySelector('[data-vo-current]');
      if (input) input.checked = config[module];
      if (currentEl) currentEl.textContent = 'Modelo ' + String(m.id).padStart(2, '0') + ' · ' + m.nome;
      Array.prototype.forEach.call(control.querySelectorAll('[data-vo-posicao]'), function (button) {
        var ativa = fichaPosicao(config) === button.getAttribute('data-vo-posicao');
        button.setAttribute('aria-pressed', ativa ? 'true' : 'false');
        button.classList.toggle('ativo', ativa);
        button.disabled = !config[module];
      });
      if (current !== m.id) { host.innerHTML = render(m.id); current = m.id; }
      host.hidden = override === null ? !config[module] : !override;
      position();
    }
    function finish() {
      if (timer) { root.clearTimeout(timer); timer = null; }
      if (override !== null) { override = null; update(); }
      busy = false;
    }
    function begin(include, format) {
      finish(); override = include === true; busy = format === 'png'; update();
      if (format === 'pdf') timer = root.setTimeout(finish, 300000);
    }
    function sheet() { return host.querySelector('.vo-sheet'); }
    function isBusy() { return busy; }
    var state = { host: host, update: update, position: position, posicao: posicaoAtual, begin: begin, finish: finish, sheet: sheet, isBusy: isBusy };
    modules[module] = state;
    update(); subscribe(update);
    if (typeof root.MutationObserver === 'function') {
      var observer = new root.MutationObserver(function () { if (!noAlvo()) position(); });
      observer.observe(container, { childList: true });
    }
    root.addEventListener('beforeprint', position);
    root.addEventListener('afterprint', function () { finish(); container.querySelectorAll('.vo-before-attachment').forEach(function (el) { el.classList.remove('vo-before-attachment'); }); });
    root.document.addEventListener('keydown', function (event) {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || String(event.key || '').toLowerCase() !== 'p') return;
      var fn = module === 'ficha' ? root.exportarPDF : root.printProposal;
      if (typeof fn !== 'function') return;
      event.preventDefault(); fn();
    }, true);
    return state;
  }

  /* Exportação SEM pergunta: vale o interruptor fixo do módulo, salvo neste
     navegador. Ligado, a página de orientações entra no PDF/PNG (na ficha, na
     posição escolhida — 1ª ou última página; no orçamento, por último);
     desligado, não entra. A escolha não é refeita a cada exportação. */
  function runExport(module, format, action) {
    var state = modules[module] || initModule(module);
    if (!state || !root.document) return typeof action === 'function' ? action(false, null) : false;
    if (state.isBusy()) return null;
    state.finish();
    var include = getConfig()[module] === true;
    state.begin(include, format);
    try {
      var result = typeof action === 'function' ? action(include, include ? state.sheet() : null) : include;
      if (result && typeof result.then === 'function') {
        return Promise.resolve(result).then(function (value) { if (format === 'png') state.finish(); return value; }, function (error) { state.finish(); throw error; });
      }
      if (format === 'png') state.finish();
      return result;
    } catch (error) { state.finish(); throw error; }
  }

  function position(module) { var state = modules[module]; if (state) state.position(); }

  var api = { KEY: KEY, MODELOS: MODELOS, TOPICOS: TOPICOS, model: model, getConfig: getConfig, setConfig: setConfig, subscribe: subscribe, icon: icon, esc: esc, render: render, initModule: initModule, runExport: runExport, confirmExport: runExport, position: position };
  root.VooaltoOrientacoes = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
