'use strict';
/* ══ V10.18 — Mensagem pro cliente: resumo automático da ficha em texto de
   WhatsApp, com modal de revisão e botão de copiar.

   O pedido: *"notamos que eles SEMPRE APROVAM A FICHA TÉCNICA SEM OLHAR O
   CONTEUDO … precisamos adicionar uma função de copiar uma mensagem pronta
   com todos os dados da ficha resumidos … mensagem bonitinha e resumida de
   forma automática pra eu só copiar e colar"* (base: ficha nº 3407 — Maysa
   Alves, 12/11/2026).

   O que este arquivo trava:
   1. a mensagem nasce AUTOMÁTICA dos campos da ficha (nº, item, tecido,
      cores, grade, valores, prazo com a emissão);
   2. a grade sai detalhada por página/cor (folha 1 + páginas extras);
   3. pagamento: entrada == total → "saldo R$ 0,00 (pedido quitado)";
      com saldo → "entrada + restante";
   4. a mensagem NÃO cita bordado/silk (é arte, não dado da ficha), não tem
      emoji e não tem saudação — o modelo A ajustado é o combinado;
   5. o modal abre com o texto pronto, o botão copia o que está na caixa
      (edições valem) e fecha com o toast de sucesso. */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const { BASE } = require('./_base');

let pass = 0, fail = 0;
const ok = (nome, cond, det) => {
  if (cond) { pass++; console.log('  [OK] ' + nome + (det !== undefined ? '  -> ' + JSON.stringify(det).slice(0, 120) : '')); }
  else { fail++; console.log('  [FAIL] ' + nome + (det !== undefined ? '  -> ' + JSON.stringify(det).slice(0, 120) : '')); }
};
const wait = ms => new Promise(r => setTimeout(r, ms));

