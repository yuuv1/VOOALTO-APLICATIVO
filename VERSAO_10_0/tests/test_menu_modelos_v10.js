'use strict';
/* V10.23 — Visualizador de modelos do menu lateral (menu_modelos/index.html).
   A página autônoma mostra os 10 modelos como prévias vivas, com botão
   “Escolher” que registra a escolha no navegador (localStorage). O botão 🎨
   do menu da Ficha Técnica abre esta página. */
const { JSDOM } = require('jsdom');
const fs = require('fs');
(async () => {
  const BASE = require('./_base').BASE;
  const html = fs.readFileSync(BASE + '/menu_modelos/index.html', 'utf-8');
  const oerr = [];
  const od = new JSDOM(html, { url: 'http://localhost:4800/menu_modelos/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = q => ({ matches:false, media:q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
      w.addEventListener('error', e => oerr.push(e.message));
    }
  });
  const ow = od.window, d = od.window.document;
  await new Promise(r => setTimeout(r, 700));
  let fail = 0;
  const t = (label, expr) => {
    try {
      const r = ow.eval(expr), ok = r !== undefined && r !== null && r !== false;
      console.log(ok ? '  [OK]' : '  [FAIL]', label, r !== undefined ? '-> ' + JSON.stringify(r).slice(0, 90) : '');
      if (!ok) fail++;
      return r;
    } catch (e) { fail++; console.log('  [ERR]', label, ':', e.message); return undefined; }
  };

  console.log('===== VISUALIZADOR DE MODELOS DO MENU (V10.23) =====');
  t('página independente (sem script externo)', `!document.querySelector('script[src]')`);
  t('grade dos modelos renderizada', `document.querySelectorAll('#ggGrid .gg-card').length`);
  t('são exatamente 10 modelos', `document.querySelectorAll('#ggGrid .gg-card').length === 10`);
  t('todos com botão “Escolher este”', `document.querySelectorAll('#ggGrid .gg-btns button.primary').length === 10`);
  t('todos com prévia viva (menu .mb)', `document.querySelectorAll('#ggGrid .gg-card .mb').length === 10`);
  t('cada menu tem logo, corpo e rodapé de ações', `document.querySelectorAll('#ggGrid .mb .mb-logo').length === 10 && document.querySelectorAll('#ggGrid .mb .mb-body').length >= 9 && document.querySelectorAll('#ggGrid .mb .mb-save').length === 10`);
  t('ações principais presentes em todos (Salvar / Baixar / PDF / PNG / Recibo / Mensagem)',
    `[/Salvar ficha/,/Baixar/,/PDF/,/PNG/,/Gerar recibo|Recibo/,/Copiar mensagem|Mensagem/].every(re => Array.from(document.querySelectorAll('#ggGrid .mb')).every(mb => re.test(mb.textContent)))`);
  t('conteúdo de sempre presente (Preenchimento rápido, Nova ficha, orientações, rascunho, Minhas fichas)',
    `[/Preenchimento rápido/,/Nova ficha/,/orientações no PDF/i,/Rascunho guardado às/,/Minhas fichas|Fichas salvas|Suas fichas/].every(re => Array.from(document.querySelectorAll('#ggGrid .mb')).every(mb => re.test(mb.textContent)))`);
  t('modelo 03 tem abas clicáveis', `document.querySelectorAll('#ggGrid .m3 .mb-tab').length === 3`);
  t('modelo 09 é o painel largo', `document.querySelector('#ggGrid .m9') !== null`);
  t('abas do modelo 03 trocam de painel (prévia interativa)',
    `(function(){const m3=document.querySelector('#ggGrid .m3'); const tab2=m3.querySelectorAll('.mb-tab')[1]; tab2.dispatchEvent(new window.MouseEvent('click',{bubbles:true})); return m3.querySelector('.mb-pane.on').getAttribute('data-i')==='2';})()`);

  t('escolha começa vazia', `document.getElementById('ggEscolha').classList.contains('vazia')`);
  t('escolher registra no navegador', `escolher(2); (JSON.parse(localStorage.getItem('vooalto_menu_lateral_modelo'))||{}).id === 2`);
  t('cartão escolhido ganha o selo', `document.getElementById('card-2').classList.contains('escolhido')`);
  t('banner mostra a escolha', `document.getElementById('ggEscolha').textContent.indexOf('Modelo 02') >= 0`);
  t('limpar escolha volta ao estado vazio', `limparEscolha(); document.getElementById('ggEscolha').classList.contains('vazia') && !document.getElementById('card-2').classList.contains('escolhido')`);

  t('modal abre grande', `abrirModal(4); document.getElementById('ggModal').classList.contains('vis') && document.getElementById('gmRight').textContent.indexOf('Painel de status') >= 0`);
  t('Esc fecha o modal', `document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape'})); !document.getElementById('ggModal').classList.contains('vis')`);
  t('tema da página alterna', `setTema('claro'); document.documentElement.getAttribute('data-tema') === 'claro'; setTema('escuro'); document.documentElement.getAttribute('data-tema')`);

  if (oerr.length) { fail++; console.log('  [FAIL] nenhum erro de página -> ' + JSON.stringify(oerr.slice(0, 3))); }
  else console.log('  page errors: none ✓');

  console.log(fail ? `\n═══ VISUALIZADOR DO MENU: ${fail} FALHA(S) ═══` : '\n═══ VISUALIZADOR DO MENU: tudo OK ═══');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
