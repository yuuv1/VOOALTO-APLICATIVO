'use strict';
/* V10 — Shell: seis módulos em tela cheia (Ficha Técnica, Orçamento, Recibo
   — versão de teste —, Contrato, DACE → Etiqueta ZD220 e Postagem → Etiqueta
   ZD220), sem popup e sem Catalogação. Verifica navegação, lazy-load do
   orçamento e do recibo, ponte Ficha → Recibo, sincronização de tema nos dois
   sentidos e o tour/ajuda. */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const { BASE } = require('./_base');

(async () => {
  const oc = fs.readFileSync(BASE + '/index.html', 'utf-8');
  const errs = [];
  const frames = {};
  ['ficha','orcamento','recibo'].forEach(k => {
    frames[k] = { got: [], postMessage: m => frames[k].got.push(m), location: { reload(){ frames[k].reloaded = true; } } };
  });
  const d = new JSDOM(oc, { url: 'http://localhost:4800/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = q => ({ matches:false, media:q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
      w.addEventListener('error', e => errs.push(e.message));
    }
  });
  const w = d.window, doc = w.document;
  ['ficha','orcamento','recibo'].forEach(k => {
    const real = doc.getElementById('frame-' + k);
    Object.defineProperty(real, 'contentWindow', { value: frames[k], configurable: true });
  });
  await new Promise(r => setTimeout(r, 900));

  let fail = 0;
  const ok = (label, v, extra) => {
    console.log(v ? '  [OK]' : '  [FAIL]', label, extra !== undefined ? '-> ' + JSON.stringify(extra).slice(0,80) : '');
    if (!v) fail++;
  };
  const ultimoTema = k => {
    const ms = frames[k].got.filter(m => m.type === 'vooalto-theme');
    return ms.length ? ms[ms.length-1].theme : null;
  };

  // O shell monta o src do iframe carimbado com o hash dos módulos (endereço
  // = versão dos arquivos, não a versão guardada no localStorage da máquina).
  const carimboShell = w.eval('typeof vooaltoCarimboModulos === "function" ? vooaltoCarimboModulos() : ""');
  const enderecoShell = base => base + (carimboShell ? '?v=' + carimboShell : '');
  ok('carimbo de build presente no shell', /^[0-9a-f]{8,16}$/.test(carimboShell), carimboShell);

  console.log('===== SHELL V8 =====');
  /* O tour de boas-vindas aparece sozinho na primeira visita (depois de ~600 ms). */
  const tourSozinho = doc.getElementById('tourV8').classList.contains('open');
  w.eval(`fecharTour()`);

  /* ── estrutura ── */
  ok('tour de boas-vindas abre sozinho na primeira visita', tourSozinho);
  ok('6 iframes (ficha + orçamento + recibo + contrato + dace + postagem)', doc.querySelectorAll('iframe').length === 6);
  ok('6 abas no topo', doc.querySelectorAll('.switch-btn').length === 6);
  ok('aba DACE existe e carrega sob demanda', !!doc.getElementById('btn-dace') && !!doc.getElementById('frame-dace') && doc.getElementById('frame-dace').dataset.src === 'criador_dace_zd220/index.html');
  ok('aba Postagem existe e carrega sob demanda', !!doc.getElementById('btn-postagem') && !!doc.getElementById('frame-postagem') && doc.getElementById('frame-postagem').dataset.src === 'criador_etiqueta_postagem/index.html');
  ok('aba Recibo existe e é marcada como teste', !!doc.getElementById('btn-recibo') && /TESTE/.test(doc.getElementById('btn-recibo').textContent));
  ok('recibo começa sem src (lazy-load)', !doc.getElementById('frame-recibo').getAttribute('src') && doc.getElementById('frame-recibo').dataset.src === 'criador_recibo/index.html');
  ok('ficha é a aba inicial', doc.getElementById('frame-ficha').classList.contains('active'));
  ok('orçamento começa sem src (lazy-load)', !doc.getElementById('frame-orcamento').getAttribute('src') && !!doc.getElementById('frame-orcamento').dataset.src);
  ok('sem popup de ficha (V7)', !doc.getElementById('fichaPopup') && !oc.includes('ficha-popup'));
  ok('sem Catalogação no shell', !doc.getElementById('frame-principal') && !oc.includes('principal_dashboard'));
  ok('sem selo de prioridade alta', !doc.getElementById('badgeAlta'));

  /* ── lazy-load do orçamento ── */
  w.eval(`showProject('orcamento')`);
  await new Promise(r => setTimeout(r, 80));
  ok('abrir orçamento define o src', doc.getElementById('frame-orcamento').getAttribute('src') === enderecoShell('criador_orcamento/index.html'), doc.getElementById('frame-orcamento').getAttribute('src'));
  ok('orçamento ativo', doc.getElementById('frame-orcamento').classList.contains('active') && !doc.getElementById('frame-ficha').classList.contains('active'));
  ok('aba do orçamento marcada', doc.getElementById('btn-orcamento').classList.contains('active') && !doc.getElementById('btn-ficha').classList.contains('active'));
  w.eval(`showProject('recibo')`);
  await new Promise(r => setTimeout(r, 80));
  ok('abrir recibo define o src', doc.getElementById('frame-recibo').getAttribute('src') === enderecoShell('criador_recibo/index.html'), doc.getElementById('frame-recibo').getAttribute('src'));
  ok('recibo ativo e aba marcada', doc.getElementById('frame-recibo').classList.contains('active') && doc.getElementById('btn-recibo').classList.contains('active'));
  w.eval(`showProject('ficha')`);
  await new Promise(r => setTimeout(r, 60));
  ok('volta para a ficha', doc.getElementById('frame-ficha').classList.contains('active'));

  /* ── ponte Ficha → Recibo ──
     A ficha manda os dados antes de o módulo avisar que carregou: eles
     precisam ficar na fila e chegar inteiros no `vooalto-recibo-pronto`. */
  frames.recibo.got.length = 0;
  w.postMessage({ type: 'vooalto-abrir-recibo', ficha: { dc_nome: 'Ana', _numFicha: '77', _prod: [{ modelo: 'Camiseta', valor: '50,00', qtd: '2' }] }, meta: { id: 'f1', name: 'Ficha da Ana' } }, '*');
  await new Promise(r => setTimeout(r, 80));
  ok('pedido de recibo troca de aba', doc.getElementById('frame-recibo').classList.contains('active'));
  ok('a ficha espera o módulo avisar que carregou', !frames.recibo.got.some(m => m.type === 'vooalto-carregar-ficha'));
  w.postMessage({ type: 'vooalto-recibo-pronto' }, '*');
  await new Promise(r => setTimeout(r, 80));
  const carga = frames.recibo.got.find(m => m.type === 'vooalto-carregar-ficha');
  ok('o recibo recebe a ficha depois do aviso', !!carga && carga.ficha.dc_nome === 'Ana' && carga.meta && carga.meta.id === 'f1');
  ok('a fila não entrega a mesma ficha duas vezes', frames.recibo.got.filter(m => m.type === 'vooalto-carregar-ficha').length === 1);

  /* ── mensagens entre módulos ── */
  w.postMessage({ type: 'vooalto-switch-tab', tab: 'orcamento' }, '*');
  await new Promise(r => setTimeout(r, 80));
  ok('módulo pede para trocar de aba', doc.getElementById('frame-orcamento').classList.contains('active'));

  /* mensagens da V7 que não existem mais não podem fazer nada */
  w.postMessage({ type: 'vooalto-ficha-to-catalog', fichaNome: 'X' }, '*');
  w.postMessage({ type: 'vooalto-ficha-edit', fichaId: 'x1' }, '*');
  w.postMessage({ type: 'vooalto-counts', alta: 3 }, '*');
  await new Promise(r => setTimeout(r, 80));
  ok('mensagens antigas da Catalogação são ignoradas', !frames.ficha.got.some(m => m.type === 'vooalto-ficha-edit'));

  /* ── temas ── */
  const postarDe = (frame, data) => {
    const ev = new w.MessageEvent('message', { data });
    Object.defineProperty(ev, 'source', { value: frame });
    w.dispatchEvent(ev);
  };
  /* V9.3 — o shell nasce no escuro: para testar a troca é preciso sair dele */
  w.eval(`applyThemeFromShell('claro')`);
  await new Promise(r => setTimeout(r, 100));
  ok('claro remove o atributo', !doc.documentElement.dataset.theme);
  ok('claro ajusta as variáveis', doc.documentElement.style.getPropertyValue('--shell-bg') === '#eef0ff' && doc.documentElement.style.getPropertyValue('--bar-text') === '#17172a');

  /* o boot já manda o tema inicial para os módulos: zera antes de testar a volta */
  frames.ficha.got.length = 0;
  postarDe(frames.ficha, { type: 'vooalto-theme', theme: 'escuro' });
  await new Promise(r => setTimeout(r, 100));
  ok('escuro aplica data-theme', doc.documentElement.dataset.theme === 'escuro');
  ok('escuro ajusta as variáveis', doc.documentElement.style.getPropertyValue('--shell-bg') === '#04060a' && doc.documentElement.style.getPropertyValue('--bar-text') === '#fff');
  ok('orçamento recebe escuro', ultimoTema('orcamento') === 'escuro');
  ok('recibo recebe escuro', ultimoTema('recibo') === 'escuro');
  ok('não devolve o tema para quem enviou', !frames.ficha.got.some(m => m.type === 'vooalto-theme' && m.theme === 'escuro'));

  w.eval(`applyThemeFromShell('claro')`);
  await new Promise(r => setTimeout(r, 100));
  ok('claro remove o atributo', !doc.documentElement.dataset.theme);
  ok('claro ajusta as variáveis', doc.documentElement.style.getPropertyValue('--shell-bg') === '#eef0ff' && doc.documentElement.style.getPropertyValue('--bar-text') === '#17172a');
  ok('ficha recebe claro', ultimoTema('ficha') === 'claro');
  ok('grava na chave vooalto_tema', w.localStorage.getItem('vooalto_tema') === 'claro');

  w.eval(`applyThemeFromShell('butter')`);
  await new Promise(r => setTimeout(r, 60));
  ok('tema antigo claro "butter" -> claro', doc.documentElement.style.getPropertyValue('--shell-bg') === '#eef0ff' && !doc.documentElement.dataset.theme);
  w.postMessage({ type: 'vooalto-theme', theme: 'tech' }, '*');
  await new Promise(r => setTimeout(r, 60));
  ok('tema antigo escuro "tech" -> escuro', doc.documentElement.dataset.theme === 'escuro');
  ok('seletor com exatamente 2 opções', (() => {
    const o = doc.querySelectorAll('#themeSelect option');
    return o.length === 2 && o[0].value === 'claro' && o[1].value === 'escuro';
  })());
  w.eval(`applyThemeFromShell('claro')`);
  await new Promise(r => setTimeout(r, 60));

  /* ── ajuda / tour / recarregar ── */
  w.eval(`openHelp()`);
  ok('ajuda abre', doc.getElementById('helpModal').classList.contains('open'));
  w.eval(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);
  ok('Esc fecha a ajuda', !doc.getElementById('helpModal').classList.contains('open'));
  w.eval(`mostrarTour()`);
  ok('tour abre', doc.getElementById('tourV8').classList.contains('open'));
  w.eval(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);
  ok('Esc fecha o tour', !doc.getElementById('tourV8').classList.contains('open'));
  w.eval(`fecharTour()`);
  ok('tour não volta na mesma sessão', w.sessionStorage.getItem('vooalto_tour_v8') === 'visto');
  ok('ajuda não fala em Catalogação', !/Catalogação/.test(doc.getElementById('helpModal').textContent));

  w.eval(`showProject('orcamento',{silent:true}); reloadActive()`);
  ok('recarregar o módulo atual', frames.orcamento.reloaded === true);
  w.eval(`showProject('ficha',{silent:true}); reloadActive()`);
  ok('recarregar a ficha', frames.ficha.reloaded === true);

  /* ── V10.22: cada módulo se identifica, e o shell se recupera ────────────
     A rota limpa de um módulo (/site/postagem/) só existe na EDGE FUNCTION
     publicada. Se a função for a versão anterior, ela devolve o PRÓPRIO APP
     no lugar do módulo — o módulo some e aparece o sistema inteiro dentro
     do iframe (já aconteceu com /recibo/ na V9).
     Cada módulo marca o próprio <body> com data-modulo; o shell confere o
     que carregou e, se não for o módulo, refaz a carga pelo caminho real da
     pasta (que a função serve pelo fallback genérico, sem republicar nada). */
  console.log('===== ROTA DA POSTAGEM (função publicada) =====');
  const marcadores = ['ficha','orcamento','recibo','contrato','dace','postagem'];
  ok('cada módulo marca o próprio body com data-modulo', marcadores.every(k => {
    const html = fs.readFileSync(BASE + '/criador_' + (k === 'ficha' ? 'ficha_tecnica' :
      k === 'orcamento' ? 'orcamento' : k === 'recibo' ? 'recibo' :
      k === 'contrato' ? 'contrato' : k === 'dace' ? 'dace_zd220' : 'etiqueta_postagem') + '/index.html', 'utf-8');
    return html.includes('data-modulo="' + k + '"');
  }));
  ok('o shell sabe conferir o módulo que carregou',
    w.eval('typeof conferirModuloCarregado') === 'function');
  w.eval(`showProject('postagem',{silent:true})`);
  const frPost = doc.getElementById('frame-postagem');
  ok('a aba Postagem abre pelo caminho do módulo',
    frPost.getAttribute('src') === enderecoShell('criador_etiqueta_postagem/index.html'),
    frPost.getAttribute('src'));
  /* O jsdom não busca o módulo: o documento do iframe é reescrito na mão. */
  const escreverDoc = (html) => {
    const d2 = frPost.contentDocument;
    d2.open(); d2.write(html); d2.close();
  };
  /* 1 · o módulo carregou (o body tem data-modulo): o endereço não muda */
  escreverDoc('<!DOCTYPE html><html><body data-modulo="postagem"></body></html>');
  const srcBom = frPost.getAttribute('src');
  frPost.dispatchEvent(new w.Event('load'));
  ok('com o módulo carregado o endereço não muda', frPost.getAttribute('src') === srcBom,
    frPost.getAttribute('src'));
  /* 2 · a função publicada devolveu o app inteiro no lugar do módulo */
  escreverDoc('<!DOCTYPE html><html><body></body></html>');
  frPost.dispatchEvent(new w.Event('load'));
  ok('se a rota limpa não trouxer o módulo, o shell refaz a carga pelo caminho real',
    frPost.getAttribute('src') === enderecoShell('criador_etiqueta_postagem/'),
    frPost.getAttribute('src'));
  ok('o endereço reserva é o caminho real da pasta (a função serve pelo fallback)',
    w.eval('enderecoModuloPasta("postagem")') === enderecoShell('criador_etiqueta_postagem/'),
    w.eval('enderecoModuloPasta("postagem")'));

  /* ── erros de página ── */
  ok('sem erro de página no shell', errs.length === 0, errs.slice(0,3));

  console.log(fail ? `\n═══ SHELL V8: ${fail} FALHA(S) ═══` : '\n═══ SHELL V8: tudo OK ═══');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