(async function main() {
  const html = fs.readFileSync(BASE + '/criador_ficha_tecnica/index.html', 'utf-8');
  const erros = [];
  const dom = new JSDOM(html, {
    url: 'http://localhost:4800/criador_ficha_tecnica/',
    runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = q => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.print = () => {};
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({}, { get: (t, p) => (p === 'canvas' ? this : () => {}), set: () => true }); };
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAAA';
      w.Image = class {
        constructor() { this.naturalWidth = 100; this.naturalHeight = 100; this.complete = true; this.width = 100; this.height = 100; }
        set src(v) { this._src = v; setTimeout(() => { if (typeof this.onload === 'function') this.onload({ target: this }); }, 0); }
        get src() { return this._src; }
      };
      /* clipboard mockado: o teste lê de volta o texto que o botão copiou */
      Object.defineProperty(w.navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async t => { w.__msgCopiada = t; } }
      });
      w.Range.prototype.getBoundingClientRect = function () { return { top: 100, left: 100, width: 80, height: 14, bottom: 114, right: 180 }; };
      w.document.queryCommandState = () => false;
      w.addEventListener('error', e => erros.push(e.message));
    }
  });
  const w = dom.window, d = w.document;
  await wait(1800);
  const $ = id => d.getElementById(id);

  console.log('===== MENSAGEM PRO CLIENTE V10.18 =====');

  /* ── Monta a ficha da Maysa Alves (Ficha nº 3407) ── */
  w.eval(`
    $('fichaNum').value='3407';
    $('fichaData').value='2026-11-12';
    $('previsao').value='30 dias';
    (function(){
      const tr=document.querySelector('#prodLinhas tr');
      const inps=tr.querySelectorAll('input');
      inps[0].value='CAMISETA GOLA POLO MANGA CURTA';
      inps[1].value='59,90';
      inps[2].value='25';
      recalcL(1);
    })();
    (function(){
      const gm=[...document.querySelectorAll('.gi[data-g="m"]')];
      gm[0].value='5'; gm[1].value='11'; gm[2].value='3';
      const gb=[...document.querySelectorAll('.gi[data-g="b"]')];
      gb[1].value='2';
      recalcGrade();
    })();
    $('tipoTecido').textContent='PIQUET';
    document.getElementById('coresList').innerHTML='';
    adicionarCor('#111111','PRETO');
    $('entradaVal').value='1.497,50';
  `);
  await wait(120);

  /* ── 1. Texto montado sozinho ── */
  console.log('\n── 1. Texto automático ──');
  const msg = w.eval('msgClienteTexto()');
  ok('cabeçalho com o nº da ficha', msg.includes('Ficha Técnica nº 3407'));
  ok('item da produção', msg.includes('*CAMISETA GOLA POLO MANGA CURTA*'));
  ok('tecido lido do campo', msg.includes('Tecido: PIQUET'));
  ok('cor da paleta no título certo', msg.includes('Cores: Preto'));
  ok('grade total da folha 1 (só ela)', msg.includes('Grade: *21 peças*'));
  ok('grade detalhada da folha 1', msg.includes('• Preto — 21 pçs (Masc: PP 5 · P 11 · M 3 | Baby look: P 2)'));
  ok('valor total formatado', msg.includes('*Valor total:* R$ 1.497,50'));
  ok('entrada quitada', msg.includes('Entrada: R$ 1.497,50 — saldo R$ 0,00 (pedido quitado)'));
  ok('prazo com a emissão', msg.includes('*Previsão de entrega:* 30 dias (emissão 12/11/2026)'));
  ok('fecha pedindo APROVADO', msg.includes('responder "APROVADO" que já inicio!'));
  ok('SEM saudação', !/Oi,?\s+Maysa/i.test(msg));
  ok('SEM bordado/silk (arte não é dado da ficha)', !/bordado|silk/i.test(msg));
  ok('SEM emoji nenhum', !/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u.test(msg));

  /* ── 2. Modal abre com o texto e copia o que está na caixa ── */
  console.log('\n── 2. Modal e cópia ──');
  w.eval('abrirMensagemCliente()');
  await wait(150);
  const modal = $('msgClienteModal');
  ok('modal abre', modal.classList.contains('open'));
  ok('textarea preenchido com o mesmo texto', $('msgClienteTxt').value === msg);
  w.eval('copiarMensagemCliente()');
  await wait(150);
  ok('clipboard recebeu o texto', w.__msgCopiada === msg);
  ok('modal fecha depois de copiar', !modal.classList.contains('open'));
  ok('toast de sucesso', ($('toast').className || '').includes('show'));

  /* ── 3. Página 2: cor, tecido e grade próprias ── */
  console.log('\n── 3. Página 2 entra no resumo ──');
  w.eval('adicionarPagina()');
  await wait(600);
  const p2 = w.eval('paginas[paginas.length-1].id');
  w.eval(`adicionarCorExtra('${p2}','#FFFFFF','BRANCO'); $('tipoTecido_${p2}').textContent='PIQUET'; (function(){const g=[...document.querySelectorAll('.gi[data-g="${p2}m"]')];g[0].value='4';recalcGradeExtra(paginas.find(x=>x.id==='${p2}'));})();`);
  await wait(120);
  const msg2 = w.eval('msgClienteTexto()');
  ok('total soma as duas folhas (21+4=25)', msg2.includes('Grade: *25 peças*'));
  ok('linha da cor da página 2', msg2.includes('• Branco — 4 pçs (Masc: PP 4)'));
  ok('cores agregadas sem repetir', msg2.includes('Cores: Preto e Branco'));
  ok('tecido não duplicado', (msg2.match(/Tecido: PIQUET/g) || []).length === 1);

  /* ── 4. Pagamento parcial ── */
  console.log('\n── 4. Entrada parcial ──');
  w.eval("$('entradaVal').value='1000,00'");
  const msg3 = w.eval('msgClienteTexto()');
  ok('mostra restante quando há saldo', msg3.includes('Entrada: R$ 1.000,00 — restante: R$ 497,50'));
  ok('não marca como quitado', !msg3.includes('pedido quitado'));

  /* ── 5. Sem grade: cai para a quantidade dos itens ── */
  console.log('\n── 5. Grade vazia ──');
  w.eval(`document.querySelectorAll('.gi').forEach(el=>{el.value='';});`);
  const msg4 = w.eval('msgClienteTexto()');
  ok('usa a quantidade do item', msg4.includes('Quantidade: *25 peças*'));
  ok('sem linha de grade', !msg4.includes('Grade: *'));

  /* ── Erros de script ── */
  ok('nenhum erro de script na página', erros.length === 0, erros.slice(0, 3));

  console.log('\n===== RESULTADO: ' + pass + ' ok, ' + fail + ' falha(s) =====');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERRO FATAL:', e); process.exit(1); });
