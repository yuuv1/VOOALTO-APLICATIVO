/* V10.13 — “R$” FIXO no Valor Unitário do Orçamento.
   Regra do cliente: o cifrão nunca pode ser removido do valor, senão a coluna
   fica sem identificação (principalmente no que é repassado/impresso).
   Aqui o cifrão é uma etiqueta do CSS (.celula-com-cifrao::before) e o texto
   editável da célula é SÓ o número — por isso Ctrl+A + apagar, Backspace,
   colar com “R$” ou salvar/reabrir não conseguem tirá-lo. */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const { BASE } = require('./_base');

const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const html = fs.readFileSync(BASE + '/criador_orcamento/index.html', 'utf-8');
  const errs = [];
  const dom = new JSDOM(html, {
    url: 'http://localhost:4800/criador_orcamento/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = q => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.print = () => {};
      w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({}, { get: (t, p) => (p === 'canvas' ? this : () => {}), set: () => true }); };
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAAA';
      w.URL.createObjectURL = w.URL.createObjectURL || (() => 'blob:test');
      w.addEventListener('error', e => errs.push(e.message));
    }
  });
  const w = dom.window, d = w.document;
  await wait(1600);

  let fail = 0;
  const t = (label, fn) => {
    let r;
    try { r = typeof fn === 'function' ? fn() : w.eval(fn); }
    catch (e) { fail++; console.log('  [ERR]', label, ':', e.message); return undefined; }
    const ok = r !== undefined && r !== null && r !== false;
    console.log(ok ? '  [OK]' : '  [FAIL]', label, r !== undefined ? '-> ' + JSON.stringify(r).slice(0, 110) : '');
    if (!ok) fail++;
    return r;
  };
  const celula = () => d.querySelector('td[data-v8-cell="1-0-unit"]');
  /* a folha escreve nas barras por innerText (jsdom não tem layout: cai no
     textContent quando o innerText não existe) */
  /* jsdom guarda o innerText à parte do textContent da marcação inicial:
     o módulo escreve por innerText, então lemos por innerText primeiro. */
  const texto = el => {
    if (!el) return '';
    const it = el.innerText != null ? String(el.innerText) : '';
    return (it && it.trim() ? it : String(el.textContent || '')).replace(/\s+/g, ' ').trim();
  };
  const barra = id => texto(d.getElementById(id));
  const digitar = (texto) => {
    const td = celula();
    td.textContent = texto;
    td.dispatchEvent(new w.Event('input', { bubbles: true }));
  };

  console.log('===== ORÇAMENTO · R$ FIXO NO VALOR (V10.13) =====');

  /* ---- 1. a célula tem a etiqueta fixa e NÃO carrega “R$” no texto ---- */
  w.eval("addTableRow(); documentPages[0].tableItems[0] = {modelo:'CAMISETA', tecido:'', descricao:'', qnt:320, unit:47.87}; updatePreviewFromForm();");
  await wait(250);

  t('célula do Valor Unitário existe e é editável', () =>
    !!celula() && celula().getAttribute('contenteditable') === 'true');
  t('célula marcada com o cifrão fixo', () =>
    celula().dataset.cifraoFixo === '1' && celula().classList.contains('celula-com-cifrao'));
  t('texto editável é só o número (sem “R$”)', () => celula().textContent.trim() === '47,87');
  t('CSS pinta o “R$” fora do texto editável', () => {
    const css = [...d.querySelectorAll('style')].map(s => s.textContent).join('\n');
    const bloco = css.slice(css.indexOf('.celula-com-cifrao'));
    return bloco.includes('content: "R$"') && bloco.includes('pointer-events: none');
  });
  t('impressão mantém a etiqueta (não é escondida no @media print)', () => {
    const css = [...d.querySelectorAll('style')].map(s => s.textContent).join('\n');
    return !/celula-com-cifrao[^{]*\{[^}]*display:\s*none/.test(css);
  });

  /* ---- 2. Ctrl+A + Backspace: o número zera, o cifrão continua ---- */
  {
    const td = celula();
    td.focus();
    const sel = w.getSelection();
    const r = d.createRange(); r.selectNodeContents(td);
    sel.removeAllRanges(); sel.addRange(r);
    td.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
    await wait(120);
  }
  t('apagar a célula inteira não deixa o valor sem identificação', () => {
    const td = celula();
    return td.textContent.trim() === '0' && td.classList.contains('celula-com-cifrao') && td.dataset.cifraoFixo === '1';
  });
  t('valor zerado chega na conta', () => w.eval('documentPages[0].tableItems[0].unit') === 0);

  /* ---- 3. colar “R$ 1.234,56” não duplica nem cria um “R$” solto ---- */
  {
    const td = celula();
    const ev = new w.Event('paste', { bubbles: true, cancelable: true });
    ev.clipboardData = { getData: () => 'R$ 1.234,56' };
    td.dispatchEvent(ev);
    await wait(150);
  }
  t('colar valor com cifrão guarda só o número', () => celula().textContent.trim() === '1.234,56');
  t('colar valor com cifrão alimenta a conta', () => w.eval('documentPages[0].tableItems[0].unit') === 1234.56);
  t('total da linha e barra saem com um único “R$”', () =>
    texto(d.getElementById('preview-item-total-1-0')) === 'R$ 395.059,20' &&
    barra('preview-total-bar-1') === 'TOTAL: R$ 395.059,20');

  /* ---- 4. Enter não quebra a linha nem cria segundo valor ---- */
  {
    const td = celula();
    td.textContent = '35,5';
    td.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await wait(150);
  }
  t('Enter confirma o valor em uma linha só (e fecha as casas)', () => celula().textContent.trim() === '35,50');
  t('Enter recalcula a barra (um só “R$” na barra)', () =>
    barra('preview-total-bar-1') === 'TOTAL: R$ 11.360,00');

  /* ---- 5. nunca sobra texto sem o cifrão no total ---- */
  t('barra do total sempre traz “R$”', () => /R\$/.test(barra('preview-total-bar-1')));
  t('barra do sinal sempre traz “R$”', () => /R\$/.test(barra('preview-sinal-bar-1')));

  /* ---- 6. ficha antiga com “R$” dentro da célula é normalizada ---- */
  digitar('R$ 12,34');
  await wait(150);
  t('célula antiga (“R$ 12,34”) vira só o número', () => celula().textContent.trim() === '12,34');
  t('valor antigo é lido certo (12,34 e não 1.234)', () => w.eval('documentPages[0].tableItems[0].unit') === 12.34);

  /* ---- 7. célula vazia ao sair do campo vira 0 ---- */
  {
    const td = celula();
    td.textContent = '';
    td.dispatchEvent(new w.FocusEvent('blur'));
    await wait(120);
  }
  t('sair do campo vazio deixa “0” (nunca em branco)', () => celula().textContent.trim() === '0');

  /* ---- 8. a página nova também nasce com o cifrão fixo ---- */
  w.eval("addDocumentPage(); documentPages[1].tableItems = [{modelo:'B', tecido:'', descricao:'', qnt:2, unit:99.9}]; updatePreviewFromForm();");
  await wait(250);
  t('página 2 também tem o cifrão fixo', () => {
    const td = d.querySelector('td[data-v8-cell="2-0-unit"]');
    return !!td && td.dataset.cifraoFixo === '1' && td.textContent.trim() === '99,90';
  });

  /* ---- 9. painel lateral mantém o rótulo do cifrão ---- */
  t('painel lateral rotula “Valor Unitário (R$)”', () =>
    (d.body.innerHTML.match(/Valor Unitário \(R\$\)/g) || []).length >= 1);

  /* ---- 10. nenhum erro de script no caminho todo ---- */
  t('nenhum erro de script', () => errs.length === 0 || JSON.stringify(errs.slice(0, 3)));

  console.log(fail ? `\n═══ R$ FIXO NO ORÇAMENTO: ${fail} FALHA(S) ═══` : '\n═══ R$ FIXO NO ORÇAMENTO: tudo OK ═══');
  w.close();
  process.exit(fail ? 1 : 0);
})();
