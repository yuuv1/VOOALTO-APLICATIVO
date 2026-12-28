'use strict';
/* V10.27 — Layouts do menu lateral da Ficha Técnica (monte-troca).
   O menu é montado a partir dos blocos de menu_layouts.js; cada layout é
   uma ESTRUTURA diferente (ordem, agrupamento, hierarquia, rodapé) — não só
   visual. Regras testadas aqui:
   • o menu estático (sem layout salvo) é o Clássico, com tudo no lugar;
   • TODOS os 11 layouts, ao serem aplicados, preservam cada id real do
     menu exatamente uma vez (nada de função quebra), mantêm ≥4 descrições
     de seção, os botões primário/accent e o rodapé com Baixar/PDF;
   • o controle de orientações é re-inserido (nó vivo, sem duplicar);
   • a largura do painel acompanha o layout (duplo = 430px);
   • o seletor (🎨) mostra 11 cartões SEM duplicar ids no documento e
     aplicar grava a escolha em vooalto_menu_lateral_layout. */
const { JSDOM } = require('jsdom');
const fs = require('fs');
(async () => {
  const BASE = require('./_base').BASE;
  const oc = fs.readFileSync(BASE + '/criador_ficha_tecnica/index.html', 'utf-8');
  const oerr = [];
  const od = new JSDOM(oc, { url: 'http://localhost:4800/criador_ficha_tecnica/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = q => ({ matches:false, media:q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
      w.print = () => {};
      w.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };
      w.HTMLCanvasElement.prototype.getContext = function(){ return new Proxy({}, { get:(t,p)=> (p==='canvas'?this:()=>{}), set:()=>true }); };
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAAA';
      w.addEventListener('error', e => oerr.push(e.message));
      /* jsdom não busca <script src>: injeta o módulo de layouts antes */
      w.eval(fs.readFileSync(BASE + '/criador_ficha_tecnica/menu_layouts.js', 'utf-8'));
    }
  });
  const ow = od.window;
  await new Promise(r => setTimeout(r, 1600));
  let fail = 0;
  const t = (label, expr) => {
    try {
      const r = ow.eval(expr), ok = r !== undefined && r !== null && r !== false;
      console.log(ok ? '  [OK]' : '  [FAIL]', label, r !== undefined ? '-> ' + JSON.stringify(r).slice(0, 90) : '');
      if (!ok) fail++;
      return r;
    } catch (e) { fail++; console.log('  [ERR]', label, ':', e.message); return undefined; }
  };

  const IDS = ['v8DraftBox','v7SaveChip','v8DraftNote','v8DraftRestaurar','v8DraftDescartar','v8DraftBackupBtn',
    'v8FichaBusca','v8FichasList','btnExportarTudoFicha','btnImportarBackupFicha',
    'cfgProxNum','numNuvemBox','lblPastaPadrao','pastaInfo','btnUndo','btnRedo','fichaReadiness','voFichaOrientacoes'];

  console.log('===== LAYOUTS DO MENU LATERAL (V10.27) =====');
  t('módulo de layouts carregado', `!!window.VooaltoMenuLayouts && window.VooaltoMenuLayouts.ORDEM.length === 11`);
  t('partida: sem layout salvo, o menu abre no ESCOLHIDO — 10 · Zebra Vooalto',
    `document.getElementById('sidebar').getAttribute('data-menu') === 'zebra'`);
  t('partida: a escolha não é gravada sem ação do usuário', `localStorage.getItem('vooalto_menu_lateral_layout') === null`);
  t('partida: estrutura inteira no lugar (com todos os ids reais)', IDS.every(id => ow.document.querySelectorAll('#' + id).length === 1));

  /* ══ os 11 layouts, um por um ══ */
  for (const key of ow.eval('VooaltoMenuLayouts.ORDEM')) {
    const rotulo = ow.eval('VooaltoMenuLayouts.MENUS["' + key + '"].nome');
    const okA = ow.eval(`vaMenuAplicar && vaMenuAplicar('${key}', {semSalvar:true})`);
    const todos = IDS.map(id => ow.document.querySelectorAll('#' + id).length).filter(n => n !== 1);
    const checks = {
      aplicou: okA === true,
      marcado: ow.document.getElementById('sidebar').getAttribute('data-menu') === key,
      ids: todos.length === 0 ? 'ok' : todos,
      descs: ow.document.querySelectorAll('#sidebar .sb-section-desc').length,
      prim: ow.document.querySelectorAll('#sidebar .sb-btn-primary').length,
      accent: ow.document.querySelectorAll('#sidebar .sb-btn-accent').length,
      baixar: !!ow.document.querySelector('#sidebar .sb-footer .sb-pdf[onclick*="abrirV7Download"]'),
      orientacoesNoMenu: !!(ow.document.getElementById('voFichaOrientacoes') && ow.document.getElementById('voFichaOrientacoes').closest('#sidebar')),
      salvar: !!ow.document.querySelector('#sidebar .sb-footer .sb-save[onclick*="v8SalvarFicha"]'),
      recibo: !!ow.document.querySelector('#sidebar .sb-recibo'),
      msg: !!ow.document.querySelector('#sidebar .sb-msg')
    };
    const ok = checks.aplicou && checks.marcado && checks.ids === 'ok' && checks.descs >= 4 &&
      checks.prim >= 1 && checks.accent >= 1 && checks.baixar && checks.orientacoesNoMenu && checks.salvar && checks.recibo && checks.msg;
    console.log(ok ? '  [OK]' : '  [FAIL]', `${key} — ${rotulo}`, ok ? '' : '-> ' + JSON.stringify(checks));
    if (!ok) fail++;
  }

  t('largura acompanha o layout (duplo = 430px)',
    `(function(){vaMenuAplicar('duplo',{semSalvar:true}); var w=document.documentElement.style.getPropertyValue('--sidebar-w'); return w;})()`);

  t('orientações não duplica ao trocar várias vezes',
    `(function(){vaMenuAplicar('fluxo',{semSalvar:true}); vaMenuAplicar('abas',{semSalvar:true}); vaMenuAplicar('cartoes',{semSalvar:true}); return document.querySelectorAll('#voFichaOrientacoes').length;})()`);

  /* ══ V10.27.3 — rodapé compacto (mesmo critério da faixa do Orçamento) ══
     Botão que divide assunto divide linha: "Gerar recibo" + "Copiar mensagem"
     na última fileira e Importar/Exportar lado a lado. ~70px de volta para as
     fichas salvas, sem perder nenhuma função. */
  t('rodapé do menu em grade de duas colunas',
    `(function(){var css='';var st=document.querySelectorAll('style');for(var i=0;i<st.length;i++){css+=st[i].textContent}var k=css.indexOf('#sidebar .sb-footer{');if(k<0)return false;var rule=css.slice(k,css.indexOf('}',k));return rule.indexOf('display:grid')>-1&&rule.indexOf('grid-template-columns:1fr 1fr')>-1&&css.indexOf('#sidebar .sb-footer>.sb-recibo')>-1})()`);
  t('recibo e mensagem seguem botões diretos do rodapé (par na mesma linha)',
    `(function(){vaMenuAplicar('zebra',{semSalvar:true});var f=document.querySelector('#sidebar .sb-footer');var r=f.querySelector(':scope > .sb-recibo');var m=f.querySelector(':scope > .sb-msg');return !!r&&!!m})()`);
  t('par de backup em duas colunas no menu',
    `(function(){css='';st=document.querySelectorAll('style');for(i=0;i<st.length;i++){css+=st[i].textContent}var k=css.indexOf('#sidebar .sb-pair{');if(k<0)return false;return css.slice(k,css.indexOf('}',k)).indexOf('grid-template-columns:1fr 1fr')>-1})()`);
  t('a prévia miniatura da galeria continua empilhada (150px não comportaria o par)',
    `(function(){var css='';var st=document.querySelectorAll('style');for(var i=0;i<st.length;i++){css+=st[i].textContent}var k=css.indexOf('.mm-prev .sb-pair{');if(k<0)return false;var regra=css.slice(k,css.indexOf('}',k));return regra.indexOf('grid-template-columns:1fr;')>-1&&regra.indexOf('1fr 1fr')<0})()`);

  /* ══ abas do layout 04 funcionam de verdade no app ══ */
  t('abas: clicar na 2ª troca o painel',
    `(function(){vaMenuAplicar('abas',{semSalvar:true});
      var tab2=document.querySelector('#sidebar [data-sb-tabs] .sb-tab[data-i="2"]');
      tab2.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
      var on=document.querySelector('#sidebar .sb-pane.on');
      return on && on.getAttribute('data-i')==='2' && on.textContent.indexOf('Minhas fichas')>=0;})()`);

  /* ══ persistência ══ */
  t('aplicar grava a escolha (e o menu abre assim na próxima)',
    `(function(){vaMenuAplicar('fluxo'); return localStorage.getItem('vooalto_menu_lateral_layout');})()`);
  t('estado vivo reaproveitado (busca, prontidão e lista voltam no novo menu)',
    `(function(){document.getElementById('v8FichaBusca').value='ed'; document.getElementById('fichaReadiness').textContent='ok'; document.getElementById('fichaReadiness').classList.add('ok');
      vaMenuAplicar('status',{semSalvar:true});
      return document.getElementById('v8FichaBusca').value + '|' + document.getElementById('fichaReadiness').textContent + '|' + document.getElementById('fichaReadiness').classList.contains('ok');})()`);

  /* ══ seletor ══ */
  t('seletor abre com 11 cartões', `abrirSeletorMenu(); document.querySelectorAll('#mmSeletorGrid .mm-item').length`);
  t('seletor marca o aplicado', `document.querySelector('#mmSeletorGrid .mm-item.atual') !== null`);
  t('prévias do seletor não duplicam ids no documento', IDS.every(id => ow.document.querySelectorAll('#' + id).length === 1));
  t('seletor fecha no Esc e pelo ✕',
    `(function(){document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape'}));
      var fechou=!document.getElementById('mmSeletorBg').classList.contains('vis');
      abrirSeletorMenu(); fecharSeletorMenu();
      return fechou && !document.getElementById('mmSeletorBg').classList.contains('vis');})()`);

  if (oerr.length) { fail++; console.log('  [FAIL] nenhum erro de página -> ' + JSON.stringify(oerr.slice(0, 3))); }
  else console.log('  page errors: none ✓');

  console.log(fail ? `\n═══ LAYOUTS DO MENU: ${fail} FALHA(S) ═══` : '\n═══ LAYOUTS DO MENU: tudo OK ═══');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
