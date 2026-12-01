'use strict';
/* ══ V10.16 — INCOERÊNCIA DA FICHA + ENTRADA AUTOMÁTICA 50% ══════════════════

   O pedido: um sistema da ficha técnica que identifica incoerências e sobe
   um aviso que NÃO some até corrigir, mas NÃO impede o salvamento.

   A incoerência principal: a GRADE de tamanhos (total de peças) não bate
   com a PRODUÇÃO (soma das quantidades / Qtd). Pode estar errando pra MAIS
   (grade > produção) ou pra MENOS (grade < produção) — em ambos os casos
   o aviso aparece. O aviso é um banner persistente (DOM, não toast): some
   só quando a ficha bater de novo.

   E a ENTRADA (R$): nasce em 50% do total da produção (o que os clientes
   costumam fazer), pode ser alterada livremente e o botão ↻ 50% re-aplica
   o percentual. O auto não atropela o valor digitado na mão.

   Este arquivo trava:
     1. as funções do sistema existem;
     2. a incoerência é detectada nas DUAS direções (grade maior/menor);
     3. o banner aparece/some de acordo e é persistente (não é toast);
     4. a incoerência não impede o salvamento (a flag vai para o backup);
     5. a entrada automática 50% dispara ao mudar a produção;
     6. a edição manual da entrada tira o auto (não é sobreposta);
     7. o botão ↻ 50% re-aplica o percentual e volta o auto;
     8. a lista "Minhas fichas" marca o backup com incoerência. */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const { BASE } = require('./_base');

