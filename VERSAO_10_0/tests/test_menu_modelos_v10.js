'use strict';
/* V10.27 — Galeria dos modelos do menu lateral (menu_modelos/index.html).
   A página é construída pelos MESMOS blocos do app
   (criador_ficha_tecnica/menu_layouts.js): 11 estruturas reais em prévias
   estáticas (ids trocados por data-amostra, cliques sem ação — exceto as
   abas do modelo 04). “Aplicar este” grava vooalto_menu_lateral_layout,
   a mesma chave que o app lê ao abrir a Ficha Técnica. */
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
      /* jsdom não busca <script src>: injeta o módulo compartilhado antes */
      w.eval(fs.readFileSync(BASE + '/criador_ficha_tecnica/menu_layouts.js', 'utf-8'));
    }
  });
  const ow = od.window, d = od.window.document;
  ow.__htmlFonte = html; /* para os checks de conteúdo da página */
  ow.__moduloFonte = fs.readFileSync(BASE + '/criador_ficha_tecnica/menu_layouts.js', 'utf-8');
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

  console.log('===== GALERIA DOS MODELOS DO MENU (V10.27) =====');
  t('galeria é autocontida: leva os blocos embutidos (funciona como arquivo)',
    `__htmlFonte.includes('VOOALTO:menu_layouts:start')`);
  t('cópia embutida é IGUAL ao menu_layouts.js do app (sem desvio)',
    `(function(){const m=__htmlFonte.split('VOOALTO:menu_layouts:start')[1].split('<script>')[1].split('</script>')[0].trim();
      return m===__moduloFonte.trim();})()`);
  t('11 cartões, um por estrutura', `document.querySelectorAll('#ggGrid .gg-card').length === 11`);
  t('cada cartão tem prévia viva do menu (.mm-prev com data-menu)',
    `document.querySelectorAll('#ggGrid .gg-card .mm-prev').length === 11 && Array.from(document.querySelectorAll('#ggGrid .mm-prev')).every(p=>p.getAttribute('data-menu'))`);
  t('cada prévia tem logo, conteúdo e rodapé de ações (.mm-foot)',
    `document.querySelectorAll('#ggGrid .mm-prev .mm-logo').length === 11 && document.querySelectorAll('#ggGrid .mm-prev .mm-scroll').length === 11 && document.querySelectorAll('#ggGrid .mm-prev .mm-foot').length === 11`);
  t('ações de saída presentes em TODAS as prévias (Salvar / Baixar / PDF / PNG / Recibo / Mensagem)',
    `[/Salvar ficha/,/Baixar/,/PDF/,/PNG/,/recibo/i,/mensagem/i].every(re => Array.from(document.querySelectorAll('#ggGrid .mm-prev')).every(p => re.test(p.textContent)))`);
  t('conteúdo de sempre presente (Preenchimento rápido, Nova ficha, orientações, rascunho, fichas)',
    `[/Preenchimento rápido/,/Nova ficha/,/orientações no PDF/i,/Rascunho guardado às/].every(re => Array.from(document.querySelectorAll('#ggGrid .mm-prev')).every(p => re.test(p.textContent)))`);
  t('prévias são amostras: nenhum id real duplicado',
    `['v8FichasList','v8DraftBox','cfgProxNum','btnUndo','fichaReadiness'].every(id => document.querySelectorAll('#'+id).length === 0)`);
  t('estruturas distintas: cada modelo usa data-menu próprio',
    `new Set(Array.from(document.querySelectorAll('#ggGrid .mm-prev')).map(p=>p.getAttribute('data-menu'))).size === 11`);
  t('modelo 02 é o Clássico (retorno seguro)',
    `(function(){const c=document.querySelector('#ggGrid .mm-prev[data-menu="classico"]');return c && c.textContent.indexOf('Minhas fichas')>=0;})()`);
  t('modelo 04: abas funcionam dentro da prévia',
    `(function(){const p=document.querySelector('#ggGrid .mm-prev[data-menu="abas"]');
      const tab2=p.querySelector('.sb-tab[data-i="2"]');
      tab2.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
      const on=p.querySelector('.sb-pane.on');
      return on && on.getAttribute('data-i')==='2';})()`);

  t('link para o sistema completo', `!!document.querySelector('.gg-app-link[href="../index.html"]')`);
  t('escolha começa vazia', `document.getElementById('ggEscolha').classList.contains('vazia')`);
  t('aplicar grava a MESMA chave que o app lê',
    `escolher('fluxo'); localStorage.getItem('vooalto_menu_lateral_layout') === 'fluxo'`);
  t('cartão escolhido ganha o selo', `document.getElementById('card-fluxo').classList.contains('escolhido')`);
  t('banner mostra a escolha', `document.getElementById('ggEscolha').textContent.indexOf('Fluxo guiado') >= 0`);
  t('limpar volta ao estado vazio', `limparEscolha(); document.getElementById('ggEscolha').classList.contains('vazia') && !document.getElementById('card-fluxo').classList.contains('escolhido')`);

  t('modal abre grande', `abrirModal('status'); document.getElementById('ggModal').classList.contains('vis') && document.getElementById('gmRight').textContent.indexOf('Painel de status') >= 0`);
  t('Esc fecha o modal', `document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape'})); !document.getElementById('ggModal').classList.contains('vis')`);
  t('tema da página alterna e re-renderiza as prévias em claro',
    `setTema('claro'); document.documentElement.getAttribute('data-tema') === 'claro' && document.querySelectorAll('#ggGrid .mm-prev.claro').length === 11`);

  if (oerr.length) { fail++; console.log('  [FAIL] nenhum erro de página -> ' + JSON.stringify(oerr.slice(0, 3))); }
  else console.log('  page errors: none ✓');

  console.log(fail ? `\n═══ GALERIA DO MENU: ${fail} FALHA(S) ═══` : '\n═══ GALERIA DO MENU: tudo OK ═══');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
