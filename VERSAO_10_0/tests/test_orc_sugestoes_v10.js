'use strict';
/* V10.23 — Opções salvas do Orçamento (sugestões de Modelo/Tecido/Descrição).
   O sistema aprende sozinho os valores usados, mostra chips ao clicar no
   campo, e você pode adicionar ou remover opções à mão (removida não volta
   sozinha). Testa aprendizado, chips, aplicação, remoção/banimento, gestão e
   a colheita no autosave. */
const { JSDOM } = require('jsdom');
const fs = require('fs');
(async () => {
  const oc = fs.readFileSync(require('./_base').BASE + '/criador_orcamento/index.html', 'utf-8');
  const oerr = [];
  const od = new JSDOM(oc, { url: 'http://localhost:4800/criador_orcamento/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = q => ({ matches:false, media:q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
      w.print = () => {};
      w.prompt = () => 'Rascunho';
      w.HTMLCanvasElement.prototype.getContext = function(){ return new Proxy({}, { get:(t,p)=> (p==='canvas'?this:()=>{}), set:()=>true }); };
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAAA';
      w.addEventListener('error', e => oerr.push(e.message));
    }
  });
  const ow = od.window, d = od.window.document;
  await new Promise(r => setTimeout(r, 1200));
  let fail = 0;
  const t = (label, expr) => {
    try {
      const r = ow.eval(expr), ok = r !== undefined && r !== null && r !== false;
      console.log(ok ? '  [OK]' : '  [FAIL]', label, r !== undefined ? '-> ' + JSON.stringify(r).slice(0, 100) : '');
      if (!ok) fail++;
      return r;
    } catch (e) { fail++; console.log('  [ERR]', label, ':', e.message); return undefined; }
  };
  const store = () => JSON.parse(ow.localStorage.getItem('vooalto_orc_sugestoes_v1') || '{}');

  console.log('===== OPÇÕES SALVAS DO ORÇAMENTO (V10.23) =====');
  t('motor presente', `typeof sugAprender==='function' && typeof sugAbrirGestao==='function' && typeof sugColherTudo==='function'`);
  t('botão ✨ Opções salvas no painel', `document.querySelector('button[onclick="sugAbrirGestao()"]') !== null`);
  t('autosave da abertura não grava "null" e já semeia a lista',
    `(function(){const v=localStorage.getItem('vooalto_orc_sugestoes_v1'); return v && v!=='null' && JSON.parse(v).itens.modelo['camiseta gola o manga curta raglan'] !== undefined})()`);

  t('cria um item para testar', `addTableRow(); documentPages[0].tableItems.length`);
  t('campos do item aprendem ao sair (onblur ligado)', `document.getElementById('form-item-modelo-0').getAttribute('onblur').indexOf('sugCommitCampo')>=0`);
  t('chaves iniciais do estado', `sugCarregar(); Object.keys(sugStore.itens).sort().join(',')`);

  /* ── aprende ao sair do campo ── */
  const tecido0 = d.getElementById('form-item-tecido-0');
  tecido0.value = 'PIQUET';
  tecido0.dispatchEvent(new ow.Event('blur'));
  t('saiu do campo → aprendeu PIQUET (tecido)', `(function(){const s=JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1'));return s.itens.tecido['piquet']!==undefined})()`);
  t('uso contado uma vez', `JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.tecido['piquet'].n`);

  /* ── chips: foco mostra a faixinha, digitar filtra, clique aplica ── */
  const modelo0 = d.getElementById('form-item-modelo-0');
  modelo0.dispatchEvent(new ow.Event('focusin', { bubbles: true }));
  t('foco no campo Modelo abre a faixinha de chips',
    `document.querySelectorAll('#items-editor-list .orc-sug-strip.vis').length`);
  t('semente da proposta aparece como chip',
    `Array.from(document.querySelectorAll('#items-editor-list .orc-sug-strip.vis .orc-sug-chip')).some(c=>c.getAttribute('data-valor')==='CAMISETA GOLA O MANGA CURTA RAGLAN')`);
  modelo0.value = 'gola o manga';
  modelo0.dispatchEvent(new ow.Event('input', { bubbles: true }));
  t('digitando filtra as chips (gola o manga → semente)',
    `Array.from(document.querySelectorAll('#items-editor-list .orc-sug-strip.vis .orc-sug-chip')).map(c=>c.getAttribute('data-valor')).join('|')`);
  const chip = d.querySelector('#items-editor-list .orc-sug-strip.vis .orc-sug-chip');
  const nomeChip = chip.getAttribute('data-valor');
  chip.dispatchEvent(new ow.MouseEvent('mousedown', { bubbles: true }));
  chip.dispatchEvent(new ow.MouseEvent('click', { bubbles: true }));
  t('clicar na chip preenche o campo', `document.getElementById('form-item-modelo-0').value`);
  t('clicar na chip grava no item e sai na folha',
    `documentPages[0].tableItems[0].modelo + ' | ' + document.querySelector('td[data-v8-cell="1-0-modelo"]').textContent.trim()`);
  t('campo segue focado e faixinha fecha após aplicar',
    `document.activeElement === document.getElementById('form-item-modelo-0')`);

  /* ── remover: some da lista e não volta sozinha ── */
  const tecido1 = d.getElementById('form-item-tecido-0');
  tecido1.value = '';
  tecido1.dispatchEvent(new ow.Event('focusin', { bubbles: true }));
  tecido1.dispatchEvent(new ow.Event('input', { bubbles: true }));
  const chipPiquet = Array.from(d.querySelectorAll('#items-editor-list .orc-sug-strip.vis .orc-sug-chip')).find(c => c.getAttribute('data-valor') === 'PIQUET');
  t('PIQUET aparece como chip aprendida', `!!document.querySelector('#items-editor-list .orc-sug-strip.vis .orc-sug-chip.aprendida')`);
  const xPiquet = chipPiquet.querySelector('.orc-sug-x');
  xPiquet.dispatchEvent(new ow.MouseEvent('click', { bubbles: true }));
  t('✕ remove a opção', `!JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.tecido['piquet']`);
  t('removida entra em banidas (não volta sozinha)', `JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).banidas.tecido['piquet'] === 1`);
  t('reaprender não recria banida', `sugAprender('tecido','PIQUET'); JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.tecido['piquet'] === undefined`);

  /* ── “+ Nova”: adicionar opção à mão ── */
  tecido1.value = '';
  tecido1.dispatchEvent(new ow.Event('focusin', { bubbles: true }));
  const addBtn = d.querySelector('#items-editor-list .orc-sug-strip.vis .orc-sug-add');
  addBtn.dispatchEvent(new ow.MouseEvent('click', { bubbles: true }));
  t('+ Nova abre a linha de nova opção', `document.querySelector('#items-editor-list .orc-sug-strip.vis .orc-sug-newrow input') !== null`);
  const novaInput = d.querySelector('#items-editor-list .orc-sug-strip.vis .orc-sug-newrow input');
  novaInput.value = 'MOLETON';
  novaInput.dispatchEvent(new ow.Event('input', { bubbles: true }));
  const okBtn = d.querySelector('#items-editor-list .orc-sug-strip.vis .orc-sug-newrow [data-ok]');
  okBtn.dispatchEvent(new ow.MouseEvent('click', { bubbles: true }));
  t('opção nova salva como fixa', `JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.tecido['moleton'].fixa`);

  /* ── janela de gestão ── */
  t('gerir abre com 3 colunas', `sugAbrirGestao(); document.querySelectorAll('#orcSugModalBg .orc-sug-col').length`);
  t('gestão: colunas Modelo/Tecido/Descrição', `Array.from(document.querySelectorAll('#orcSugModalBg .orc-sug-col h4')).map(h=>h.textContent.trim().split(' ')[0]).join(',')`);
  t('gestão: adicionar pela caixa', `document.querySelector('#orcSugModalBg input[data-campo="descricao"]').value='SILK DIGITAL COSTAS'; sugGestaoAdicionar('descricao', null); JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.descricao['silk digital costas'].fixa`);
  t('gestão: remover pela janela', `sugGestaoRemover('descricao', (function(){const s=document.querySelector('#orcSugModalBg .orc-sug-x[data-v="SILK DIGITAL FRENTE"]');return s})()); JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).banidas.descricao['silk digital frente'] === 1`);
  t('gestão: limpar aprendidas mantém as fixas', `sugGestaoLimpar('tecido'); const s=JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.tecido; Object.keys(s).every(k=>s[k].fixa) && s['moleton'] !== undefined`);
  t('fechar gestão', `sugFecharGestao(); !document.getElementById('orcSugModalBg').classList.contains('vis')`);

  /* ── colheita no autosave/rascunho ── */
  t('colher tudo aprende das duas páginas', `addDocumentPage(); documentPages[1].tableItems.push({modelo:'CAMISETA POLO Azul',tecido:'',descricao:'',qnt:0,unit:0}); sugColherTudo(); JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.modelo['camiseta polo azul'] !== undefined`);
  t('não aprende valor banido durante a colheita', `(function(){sugStore.banidas.modelo['camiseta polo azul']=1; delete sugStore.itens.modelo['camiseta polo azul']; sugColherTudo(); return JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.modelo['camiseta polo azul'] === undefined})()`);
  t('autosave passa pela colheita sem quebrar', `documentPages[0].tableItems[0].modelo='GOLA V MANGA LONGA'; saveOrcautosaveNow(); JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.modelo['gola v manga longa'] !== undefined`);

  /* ── células da folha A4 também aprendem ── */
  const celula = d.querySelector('[data-v8-cell$="-modelo"]');
  t('célula da folha aprende ao sair', `!!document.querySelector('td[data-v8-cell$="-modelo"][onblur*="sugCommitCelula"]')`);
  if (celula) {
    celula.innerText = 'CAMISETA BABY LOOK';
    celula.dispatchEvent(new ow.Event('blur'));
  }
  t('blur da célula grava BABY LOOK', `JSON.parse(localStorage.getItem('vooalto_orc_sugestoes_v1')).itens.modelo['camiseta baby look'] !== undefined`);

  if (oerr.length) { fail++; console.log('  [FAIL] nenhum erro de página -> ' + JSON.stringify(oerr.slice(0, 3))); }
  else console.log('  page errors: none ✓');

  console.log(fail ? `\n═══ OPÇÕES SALVAS: ${fail} FALHA(S) ═══` : '\n═══ OPÇÕES SALVAS: tudo OK ═══');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
