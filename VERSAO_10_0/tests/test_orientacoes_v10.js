'use strict';
/* Página opcional de orientações: galeria, modelos A4 e integração com os PDFs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { BASE } = require('./_base');

const shared = fs.readFileSync(path.join(BASE, 'assets/orientacoes.js'), 'utf8');
const gallery = fs.readFileSync(path.join(BASE, 'assets/orientacoes-gallery.js'), 'utf8');
const galleryHtml = fs.readFileSync(path.join(BASE, 'orientacoes/index.html'), 'utf8');
const css = fs.readFileSync(path.join(BASE, 'assets/orientacoes.css'), 'utf8');

function dom(html, url) {
  const d = new JSDOM(html, { url: url || 'http://localhost:4800/orientacoes/', runScripts: 'outside-only', pretendToBeVisual: true });
  d.window.eval(shared);
  return d;
}
function click(el) { el.dispatchEvent(new el.ownerDocument.defaultView.MouseEvent('click', { bubbles: true })); }
function ok(label) { console.log('  [OK]', label); }

(async function () {
  console.log('===== ORIENTAÇÕES AO CLIENTE =====');
  const d = dom(galleryHtml);
  const w = d.window, doc = w.document, api = w.VooaltoOrientacoes;
  w.print = () => {};
  w.eval(gallery);

  assert.equal(api.MODELOS.length, 10);
  assert.equal(api.model(999).id, 5);
  assert.equal(api.MODELOS.find(m => m.recomendado).id, 5);
  assert.equal(doc.querySelector('.model-card[data-model="5"]').classList.contains('selected'), true);
  assert.equal(doc.querySelector('.model-card[data-model="1"]').classList.contains('selected'), false);
  assert.equal(api.TOPICOS.length, 5);
  assert.equal(api.TOPICOS[0].titulo, 'Confira tecidos e prazos.');
  assert.equal(api.TOPICOS[1].titulo, 'Confira aplicações e arte.');
  assert.equal(api.TOPICOS[0].resumo, '');
  assert.equal(api.TOPICOS[1].resumo, '');
  assert.equal(new Set(api.MODELOS.map(m => m.layout)).size, 10);
  assert.equal(doc.querySelectorAll('.model-card').length, 10);
  assert.equal(doc.querySelectorAll('.model-card .vo-logo').length, 10);
  assert.equal(doc.querySelectorAll('.model-card .vo-sheet').length, 10);
  for (const m of api.MODELOS) {
    const text = api.render(m.id).replace(/<[^>]*>/g, ' ');
    assert.match(text, /Confira tecidos e prazos/i, m.nome);
    assert.match(text, /Confira aplicações e arte/i, m.nome);
    assert.match(text, /prazo/i, m.nome);
    assert.match(text, /tecido/i, m.nome);
    assert.match(text, /aplica/i, m.nome);
    assert.match(text, /grade/i, m.nome);
    assert.match(text, /babylook/i, m.nome);
    assert.match(text, /tradicional/i, m.nome);
    assert.match(text, /ajustada|ajustad/i, m.nome);
    assert.match(text, /reta/i, m.nome);
    assert.doesNotMatch(text, /frete|sublima|mockup|acabamento|técnica|cores/i, m.nome);
  }
  assert.match(css, /background:#fff!important/);
  assert.match(css, /\.vo-attachment\[hidden\]\{display:none!important\}/);
  ok('10 layouts distintos, logo real e todos os temas em cada página branca');

  assert.deepEqual(JSON.parse(JSON.stringify(api.getConfig())), { model: 5, ficha: false, orcamento: false, chosen: true });
  assert.equal(doc.querySelector('[data-toggle="ficha"]').checked, false);
  assert.equal(doc.querySelector('[data-toggle="orcamento"]').checked, false);
  doc.querySelector('[data-toggle="ficha"]').click();
  assert.equal(api.getConfig().ficha, true);
  assert.equal(api.getConfig().orcamento, false);
  doc.querySelector('[data-toggle="orcamento"]').click();
  assert.equal(api.getConfig().orcamento, true);
  doc.querySelector('[data-toggle="ficha"]').click();
  assert.equal(api.getConfig().ficha, false);
  assert.equal(api.getConfig().orcamento, true);
  ok('modelo 05 vem escolhido; inclusão começa desligada e é independente entre ficha e orçamento');

  const legacy = dom('<div></div>');
  legacy.window.localStorage.setItem(api.KEY, JSON.stringify({ model: 1, ficha: true, orcamento: false, chosen: false }));
  assert.deepEqual(JSON.parse(JSON.stringify(legacy.window.VooaltoOrientacoes.getConfig())), { model: 5, ficha: true, orcamento: false, chosen: true });
  legacy.window.VooaltoOrientacoes.setConfig({ model: 8, chosen: true });
  assert.equal(legacy.window.VooaltoOrientacoes.getConfig().model, 8);
  legacy.window.close();
  ok('configuração antiga migra para o modelo 05 sem perder a preferência de inclusão');

  click(doc.querySelector('[data-filter="organizados"]'));
  assert.equal(doc.querySelectorAll('.model-card').length, 3);
  click(doc.querySelector('[data-filter="visuais"]'));
  assert.equal(doc.querySelectorAll('.model-card').length, 4);
  click(doc.querySelector('[data-filter="todos"]'));
  const search = doc.getElementById('searchModels');
  search.value = 'babylook'; search.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(doc.querySelectorAll('.model-card').length, 1);
  assert.equal(doc.querySelector('.model-card').dataset.model, '4');
  search.value = 'inexistente'; search.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(doc.getElementById('emptyState').hidden, false);
  click(doc.getElementById('clearSearch'));
  assert.equal(doc.querySelectorAll('.model-card').length, 10);
  ok('filtros, busca e estado vazio funcionam');

  click(doc.querySelector('[data-open="4"]'));
  assert.equal(doc.getElementById('previewDialog').hidden, false);
  assert.equal(doc.querySelector('#previewSheet .vo-sheet').dataset.modelo, '4');
  click(doc.getElementById('useModel'));
  assert.equal(api.getConfig().model, 4);
  assert.equal(api.getConfig().chosen, true);
  assert.equal(doc.querySelector('.model-card[data-model="4"]').classList.contains('selected'), true);
  click(doc.querySelector('[data-close="preview"].dialog-close'));
  assert.equal(doc.getElementById('previewDialog').hidden, true);
  click(doc.getElementById('compareButton'));
  assert.equal(doc.getElementById('compareDialog').hidden, false);
  doc.getElementById('compareB').value = '10'; doc.getElementById('compareB').dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(doc.querySelector('#compareSheetB .vo-sheet').dataset.modelo, '10');
  click(doc.querySelector('[data-close="compare"].dialog-close'));
  assert.equal(doc.getElementById('compareDialog').hidden, true);
  ok('prévia, seleção, fechar e comparação lado a lado funcionam');

  let printed = 0; w.print = () => { printed++; };
  click(doc.getElementById('downloadAll'));
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(doc.querySelectorAll('#printArea .vo-sheet').length, 10);
  assert.equal(printed, 1);
  click(doc.querySelector('[data-open="1"]'));
  click(doc.getElementById('downloadModel'));
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(doc.querySelectorAll('#printArea .vo-sheet').length, 1);
  assert.equal(doc.querySelector('#printArea .vo-sheet').dataset.modelo, '1');
  assert.equal(printed, 2);
  ok('impressão/PDF pode conter os 10 modelos ou apenas o selecionado');
  d.window.close();

  for (const module of ['ficha', 'orcamento']) {
    const page = module === 'ficha' ? '<div id="pw"><div class="folha" id="folha1"></div></div>' : '<div id="preview-pages-container"><div class="page" id="printable-a4-page-1"></div></div>';
    const m = dom('<div data-vo-control="' + module + '"></div>' + page, 'http://localhost:4800/' + (module === 'ficha' ? 'criador_ficha_tecnica/' : 'criador_orcamento/'));
    const mw = m.window, md = m.window.document, ma = mw.VooaltoOrientacoes;
    const instance = ma.initModule(module);
    assert.ok(instance);
    assert.equal(instance.host.hidden, true);
    assert.equal(instance.host.querySelector('.vo-sheet').dataset.modelo, '5');
    assert.match(md.querySelector('[data-vo-current]').textContent, /Modelo 05 · Passo a passo/);
    assert.equal(instance.host.parentElement.lastElementChild, instance.host);
    const original = md.querySelector(module === 'ficha' ? '.folha' : '.page');
    assert.equal(original.classList.contains('vo-before-attachment'), true);
    md.querySelector('[data-vo-toggle]').click();
    assert.equal(instance.host.hidden, false);
    assert.equal(ma.getConfig()[module], true);
    ma.setConfig({ model: 8 });
    assert.equal(instance.host.querySelector('.vo-sheet').dataset.modelo, '8');
    md.querySelector('[data-vo-toggle]').click();
    assert.equal(instance.host.hidden, true);
    assert.equal(ma.getConfig()[module], false);

    ma.setConfig({ model: 5 });
    let calls = 0;
    const first = ma.confirmExport(module, 'pdf', (include, sheet) => { calls++; assert.equal(include, true); assert.equal(instance.host.hidden, false); assert.equal(sheet.dataset.modelo, '5'); return 'sim'; });
    assert.equal(md.querySelectorAll('.vo-export-dialog').length, 1);
    assert.match(md.querySelector('#vo-export-title').textContent, /Adicionar a página de orientações/);
    assert.match(md.querySelector('[data-vo-export-model]').textContent, /05 · Passo a passo/);
    assert.equal(md.activeElement.dataset.voChoice, 'no');
    assert.equal(ma.confirmExport(module, 'pdf', () => calls++), null);
    click(md.querySelector('[data-vo-choice="yes"]'));
    assert.equal(await first, 'sim');
    assert.equal(calls, 1);
    assert.equal(ma.getConfig()[module], false);
    assert.equal(instance.host.hidden, false);
    mw.dispatchEvent(new mw.Event('afterprint'));
    assert.equal(instance.host.hidden, true);

    const second = ma.confirmExport(module, 'pdf', (include, sheet) => { calls++; assert.equal(include, false); assert.equal(sheet, null); assert.equal(instance.host.hidden, true); return 'não'; });
    assert.equal(md.querySelectorAll('.vo-export-dialog').length, 1);
    click(md.querySelector('[data-vo-choice="no"]'));
    assert.equal(await second, 'não');
    assert.equal(calls, 2);
    assert.equal(ma.getConfig()[module], false);
    mw.dispatchEvent(new mw.Event('afterprint'));

    const third = ma.confirmExport(module, 'pdf', () => calls++);
    md.dispatchEvent(new mw.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(await third, null);
    assert.equal(calls, 2);
    assert.equal(md.querySelectorAll('.vo-export-dialog').length, 0);

    md.querySelector('[data-vo-toggle]').click();
    const fourth = ma.confirmExport(module, 'pdf', (include) => { assert.equal(include, false); assert.equal(instance.host.hidden, true); return true; });
    click(md.querySelector('[data-vo-choice="no"]'));
    assert.equal(await fourth, true);
    assert.equal(ma.getConfig()[module], true);
    mw.dispatchEvent(new mw.Event('afterprint'));
    assert.equal(instance.host.hidden, false);
    md.querySelector('[data-vo-toggle]').click();

    let finishPng;
    const png = ma.confirmExport(module, 'png', (include, sheet) => { assert.equal(include, true); assert.equal(sheet.dataset.modelo, '5'); assert.equal(instance.host.hidden, false); return new Promise(resolve => { finishPng = resolve; }); });
    assert.match(md.querySelector('#vo-export-description').textContent, /imagem extra/);
    click(md.querySelector('[data-vo-choice="yes"]'));
    assert.equal(instance.host.hidden, false);
    assert.equal(ma.getConfig()[module], false);
    assert.equal(ma.confirmExport(module, 'png', () => {}), null);
    finishPng('png');
    assert.equal(await png, 'png');
    assert.equal(instance.host.hidden, true);

    const extra = md.createElement('div'); extra.className = module === 'ficha' ? 'folha' : 'page'; extra.id = module === 'ficha' ? 'folha_2' : 'printable-a4-page-2'; instance.host.before(extra);
    extra.classList.add('print-skip'); ma.position(module);
    assert.equal(original.classList.contains('vo-before-attachment'), true);
    assert.equal(extra.classList.contains('vo-before-attachment'), false);
    assert.equal(instance.host.parentElement.lastElementChild, instance.host);

    let shortcut = 0; mw[module === 'ficha' ? 'exportarPDF' : 'printProposal'] = () => shortcut++;
    const key = new mw.KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true });
    md.dispatchEvent(key);
    assert.equal(key.defaultPrevented, true);
    assert.equal(shortcut, 1);
    m.window.close();
  }
  ok('Ficha e Orçamento confirmam cada exportação, sem alterar a opção padrão; PDF e PNG respeitam Sim/Não');

  for (const p of ['criador_ficha_tecnica/index.html', 'criador_orcamento/index.html']) {
    const html = fs.readFileSync(path.join(BASE, p), 'utf8');
    assert.match(html, /assets\/orientacoes\.css/);
    assert.match(html, /assets\/orientacoes\.js/);
    assert.match(html, /data-vo-control=/);
    assert.match(html, new RegExp('confirmExport\\(\'' + (p.includes('ficha') ? 'ficha' : 'orcamento') + '\',\'pdf'));
    assert.match(html, new RegExp('confirmExport\\(\'' + (p.includes('ficha') ? 'ficha' : 'orcamento') + '\',\'png'));
  }
  assert.match(fs.readFileSync(path.join(BASE, 'index.html'), 'utf8'), /abrirOrientacoes\(\)/);
  assert.match(css, /\.vo-export-dialog\{display:none!important\}/);
  ok('shell e módulos oferecem acesso à galeria sem alterar a entrada padrão do app');
})().catch(error => { console.error(error); process.exitCode = 1; });
