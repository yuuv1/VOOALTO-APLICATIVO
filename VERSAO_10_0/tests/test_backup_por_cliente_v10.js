'use strict';
/* ══ V10.13 — Backup POR CLIENTE + ficha sincronizada em todas as páginas ══

   O pedido (nas palavras do usuário):

     *“sistema de backup de ficha técnica deve me permitir salvar backups
      diferentes baseados no nome do cliente. assim posso criar varias fichas
      com o mesmo numero de pedido porém mudando só o nome.”*

     *“tudo que eu alterar dentro dessas informações DEVE atualizar pra todas
      as páginas simultaneamente.”*

   As decisões combinadas com ele (respostas do questionário):
     1. o espelho vale para os DADOS DA FICHA (cliente, nº, data, previsão,
        aviso, separador, produção, entrada, medidas) — cor, tipo de tecido e
        grade continuam sendo de cada página;
     2. mesmo nome de cliente na lista = o MESMO backup (atualiza);
     3. trocou o nome e salvou = backup NOVO, e o do cliente anterior fica.

   Este arquivo trava:

   A) BACKUP POR CLIENTE
      1. salvar “Cliente A” cria 1 backup;
      2. salvar de novo “Cliente A” ATUALIZA (não duplica);
      3. dois clientes com o MESMO nº de pedido convivem na lista (2 backups);
      4. abrir o backup do A, trocar o nome para B e salvar: nasce o B e o A
         continua intacto (o caso “mesmo pedido, outro cliente”);
      5. a lista mostra cliente + nº do pedido (dá para distinguir);
      6. ⧉ duplica um backup salvo sem mexer no original;
      7. a busca filtra por cliente e por nº.

   B) SINCRONIA ENTRE AS PÁGINAS
      8. dados do cliente digitados na folha 1 chegam às páginas extras;
      9. nº, data, previsão, aviso e separador também (era só o cliente);
     10. e o caminho de VOLTA: editar esses campos na página 2 leva para a
         folha 1 e para as outras páginas;
     11. produção e entrada voltam da página extra para a folha 1;
     12. cor, tipo de tecido e grade continuam independentes (a decisão 1);
     13. uma ficha com 3 páginas reaberta do .json sai com os dados iguais em
         todas (sem “meia ficha” antiga).
*/
const fs = require('fs');
const { JSDOM } = require('jsdom');
const { BASE } = require('./_base');
const { criarIDBFalso } = require('./_fake_idb');

const DB = 'vooalto_ficha_rascunhos_db_v4';
const STORE = 'drafts';
const META = 'vooalto_ficha_rascunhos_v4_meta';

let fail = 0;
const ok = (label, v, extra) => {
  console.log(v ? '  [OK]' : '  [FAIL]', label, extra !== undefined ? '-> ' + JSON.stringify(extra).slice(0, 120) : '');
  if (!v) fail++;
};
const wait = ms => new Promise(r => setTimeout(r, ms));

function abrirApp(indexedDB) {
  const erros = [];
  const dom = new JSDOM(fs.readFileSync(BASE + '/criador_ficha_tecnica/index.html', 'utf-8'), {
    url: 'http://localhost:4800/criador_ficha_tecnica/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = q => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.print = () => {};
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({}, { get: (t, p) => (p === 'canvas' ? this : () => {}), set: () => true }); };
      w.indexedDB = indexedDB;
      w.prompt = () => null;
      w.confirm = () => true;
      w.addEventListener('error', e => erros.push(e.message));
    }
  });
  return { dom, w: dom.window, erros };
}