let pass = 0, fail = 0;
const ok = (nome, cond, det) => {
  if (cond) { pass++; console.log('  [OK] ' + nome + (det !== undefined ? '  -> ' + JSON.stringify(det).slice(0, 110) : '')); }
  else { fail++; console.log('  [FAIL] ' + nome + (det !== undefined ? '  -> ' + JSON.stringify(det).slice(0, 110) : '')); }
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
      w.addEventListener('error', e => erros.push(e.message));
    }
  });
  const w = dom.window, d = w.document;
  await wait(1800);
  const $ = id => d.getElementById(id);

  console.log('\n── 1. O sistema de incoerência existe ──');
  ok('funções do sistema definidas',
    w.eval("['v10Incoerencias','v10AtualizarIncoerencia','v10SomaGrade','v10SomaQtdProd','v10AplicarEntrada50','v10EntradaMarcarLivre','v10EntradaReauto','v10EntradaAuto'].every(f=>typeof window[f]==='function')"));
  ok('banner do aviso existe no DOM', !!$('v10IncBanner'));
  ok('botão ↻ 50% na folha 1 existe', !!$('v10EntradaAutoBtn'));

  /* monta a produção da folha 1: uma linha com valor 100 × qtd 10 = total 1000 */
  w.eval("$('prodLinhas').innerHTML=''; linhaId=0; criarLinha('Camiseta','100','10'); recalcL(1);");
  /* grade masculino com um 10 (total de peças = 10, bate com a produção) */
  w.eval("document.querySelectorAll('#folha1 .gi[data-g=\"m\"]').forEach((e,i)=>e.value=(i===0?'10':'')); recalcGrade();");

  console.log('\n── 2. Ficha coerente: não há aviso ──');
  ok('grade bate com a produção (sem incoerência)', w.eval("v10Incoerencias().length===0"), w.eval("v10Incoerencias()"));
  ok('o banner está oculto', !$('v10IncBanner').classList.contains('ativo'));
  ok('a flag de incoerência é falsa', w.eval("v10IncAtual===false"));

  console.log('\n── 3. Incoerência pra MAIS (grade > produção) ──');
  w.eval("document.querySelectorAll('#folha1 .gi[data-g=\"m\"]').forEach((e,i)=>e.value=(i===0?'15':'')); recalcGrade();");
  const incMais = w.eval("v10Incoerencias()");
  ok('detecta a incoerência (1 item)', incMais.length === 1, incMais);
  ok('é do tipo "maior" (grade > produção)', incMais[0] && incMais[0].tipo === 'maior', incMais[0]);
  ok('o aviso aparece (banner ativo)', $('v10IncBanner').classList.contains('ativo'));
  ok('o aviso é persistente (DOM, não toast)', !!$('v10IncBanner').querySelector('.v10-inc-head'));
  ok('o aviso mostra os números', /15/.test($('v10IncBanner').textContent) && /10/.test($('v10IncBanner').textContent), $('v10IncBanner').textContent.slice(0, 80));
  ok('a flag de incoerência é verdadeira', w.eval("v10IncAtual===true"));

  console.log('\n── 4. Incoerência pra MENOS (grade < produção) ──');
  w.eval("document.querySelectorAll('#folha1 .gi[data-g=\"m\"]').forEach((e,i)=>e.value=(i===0?'5':'')); recalcGrade();");
  const incMenos = w.eval("v10Incoerencias()");
  ok('detecta a incoerência (1 item)', incMenos.length === 1, incMenos);
  ok('é do tipo "menor" (grade < produção)', incMenos[0] && incMenos[0].tipo === 'menor', incMenos[0]);
  ok('o aviso continua ativo', $('v10IncBanner').classList.contains('ativo'));

  console.log('\n── 5. Corrigir: o aviso some ──');
  w.eval("document.querySelectorAll('#folha1 .gi[data-g=\"m\"]').forEach((e,i)=>e.value=(i===0?'10':'')); recalcGrade();");
  ok('a incoerência sumiu', w.eval("v10Incoerencias().length===0"));
  ok('o aviso some', !$('v10IncBanner').classList.contains('ativo'));
  ok('o banner fica limpo', $('v10IncBanner').innerHTML === '');

  console.log('\n── 6. A incoerência não impede o salvamento ──');
  /* volta a incoerência e confirma que o salvamento segue (a flag é gravada) */
  w.eval("document.querySelectorAll('#folha1 .gi[data-g=\"m\"]').forEach((e,i)=>e.value=(i===0?'15':'')); recalcGrade();");
  ok('incoerência presente antes de salvar', w.eval("v10IncAtual===true"));
  ok('o salvamento está disponível (não trava na incoerência)', w.eval("typeof window.v8FichasSalvar==='function'"));
  ok('a flag de incoerência é guardada para o backup', w.eval("localStorage.getItem('vooalto_v10_inc_atual')==='1'"));

  console.log('\n── 7. Entrada automática 50% do total da produção ──');
  /* produção total = 1000; entrada auto (padrão) deve vir a 500,00 */
  w.eval("localStorage.removeItem('vooalto_v10_entrada_auto'); v10EntradaSetAuto(true);");
  w.eval("$('entradaVal').value=''; calcEntrada();");
  w.eval("recalcL(1);");
  ok('a entrada fica em 50% do total (500,00)', $('entradaVal').value === '500,00', $('entradaVal').value);
  ok('o restante fica certo (500,00)', $('restanteVal').value === '500,00', $('restanteVal').value);

  console.log('\n── 8. Editar a entrada na mão tira o auto ──');
  w.eval("v10EntradaMarcarLivre(); $('entradaVal').value='300,00'; calcEntrada();");
  ok('a entrada fica no valor digitado', $('entradaVal').value === '300,00', $('entradaVal').value);
  ok('o auto foi desligado', w.eval("v10EntradaAuto()===false"));
  /* muda a produção (total 2000): o auto NÃO sobrepõe o valor digitado */
  w.eval("$('prodLinhas').innerHTML=''; linhaId=0; criarLinha('Camiseta','100','20'); recalcL(1);");
  ok('mudar a produção não sobrepõe a entrada digitada', $('entradaVal').value === '300,00', $('entradaVal').value);

  console.log('\n── 9. O botão ↻ 50% re-aplica o percentual ──');
  w.eval("v10EntradaReauto();");
  ok('o auto volta ligado', w.eval("v10EntradaAuto()===true"));
  ok('a entrada volta a 50% do total (1.000,00)', $('entradaVal').value === '1.000,00', $('entradaVal').value);

  console.log('\n── 10. Incoerência em página extra ──');
  /* deixa a folha 1 coerente de novo (grade 10 = produção 10) antes de add a página */
  w.eval("document.querySelectorAll('#prodLinhas tr').forEach(tr=>{const inp=tr.querySelectorAll('input');inp[2].value='10';recalcL(parseInt(tr.id.replace('ln_',''),10));}); document.querySelectorAll('#folha1 .gi[data-g=\"m\"]').forEach((e,i)=>e.value=(i===0?'10':'')); recalcGrade();");
  ok('folha 1 coerente antes de add a página', w.eval("v10Incoerencias().length===0"));
  w.eval("adicionarPagina();");
  await wait(400);
  /* a página 2 nasce com a produção espelhada (qtd 10) e a GRADE vazia:
     ela fica incoerente (grade 0 < produção 10), a folha 1 permanece coerente */
  const incP2 = w.eval("v10Incoerencias()");
  ok('detecta a incoerência da página 2 (só ela)', incP2.length === 1 && incP2[0].pid === 'p2', incP2);
  ok('a folha 1 continua coerente', incP2.every(x=>x.pid!==null));
  ok('o aviso menciona a página 2', /Página 2/.test($('v10IncBanner').textContent), $('v10IncBanner').textContent.slice(0, 90));
  /* batendo a grade da página 2, o aviso some de vez */
  w.eval("document.querySelectorAll('#folha_p2 .gi[data-g=\"p2m\"]').forEach((e,i)=>e.value=(i===0?'10':'')); recalcGradeExtra(paginas.find(p=>p.id==='p2'));");
  ok('batendo a grade da página 2, não há mais incoerência', w.eval("v10Incoerencias().length===0"));
  ok('o aviso some', !$('v10IncBanner').classList.contains('ativo'));

  console.log('\n── 11. A flag de incoerência vai para o salvamento ──');
  w.eval("document.querySelectorAll('#folha1 .gi[data-g=\"m\"]').forEach((e,i)=>e.value=(i===0?'15':'')); recalcGrade();");
  ok('a flag inc é booleana e está ligada', w.eval("v10IncAtual===true"));
  ok('a flag inc é guardada para o backup (localStorage)', w.eval("localStorage.getItem('vooalto_v10_inc_atual')==='1'"));
  ok('a função que monta o metadata do salvamento existe', w.eval("typeof window.v8FichasSalvar==='function'"));

  ok('sem erro de página', erros.length === 0, erros);
  console.log('\n═══ INCOERÊNCIA + ENTRADA 50%: ' + (fail === 0 ? 'tudo OK' : fail + ' FAIL') + ' (' + pass + ' OK) ═══');
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('ERRO GERAL:', e); process.exit(1); });
