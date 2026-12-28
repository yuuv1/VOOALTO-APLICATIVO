/* Galeria de modelos — Vooalto Uniformes. */
(function () {
  'use strict';
  var api = window.VooaltoOrientacoes;
  if (!api) return;
  var $ = function (id) { return document.getElementById(id); };
  var grid = $('modelGrid'), search = $('searchModels'), filter = 'todos', active = api.getConfig().model, compareA = api.getConfig().model, compareB = api.getConfig().model === 1 ? 2 : 1;
  var hosts = [], observer = null, toastTimer = null, lastFocus = null, printIds = null, printTitle = null;
  var openDialog = null;

  function icons(scope) { (scope || document).querySelectorAll('[data-icon]').forEach(function (el) { el.innerHTML = api.icon(el.getAttribute('data-icon')); }); }
  function fit(host) {
    if (!host || !host.getBoundingClientRect) return;
    var width = host.getBoundingClientRect().width || host.clientWidth;
    if (width) host.style.setProperty('--sheet-scale', String(width / 794));
  }
  function observe(host) { if (hosts.indexOf(host) < 0) hosts.push(host); fit(host); if (observer) observer.observe(host); }
  function mount(host, id) { if (!host) return; host.innerHTML = api.render(id); observe(host); }
  function card(modelo) {
    var config = api.getConfig(), selected = config.chosen && config.model === modelo.id;
    var badge = selected ? '<span class="card-badge selected">' + api.icon('check') + ' Escolhido</span>' : (modelo.recomendado ? '<span class="card-badge recommended"><i></i> Recomendado</span>' : '<span class="card-badge">' + String(modelo.id).padStart(2, '0') + '</span>');
    return '<article class="model-card' + (selected ? ' selected' : '') + '" data-model="' + modelo.id + '"><button type="button" class="card-preview" data-open="' + modelo.id + '" aria-label="Visualizar modelo ' + modelo.id + ': ' + api.esc(modelo.nome) + '">' + badge + '<span class="card-type">' + api.esc(modelo.tag) + '</span><div class="sheet-host" data-sheet="' + modelo.id + '"></div></button><div class="card-info"><div class="card-heading"><h3 title="' + api.esc(modelo.nome) + '"><span>' + String(modelo.id).padStart(2, '0') + '.</span> ' + api.esc(modelo.nome) + '</h3></div><p title="' + api.esc(modelo.detalhe) + '">' + api.esc(modelo.detalhe) + '</p><div class="card-footer"><span>A4 · 1 página</span><button type="button" data-open="' + modelo.id + '" aria-label="Visualizar ' + api.esc(modelo.nome) + '">Visualizar ' + api.icon('arrow') + '</button></div></div></article>';
  }
  function renderCards() {
    var term = (search.value || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    var models = api.MODELOS.filter(function (m) {
      var hay = (m.nome + ' ' + m.tag + ' ' + m.detalhe + ' ' + m.id).toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return (filter === 'todos' || m.categoria === filter) && (!term || hay.indexOf(term) >= 0);
    });
    if (observer) hosts.filter(function (h) { return grid.contains(h); }).forEach(function (h) { observer.unobserve(h); });
    hosts = hosts.filter(function (h) { return !grid.contains(h); });
    grid.innerHTML = models.map(card).join('');
    $('emptyState').hidden = models.length > 0;
    grid.querySelectorAll('[data-sheet]').forEach(function (h) { mount(h, Number(h.getAttribute('data-sheet'))); });
    grid.querySelectorAll('[data-open]').forEach(function (button) { button.addEventListener('click', function () { openPreview(Number(button.getAttribute('data-open'))); }); });
  }
  function setFilter(value) {
    filter = value;
    document.querySelectorAll('[data-filter]').forEach(function (el) { var yes = el.getAttribute('data-filter') === value; el.classList.toggle('active', yes); el.setAttribute('aria-pressed', yes ? 'true' : 'false'); });
    renderCards();
  }
  function refreshConfig() {
    var config = api.getConfig(), status = $('selectionStatus');
    document.querySelectorAll('[data-toggle]').forEach(function (el) { el.checked = config[el.getAttribute('data-toggle')]; });
    var targets = [];
    if (config.ficha) targets.push('Ficha técnica (' + (config.fichaPosicao === 'primeira' ? '1ª página' : 'última página') + ')');
    if (config.orcamento) targets.push('Orçamento');
    status.classList.toggle('applied', targets.length > 0);
    status.lastElementChild.textContent = targets.length ? 'Prévia ativada: ' + targets.join(' + ') : (config.chosen ? 'Modelo ' + String(config.model).padStart(2, '0') + ' escolhido · inclusão opcional' : 'Nenhum modelo aplicado');
    updateUseButton();
  }
  function updateUseButton() {
    var config = api.getConfig(), button = $('useModel');
    var chosen = config.chosen && config.model === active;
    button.innerHTML = api.icon(chosen ? 'check' : 'layers') + '<span>' + (chosen ? 'Modelo escolhido' : 'Usar este modelo') + '</span>';
    button.setAttribute('aria-pressed', chosen ? 'true' : 'false');
  }
  function notify(message) { var el = $('toast'); el.innerHTML = api.icon('check') + '<span>' + api.esc(message) + '</span>'; el.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('visible'); }, 3000); }
  function closeMenu() { $('sidebar').classList.remove('open'); $('sidebarBackdrop').classList.remove('open'); }
  function openMenu() { $('sidebar').classList.add('open'); $('sidebarBackdrop').classList.add('open'); }
  function showDialog(id) {
    if (openDialog && openDialog !== id) $(openDialog).hidden = true;
    if (!openDialog || openDialog !== id) lastFocus = document.activeElement;
    openDialog = id;
    $(id).hidden = false;
    document.body.style.overflow = 'hidden';
    closeMenu();
    var dialog = $(id).querySelector('[role="dialog"]');
    if (dialog) dialog.focus();
    setTimeout(function () { hosts.forEach(fit); }, 10);
  }
  function closeDialog(id) {
    if (id && !/Dialog$/.test(id)) id += 'Dialog';
    if (id && openDialog !== id) return;
    if (openDialog) $(openDialog).hidden = true;
    openDialog = null; document.body.style.overflow = '';
    if (lastFocus && lastFocus.isConnected && typeof lastFocus.focus === 'function') lastFocus.focus();
    else if (openDialog === null) { var fallback = document.querySelector('[data-open="' + active + '"]'); if (fallback) fallback.focus(); }
  }
  function openPreview(id) {
    active = api.model(id).id;
    var m = api.model(active);
    $('previewKicker').textContent = 'MODELO ' + String(active).padStart(2, '0') + ' / 10';
    $('previewTitle').innerHTML = api.esc(m.nome) + '<span>.</span>';
    $('previewTag').textContent = m.tag.toUpperCase();
    $('previewDescription').textContent = m.descricao;
    mount($('previewSheet'), active); updateUseButton(); showDialog('previewDialog');
  }
  function movePreview(step) { var id = active + step; if (id < 1) id = 10; if (id > 10) id = 1; openPreview(id); }
  function populateCompare() {
    var options = api.MODELOS.map(function (m) { return '<option value="' + m.id + '">' + String(m.id).padStart(2, '0') + ' · ' + api.esc(m.nome) + '</option>'; }).join('');
    $('compareA').innerHTML = options; $('compareB').innerHTML = options;
    $('compareA').value = String(compareA); $('compareB').value = String(compareB);
    mount($('compareSheetA'), compareA); mount($('compareSheetB'), compareB);
  }
  function openCompare() { populateCompare(); showDialog('compareDialog'); }
  function printModels(ids) {
    printIds = ids || api.MODELOS.map(function (m) { return m.id; });
    var area = $('printArea');
    area.innerHTML = printIds.map(api.render).join('');
    printTitle = document.title;
    document.title = printIds.length === 1 ? 'Vooalto - Orientações - Modelo ' + String(printIds[0]).padStart(2, '0') : 'Vooalto - Orientações - 10 modelos';
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { window.print(); }); else window.print();
  }
  function preparePrint() { if (!$('printArea').children.length) $('printArea').innerHTML = api.MODELOS.map(function (m) { return api.render(m.id); }).join(''); }
  function restorePrint() { if (printTitle) { document.title = printTitle; printTitle = null; } if (printIds) { $('printArea').innerHTML = ''; printIds = null; } }

  if (window.ResizeObserver) observer = new ResizeObserver(function (entries) { entries.forEach(function (entry) { fit(entry.target); }); });
  icons(); renderCards(); refreshConfig();
  document.querySelectorAll('[data-filter]').forEach(function (el) { el.addEventListener('click', function () { setFilter(el.getAttribute('data-filter')); }); });
  search.addEventListener('input', renderCards);
  $('clearSearch').addEventListener('click', function () { search.value = ''; setFilter('todos'); search.focus(); });
  document.querySelectorAll('[data-toggle]').forEach(function (el) { el.addEventListener('change', function () { var patch = {}; patch[el.getAttribute('data-toggle')] = el.checked; api.setConfig(patch); var label = el.getAttribute('data-toggle') === 'ficha' ? 'ficha técnica' : 'orçamento'; notify(el.checked ? 'Prévia da página ativada na ' + label + '.' : 'Prévia da página desativada na ' + label + '.'); }); });
  api.subscribe(function () { refreshConfig(); renderCards(); });
  $('openMenu').addEventListener('click', openMenu); $('closeMenu').addEventListener('click', closeMenu); $('sidebarBackdrop').addEventListener('click', closeMenu);
  $('navModels').addEventListener('click', function () { closeMenu(); search.value = ''; setFilter('todos'); $('modelsTitle').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('navHelp').addEventListener('click', function () { showDialog('helpDialog'); }); $('topHelp').addEventListener('click', function () { showDialog('helpDialog'); });
  $('compareButton').addEventListener('click', openCompare);
  $('compareA').addEventListener('change', function () { compareA = Number(this.value); mount($('compareSheetA'), compareA); });
  $('compareB').addEventListener('change', function () { compareB = Number(this.value); mount($('compareSheetB'), compareB); });
  $('previousModel').addEventListener('click', function () { movePreview(-1); }); $('nextModel').addEventListener('click', function () { movePreview(1); });
  $('useModel').addEventListener('click', function () { api.setConfig({ model: active, chosen: true }); notify('Modelo ' + String(active).padStart(2, '0') + ' escolhido. A inclusão no PDF continua opcional.'); });
  $('downloadAll').addEventListener('click', function () { printModels(); }); $('downloadModel').addEventListener('click', function () { printModels([active]); });
  document.querySelectorAll('[data-close]').forEach(function (el) { el.addEventListener('click', function () { closeDialog(el.getAttribute('data-close')); }); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (openDialog) closeDialog(openDialog); else closeMenu(); }
    if (e.key === '/' && !openDialog && document.activeElement !== search && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); search.focus(); }
    if (openDialog === 'previewDialog' && e.key === 'ArrowRight') { e.preventDefault(); movePreview(1); }
    if (openDialog === 'previewDialog' && e.key === 'ArrowLeft') { e.preventDefault(); movePreview(-1); }
    if (e.key === 'Tab' && openDialog) {
      var focusable = $(openDialog).querySelectorAll('button:not([disabled]),a[href],input,select,[tabindex="0"]');
      if (!focusable.length) return;
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === $(openDialog).querySelector('[role="dialog"]'))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener('resize', function () { hosts.forEach(fit); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { hosts.forEach(fit); });
  window.addEventListener('beforeprint', preparePrint); window.addEventListener('afterprint', restorePrint);
  document.querySelectorAll('[data-app-link]').forEach(function (a) { if (/\/functions\/v1\/site/i.test(location.pathname)) a.href = '../?modulo=' + a.getAttribute('data-app-link'); a.addEventListener('click', function (e) { if (window.parent && window.parent !== window) { e.preventDefault(); window.parent.postMessage({ type: 'vooalto-switch-tab', tab: a.getAttribute('data-app-link') }, location.origin); } }); });
  window.VooaltoGaleriaOrientacoes = { openPreview: openPreview, openCompare: openCompare, renderCards: renderCards, printModels: printModels };
})();