(async () => {
  console.log('===== V10.13 · BACKUP POR CLIENTE + SINCRONIA DAS PÁGINAS =====');

  /* ══════════ A. BACKUP POR CLIENTE ══════════ */
  {
    const { indexedDB, bancos } = criarIDBFalso({});
    const { dom, w, erros } = abrirApp(indexedDB);
    const d = w.document;
    await wait(1800);

    const $ = id => d.getElementById(id);
    const meta = () => JSON.parse(w.localStorage.getItem(META) || '[]');
    const dados = id => bancos.get(DB) && bancos.get(DB).stores.get(STORE).get(id);
    const setNome = (v) => { $('dc_nome').textContent = v; $('dc_nome').dispatchEvent(new w.Event('input', { bubbles: true })); };
    const setNum = (v) => { $('fichaNum').value = v; $('fichaNum').dispatchEvent(new w.Event('input', { bubbles: true })); };

    console.log('\n── 1. Um backup por cliente, mesmo nº de pedido ──');
    setNome('CLIENTE ALFA'); setNum('3433');
    await wait(200);
    w.eval(`window.prompt=()=>'CLIENTE ALFA';`);
    ok('salvar o cliente Alfa', (await w.eval('v8SalvarFicha()')) === true);
    ok('a lista tem 1 backup', meta().length === 1, meta().map(m => m.name));
    const idAlfa = meta()[0].id;
    ok('o backup guardou o nº 3433', String(dados(idAlfa)._numFicha) === '3433', dados(idAlfa)._numFicha);

    /* mesmo cliente salvo de novo ATUALIZA */
    setNome('CLIENTE ALFA (revisado)');
    await wait(150);
    w.eval(`window.prompt=()=>'CLIENTE ALFA';`);
    await w.eval('v8SalvarFicha()');
    ok('salvar o mesmo cliente não duplica', meta().length === 1, meta().length);
    ok('e atualiza os dados do backup', dados(idAlfa).dc_nome === 'CLIENTE ALFA (revisado)', dados(idAlfa).dc_nome);

    /* OUTRO cliente, MESMO nº de pedido → outro backup */
    setNome('CLIENTE BETA'); setNum('3433');
    await wait(200);
    w.eval(`window.prompt=()=>'CLIENTE BETA';`);
    await w.eval('v8SalvarFicha()');
    ok('outro cliente com o MESMO nº cria outro backup', meta().length === 2, meta().map(m => m.name + '/' + m.num));
    const idBeta = meta()[0].id;
    ok('os dois backups têm o nº 3433', meta().every(m => String(m.num) === '3433'), meta().map(m => m.num));
    ok('o backup do Alfa continua com o nome dele', meta().some(m => m.name === 'CLIENTE ALFA'));
    ok('o backup do Alfa não foi sobrescrito', dados(idAlfa).dc_nome === 'CLIENTE ALFA (revisado)', dados(idAlfa).dc_nome);

    /* a lista mostra cliente + nº (dois clientes, mesmo pedido) */
    const html = $('v8FichasList').innerHTML;
    ok('a lista mostra os dois clientes', html.includes('CLIENTE ALFA') && html.includes('CLIENTE BETA'));
    ok('a lista mostra o nº do pedido em cada linha', (html.match(/Nº 3433/g) || []).length === 2, (html.match(/Nº 3433/g) || []).length);

    console.log('\n── 2. Abrir o backup de um cliente, trocar o nome e salvar ──');
    await w.eval(`v8AbrirFicha('${idAlfa}')`);
    await wait(300);
    ok('abriu o backup do Alfa', $('dc_nome').textContent === 'CLIENTE ALFA (revisado)', $('dc_nome').textContent);
    setNome('CLIENTE GAMA');
    await wait(150);
    w.eval(`window.prompt=()=>'CLIENTE GAMA';`);
    await w.eval('v8SalvarFicha()');
    ok('virou um backup NOVO (3 na lista)', meta().length === 3, meta().map(m => m.name));
    ok('o backup do Alfa continua guardado como estava', dados(idAlfa).dc_nome === 'CLIENTE ALFA (revisado)', dados(idAlfa) && dados(idAlfa).dc_nome);
    ok('o novo backup é do Gama', dados(meta()[0].id).dc_nome === 'CLIENTE GAMA', meta()[0].name);

    console.log('\n── 3. ⧉ duplicar e busca ──');
    const antesDup = meta().length;
    w.eval(`window.prompt=()=>'CLIENTE DELTA';`);
    await w.eval(`v8DuplicarFicha('${idAlfa}')`);
    ok('duplicar cria outro backup', meta().length === antesDup + 1, meta().map(m => m.name));
    ok('o original não muda ao duplicar', dados(idAlfa).dc_nome === 'CLIENTE ALFA (revisado)');
    const idDelta = meta().find(m => m.name === 'CLIENTE DELTA').id;
    ok('a cópia tem os dados do original', dados(idDelta).dc_nome === 'CLIENTE ALFA (revisado)', dados(idDelta).dc_nome);

    $('v8FichaBusca').value = 'beta';
    await w.eval('v8BuscaFicha()');
    await wait(150);
    const filtrada = $('v8FichasList').innerHTML;
    ok('a busca acha pelo nome do cliente (sem caixa)', filtrada.includes('CLIENTE BETA') && !filtrada.includes('CLIENTE ALFA'), filtrada.length);
    $('v8FichaBusca').value = '3433';
    await w.eval('v8BuscaFicha()');
    await wait(150);
    ok('a busca acha pelo nº do pedido', ($('v8FichasList').innerHTML.match(/Nº 3433/g) || []).length === 4, ($('v8FichasList').innerHTML.match(/Nº 3433/g) || []).length);
    await w.eval('v8LimparBuscaFicha()');
    await wait(150);
    ok('limpar a busca mostra todos de novo', ($('v8FichasList').innerHTML.match(/v8AbrirFicha/g) || []).length === 4);

    ok('sem erro de página (A)', erros.length === 0, erros.slice(0, 3));
    dom.window.close();
  }

  /* ══════════ B. SINCRONIA ENTRE AS PÁGINAS ══════════ */
  {
    const { indexedDB } = criarIDBFalso({});
    const { dom, w, erros } = abrirApp(indexedDB);
    const d = w.document;
    await wait(1800);

    const $ = id => d.getElementById(id);
    const ev = el => el.dispatchEvent(new w.Event('input', { bubbles: true }));
    const setCE = (id, v) => { const el = $(id); el.textContent = v; ev(el); };

    console.log('\n── 4. Folha 1 → páginas extras (dados da ficha) ──');
    setCE('dc_nome', 'PORTO VELHO PUBLIMAGEM'); setCE('dc_doc', '05.688.475/0013-70');
    setCE('dc_vendedor', 'Guilherme'); setCE('dc_tel', '(69) 99999-0000');
    setCE('dc_end', 'Av. Brasil, 100'); setCE('dc_cidade', 'PORTO VELHO - RO'); setCE('dc_cep', '76800-000');
    $('fichaNum').value = '3433'; ev($('fichaNum'));
    $('fichaData').value = '2026-11-30'; ev($('fichaData'));
    $('previsao').value = 'URGÊNCIA 14/12/2026'; ev($('previsao'));
    $('avisoTxt').value = '⚠ CONFERIR ANTES DE CORTAR'; ev($('avisoTxt'));
    $('sepTxt').value = '▸ DETALHES DO PEDIDO ◂'; ev($('sepTxt'));
    await wait(250);

    w.eval('adicionarPagina()');
    await wait(600);
    ok('cliente na página 2', $('syn_nome_p2').textContent === 'PORTO VELHO PUBLIMAGEM', $('syn_nome_p2').textContent);
    ok('CPF/CNPJ na página 2', $('syn_doc_p2').textContent === '05.688.475/0013-70');
    ok('vendedor na página 2', $('syn_vendedor_p2').textContent === 'Guilherme');
    ok('telefone/endereço/cidade/CEP na página 2',
      $('syn_tel_p2').textContent === '(69) 99999-0000' && $('syn_end_p2').textContent === 'Av. Brasil, 100' &&
      $('syn_cidade_p2').textContent === 'PORTO VELHO - RO' && $('syn_cep_p2').textContent === '76800-000');
    ok('nº da ficha na página 2', $('fichaNum_p2').value === '3433', $('fichaNum_p2').value);
    ok('data na página 2', $('fichaData_p2').value === '2026-11-30', $('fichaData_p2').value);
    ok('previsão na página 2', $('previsao_p2').value === 'URGÊNCIA 14/12/2026', $('previsao_p2').value);
    ok('aviso na página 2', $('avisoTxt_p2').value === '⚠ CONFERIR ANTES DE CORTAR', $('avisoTxt_p2').value);
    ok('separador na página 2', $('sepTxt_p2').value === '▸ DETALHES DO PEDIDO ◂', $('sepTxt_p2').value);

    /* mudou na folha 1 depois → as extras acompanham (sem esperar salvar) */
    setCE('dc_nome', 'PORTO VELHO PUBLIMAGEM LTDA');
    $('previsao').value = 'URGÊNCIA 20/12/2026'; ev($('previsao'));
    await wait(300);
    ok('nome novo chega na página 2', $('syn_nome_p2').textContent === 'PORTO VELHO PUBLIMAGEM LTDA', $('syn_nome_p2').textContent);
    ok('previsão nova chega na página 2', $('previsao_p2').value === 'URGÊNCIA 20/12/2026', $('previsao_p2').value);

    console.log('\n── 5. Página extra → folha 1 → todas as outras ──');
    /* o cliente na página extra é só espelho (não é editável) — o caminho de
       volta vale para os campos da ficha que existem nas duas folhas */
    $('fichaNum_p2').value = '3499'; ev($('fichaNum_p2'));
    $('fichaData_p2').value = '2026-12-14'; ev($('fichaData_p2'));
    $('previsao_p2').value = 'NOVA PREVISÃO'; ev($('previsao_p2'));
    $('avisoTxt_p2').value = '⚠ AVISO DA PÁGINA 2'; ev($('avisoTxt_p2'));
    $('sepTxt_p2').value = '▸ SEPARADOR DA PÁGINA 2 ◂'; ev($('sepTxt_p2'));
    await wait(400);
    ok('nº digitado na página 2 volta para a folha 1', $('fichaNum').value === '3499', $('fichaNum').value);
    ok('data da página 2 volta para a folha 1', $('fichaData').value === '2026-12-14', $('fichaData').value);
    ok('previsão da página 2 volta para a folha 1', $('previsao').value === 'NOVA PREVISÃO', $('previsao').value);
    ok('aviso da página 2 volta para a folha 1', $('avisoTxt').value === '⚠ AVISO DA PÁGINA 2', $('avisoTxt').value);
    ok('separador da página 2 volta para a folha 1', $('sepTxt').value === '▸ SEPARADOR DA PÁGINA 2 ◂', $('sepTxt').value);

    /* uma terceira página entra já com o dado revisado e recebe o que vier
       depois de qualquer página */
    w.eval('adicionarPagina()');
    await wait(600);
    ok('página 3 nasce com o nº revisado', $('fichaNum_p3').value === '3499', $('fichaNum_p3').value);
    ok('página 3 nasce com o aviso revisado', $('avisoTxt_p3').value === '⚠ AVISO DA PÁGINA 2', $('avisoTxt_p3').value);
    $('previsao_p3').value = 'PREVISÃO VINDA DA PÁGINA 3'; ev($('previsao_p3'));
    await wait(400);
    ok('previsão digitada na página 3 chega à folha 1', $('previsao').value === 'PREVISÃO VINDA DA PÁGINA 3', $('previsao').value);
    ok('e chega também à página 2 (todas simultâneas)', $('previsao_p2').value === 'PREVISÃO VINDA DA PÁGINA 3', $('previsao_p2').value);

    console.log('\n── 6. Produção e entrada nos dois sentidos ──');
    const tr = d.querySelectorAll('#prodLinhas tr')[0].querySelectorAll('input');
    tr[0].value = 'CAMISETA GOLA POLO'; tr[1].value = '47,87'; tr[2].value = '320';
    ev(tr[0]);
    await wait(350);
    const p2 = d.querySelectorAll('#prodLinhas_p2 tr')[0].querySelectorAll('input');
    ok('produção da folha 1 chega na página 2', p2[0].value === 'CAMISETA GOLA POLO' && p2[1].value === '47,87' && p2[2].value === '320', [p2[0].value, p2[1].value, p2[2].value]);
    const p2b = d.querySelectorAll('#prodLinhas_p2 tr')[0].querySelectorAll('input');
    p2b[2].value = '150'; ev(p2b[2]);
    await wait(400);
    const p1 = d.querySelectorAll('#prodLinhas tr')[0].querySelectorAll('input');
    ok('quantidade digitada na página 2 volta para a folha 1', p1[2].value === '150', p1[2].value);
    $('entradaVal_p2').value = '7.659,20'; ev($('entradaVal_p2'));
    await wait(400);
    ok('entrada digitada na página 2 volta para a folha 1', $('entradaVal').value === '7.659,20', $('entradaVal').value);

    console.log('\n── 7. Cor, tecido e grade continuam de cada página (a decisão 1) ──');
    w.eval("document.getElementById('coresList').innerHTML='';adicionarCor('#D4187A','ROSA');");
    await wait(300);
    ok('a cor da folha 1 NÃO invade a página 2', d.querySelectorAll('#coresList_p2 [id^="ci_"]').length === 0, d.querySelectorAll('#coresList_p2 [id^="ci_"]').length);
    w.eval("adicionarCorExtra('p2','#111111','PRETO');");
    await wait(200);
    ok('a cor da página 2 fica na página 2', d.querySelectorAll('#coresList_p2 [id^="ci_"]').length === 1 && d.querySelectorAll('#coresList [id^="ci_"]').length === 1);
    $('tipoTecido').innerHTML = 'PIQUET PA'; ev($('tipoTecido'));
    await wait(300);
    ok('o tipo de tecido da folha 1 não invade a página 2', $('tipoTecido_p2').textContent === '', JSON.stringify($('tipoTecido_p2').textContent));

    console.log('\n── 8. Ficha de 3 páginas reaberta: dados iguais em todas ──');
    w.eval("window.prompt=()=>'PORTO VELHO PUBLIMAGEM LTDA';");
    await w.eval('v8SalvarFicha()');
    await wait(250);
    /* mexe só na página 2 depois de salvar e reabre o backup */
    $('avisoTxt_p2').value = 'AVISO QUE SERÁ DESCARTADO'; ev($('avisoTxt_p2'));
    await wait(300);
    const idSalvo = w.eval('v8FichaAtualId');
    await w.eval(`v8AbrirFicha('${idSalvo}')`);
    await wait(900);
    const ids = w.eval("JSON.stringify(paginas.map(p=>p.id))");
    const listaIds = JSON.parse(ids);
    ok('as páginas voltaram (2 páginas de layout)', listaIds.length === 2, listaIds);
    const iguais = listaIds.every(pid => $('fichaNum_' + pid).value === $('fichaNum').value && $('previsao_' + pid).value === $('previsao').value && $('avisoTxt_' + pid).value === $('avisoTxt').value);
    ok('nº, previsão e aviso batem em todas as páginas depois de reabrir', iguais,
      listaIds.map(pid => [$('fichaNum_' + pid).value, $('previsao_' + pid).value]));

    ok('sem erro de página (B)', erros.length === 0, erros.slice(0, 3));
    dom.window.close();
  }

  console.log(fail ? `\n═══ BACKUP POR CLIENTE: ${fail} FALHA(S) ═══` : '\n═══ BACKUP POR CLIENTE + SINCRONIA: tudo OK ═══');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
