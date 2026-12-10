'use strict';
/* ══ V10 — ETIQUETA DE POSTAGEM: MULTI-ETIQUETA, MULTI-PÁGINA E IMPRESSÃO ══
 *
 * A suíte principal (test_etiqueta_postagem_v10.js) prova a etiqueta
 * ÚNICA. Aqui ficam as provas dos casos que o usuário relatou:
 *
 *  1. FOLHA COM DUAS ETIQUETAS (mesma página, empilhadas):
 *     o motor tem que separar as duas, com os DADOS DE CADA UMA —
 *     DACE, destinatário, remetente, contrato, rastreio, CEP, chave e QR
 *     diferentes. Um QR sobre o outro (o defeito que existiu) reprova.
 *
 *  2. ARQUIVO COM VÁRIAS PÁGINAS (uma etiqueta por página):
 *     o motor tem que ler TODAS as páginas e gerar um PDF com uma página
 *     por etiqueta, cada uma de 100×150 mm, na ordem original.
 *
 *  3. IMPRESSÃO:
 *     a impressão NÃO pode abrir o PDF no visualizador do navegador
 *     (que encolhe e centraliza a etiqueta). Ela tem que montar uma
 *     folha de dentro com a página em 100×150 mm, sem margem.
 *
 * O canvas é substituído por um gerador falso — a MESMA porta que o motor
 * usa no navegador.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');
const { BASE } = require('./_base');

const PDFJS = path.join(BASE, 'assets', 'pdf', 'pdf.min.js');
const WORKER = path.join(BASE, 'assets', 'pdf', 'pdf.worker.min.js');
const MODULO = path.join(BASE, 'criador_etiqueta_postagem');
const AMOSTRAS = path.join(MODULO, 'samples');
const EXEMPLO = path.join(AMOSTRAS, 'exemplo_postagem.pdf');
const MULTI = path.join(AMOSTRAS, 'exemplo_multi_postagem.pdf');
const MULTIPAGINA = path.join(AMOSTRAS, 'exemplo_multipagina.pdf');
const SEM_DACE = path.join(AMOSTRAS, 'exemplo_sem_dace.pdf');
const MOTOR = path.join(MODULO, 'etiqueta_engine.js');
const TELA = path.join(MODULO, 'index.html');

let pass = 0, fail = 0;
function ok(nome, cond, detalhe) {
  if (cond) { pass++; console.log('  [OK] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 200) : '')); }
  else { fail++; console.log('  [FAIL] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 260) : '')); }
}

/* PNG 1×1 transparente: o jsPDF só precisa de uma imagem válida. */
const PNG_1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function canvasFalso(altura) {
  return { width: 4, height: altura || 40, toDataURL: () => PNG_1x1 };
}

/*
 * Canvas DE VERDADE (@napi-rs/canvas, binário pronto): o motor decodifica
 * os códigos desenhando a região da página num canvas e lendo os pixels.
 * Com um canvas falso isso não funciona — e é justamente a decodificação
 * que separa as DUAS etiquetas da folha.
 *
 * O pdf.js, quando roda no Node, tenta usar o pacote "canvas" (que precisa
 * compilar e não funciona numa máquina de CI). Apontamos esse nome para o
 * @napi-rs/canvas — o mesmo truque do conferir_postagem_navegador.js.
 */
const NP = require('@napi-rs/canvas');
const SHIM_CANVAS = require(path.join(__dirname, '..', 'tools', '_canvas_jsdom'));
const carregarOriginal = Module._load;
Module._load = function (request) {
  if (request === 'canvas') return SHIM_CANVAS;
  return carregarOriginal.apply(this, arguments);
};

function criarCanvas(largura, altura) {
  const canvas = NP.createCanvas(Math.max(1, largura || 300), Math.max(1, altura || 150));
  const contextos = {};
  const original = canvas.getContext.bind(canvas);
  canvas.getContext = function (tipo, opcoes) {
    if (!contextos[tipo]) {
      const ctx = original(tipo, opcoes);
      contextos[tipo] = ctx;
      try {
        Object.defineProperty(ctx, 'canvas', {
          configurable: true, enumerable: true,
          get() { return canvas; },
          set(v) { }
        });
      } catch (e) { }
    }
    return contextos[tipo];
  };
  return canvas;
}

/* O jsPDF de verdade: é ele que mede a página e posiciona cada bloco. */
function jsPDFReal() {
  const jsPDF = require(path.join(BASE, 'assets', 'dace', 'jspdf.umd.min.js')).jsPDF;
  return jsPDF;
}

/*
 * JsBarcode e QRCode no Node.
 *
 * No navegador são scripts que mexem no DOM. Aqui entram os pacotes npm
 * (jsbarcode e qrcode), que fazem a mesma coisa sem DOM — e é o que
 * permite desenhar a etiqueta no teste.
 *
 * O QRCode precisa da MESMA interface que o qrcodejs do navegador
 * (_oQRCode.getModuleCount() e isDark), porque é dela que o motor monta
 * a matriz do QR com a zona de silêncio.
 */
const JsBarcodeNode = require('jsbarcode');
const qrcodeNode = require('qrcode');

function QRCodeNode(div, opcoes) {
  const res = qrcodeNode.create(String(opcoes.text), { errorCorrectionLevel: 'M' });
  const n = res.modules.size;
  this._oQRCode = {
    getModuleCount: () => n,
    isDark: (i, j) => !!res.modules.data[i * n + j]
  };
}

(async () => {
  console.log('\n── 1. As amostras de múltiplas etiquetas estão no repositório ──');
  ok('a folha com DUAS etiquetas existe', fs.existsSync(MULTI), MULTI);
  ok('o arquivo com VÁRIAS páginas existe', fs.existsSync(MULTIPAGINA), MULTIPAGINA);
  ok('a folha com duas etiquetas tem conteúdo', fs.existsSync(MULTI) && fs.statSync(MULTI).size > 20000,
    fs.existsSync(MULTI) ? fs.statSync(MULTI).size : 0);
  ok('o arquivo com várias páginas tem conteúdo', fs.existsSync(MULTIPAGINA) && fs.statSync(MULTIPAGINA).size > 20000,
    fs.existsSync(MULTIPAGINA) ? fs.statSync(MULTIPAGINA).size : 0);

  console.log('\n── 2. O motor carrega ──');
  const pdfjs = require(PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
  const ctx = {
    console, pdfjsLib: pdfjs, ZXing: require(path.join(BASE, 'assets', 'dace', 'zxing.min.js')),
    jspdf: { jsPDF: jsPDFReal() },
    JsBarcode: JsBarcodeNode,
    QRCode: QRCodeNode,
    document: {
      createElement: (tag) => {
        if (tag === 'canvas') return criarCanvas(300, 150);
        return { style: {}, appendChild() { }, innerHTML: '', querySelector: () => null };
      }
    },
    location: { href: 'http://localhost:4800/' }
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(MOTOR, 'utf8'), ctx);
  const E = ctx.EtiquetaEngine;
  const I = E._interno;
  ok('o motor exportou a API', !!(E && E.converter && I));
  ok('o motor expõe a rasterização para impressão', typeof E.renderizarParaImpressao === 'function');

  console.log('\n── 3. Uma folha com DUAS etiquetas é lida como DUAS ──');
  const dataMulti = new Uint8Array(fs.readFileSync(MULTI));
  const docMulti = await pdfjs.getDocument({
    data: dataMulti, isEvalSupported: false, useSystemFonts: false, disableFontFace: true
  }).promise;
  ok('a folha de exemplo tem uma página com as duas etiquetas', docMulti.numPages === 1, docMulti.numPages);
  const paginaMulti = await docMulti.getPage(1);
  const etiquetasMulti = await I.extrairEtiquetas(paginaMulti, pdfjs);
  ok('as DUAS etiquetas foram separadas', etiquetasMulti.length === 2, etiquetasMulti.length);

  const [e0, e1] = etiquetasMulti;
  ok('a etiqueta 1 tem o rastreio próprio',
    e0.codigos.rastreio && e0.codigos.rastreio.valor === 'AP123456789BR',
    e0.codigos.rastreio && e0.codigos.rastreio.valor);
  ok('a etiqueta 2 tem OUTRO rastreio',
    e1.codigos.rastreio && e1.codigos.rastreio.valor === 'AP987654321BR',
    e1.codigos.rastreio && e1.codigos.rastreio.valor);
  ok('a etiqueta 1 tem o CEP próprio', e0.codigos.cep && e0.codigos.cep.valor === '30000000',
    e0.codigos.cep && e0.codigos.cep.valor);
  ok('a etiqueta 2 tem OUTRO CEP', e1.codigos.cep && e1.codigos.cep.valor === '40000000',
    e1.codigos.cep && e1.codigos.cep.valor);
  ok('a etiqueta 1 tem o QR lido', !!e0.codigos.qr, e0.codigos.qr && e0.codigos.qr.valor);
  ok('a etiqueta 2 tem OUTRO QR', !!e1.codigos.qr && e1.codigos.qr.valor !== e0.codigos.qr.valor,
    e1.codigos.qr && e1.codigos.qr.valor);
  ok('as duas chaves de acesso são diferentes',
    e0.dace.chave && e1.dace.chave && e0.dace.chave !== e1.dace.chave,
    [e0.dace.chave, e1.dace.chave]);
  const textos = (linhas) => (linhas || []).map(l => (typeof l === 'string' ? l : l.texto)).join(' ');
  ok('a etiqueta 1 é da Maria', /MARIA/.test(textos(e0.postal.destinoLinhas)),
    textos(e0.postal.destinoLinhas));
  ok('a etiqueta 2 é do José', /JOSE/.test(textos(e1.postal.destinoLinhas)),
    textos(e1.postal.destinoLinhas));

  /* O defeito que existiu: o QR da segunda etiqueta era desenhado por
     cima do da primeira. As duas molduras de QR têm que estar em
     posições DIFERENTES na folha. */
  const regiao = (et) => {
    const qr = et.codigos.qr;
    return qr && qr.regiao ? [qr.regiao.x0, qr.regiao.y0, qr.regiao.x1, qr.regiao.y1] : null;
  };
  const r0 = regiao(e0), r1 = regiao(e1);
  ok('os dois QRs estão em posições diferentes na folha',
    r0 && r1 && (r0[1] !== r1[1] || r0[0] !== r1[0]), { primeiro: r0, segundo: r1 });
  ok('o segundo QR está ABAIXO do primeiro (empilhados)',
    r0 && r1 && r1[1] > r0[3], { primeiro: r0, segundo: r1 });

  console.log('\n── 4. Um arquivo com VÁRIAS páginas é lido página por página ──');
  const dataPaginas = new Uint8Array(fs.readFileSync(MULTIPAGINA));
  const docPaginas = await pdfjs.getDocument({
    data: dataPaginas, isEvalSupported: false, useSystemFonts: false, disableFontFace: true
  }).promise;
  ok('o arquivo de exemplo tem DUAS páginas', docPaginas.numPages === 2, docPaginas.numPages);

  const porPagina = [];
  for (let i = 1; i <= docPaginas.numPages; i++) {
    const pg = await docPaginas.getPage(i);
    const ets = await I.extrairEtiquetas(pg, pdfjs);
    porPagina.push({ pagina: i, etiquetas: ets });
  }
  ok('cada página traz a sua etiqueta', porPagina.every(p => p.etiquetas.length === 1),
    porPagina.map(p => p.etiquetas.length));
  ok('a página 1 é a etiqueta da Maria',
    /MARIA/.test(textos(porPagina[0].etiquetas[0].postal.destinoLinhas)));
  ok('a página 2 é a etiqueta do José',
    /JOSE/.test(textos(porPagina[1].etiquetas[0].postal.destinoLinhas)));
  ok('os rastreios de cada página são diferentes',
    porPagina[0].etiquetas[0].codigos.rastreio.valor !== porPagina[1].etiquetas[0].codigos.rastreio.valor,
    porPagina.map(p => p.etiquetas[0].codigos.rastreio.valor));

  console.log('\n── 5. O PDF gerado tem UMA PÁGINA por etiqueta ──');
  /* O PDF gerado é lido de volta: é a prova de que saiu com as páginas
     do tamanho da etiqueta e com o conteúdo de cada uma. */
  async function conferirPdfGerado(bytes) {
    const d = await pdfjs.getDocument({
      data: bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes),
      isEvalSupported: false, useSystemFonts: false, disableFontFace: true
    }).promise;
    const paginas = [];
    for (let i = 1; i <= d.numPages; i++) {
      const pg = await d.getPage(i);
      const vp = pg.getViewport({ scale: 1 });
      const texto = (await pg.getTextContent()).items.map(it => it.str).join(' ');
      paginas.push({
        larguraMm: vp.width / 72 * 25.4,
        alturaMm: vp.height / 72 * 25.4,
        texto
      });
    }
    return paginas;
  }

  const resMulti = await E.converter(dataMulti);
  ok('o gerador diz quantas etiquetas leu', resMulti.total === 2, resMulti.total);
  const paginasMulti = await conferirPdfGerado(new Uint8Array(await resMulti.blob.arrayBuffer()));
  ok('o PDF gerado tem DUAS páginas', paginasMulti.length === 2, paginasMulti.length);
  ok('cada página do PDF gerado tem 100×150 mm',
    paginasMulti.every(p => Math.abs(p.larguraMm - 100) < 0.6 && Math.abs(p.alturaMm - 150) < 0.6),
    paginasMulti.map(p => [+p.larguraMm.toFixed(1), +p.alturaMm.toFixed(1)]));
  ok('a página 1 é a etiqueta da Maria', /MARIA DE TESTE SILVA/.test(paginasMulti[0].texto),
    paginasMulti[0].texto.slice(0, 120));
  ok('a página 2 é a etiqueta do José', /JOSE DE TESTE SOUZA/.test(paginasMulti[1].texto),
    paginasMulti[1].texto.slice(0, 120));
  ok('a página 1 NÃO é a etiqueta do José', !/JOSE DE TESTE/.test(paginasMulti[0].texto));
  ok('a página 2 NÃO é a etiqueta da Maria', !/MARIA DE TESTE/.test(paginasMulti[1].texto));
  ok('a página 1 tem o rastreio da Maria', /AP 123 456 789 BR/.test(paginasMulti[0].texto),
    paginasMulti[0].texto.slice(0, 200));
  ok('a página 2 tem o rastreio do José', /AP 987 654 321 BR/.test(paginasMulti[1].texto),
    paginasMulti[1].texto.slice(0, 200));
  ok('cada etiqueta tem o seu ZPL', resMulti.zpls && resMulti.zpls.length === 2,
    resMulti.zpls && resMulti.zpls.length);
  ok('o ZPL da página 1 tem o rastreio da Maria',
    resMulti.zpls[0].includes('AP123456789BR') && !resMulti.zpls[0].includes('AP987654321BR'));
  ok('o ZPL da página 2 tem o rastreio do José',
    resMulti.zpls[1].includes('AP987654321BR') && !resMulti.zpls[1].includes('AP123456789BR'));
  ok('os dois ZPLs têm o tamanho da ZD220 (100×150 mm)',
    resMulti.zpls.every(z => z.includes('^PW799') && z.includes('^LL1199')));
  ok('a ordem das etiquetas segue a ordem da folha',
    resMulti.modelos[0].destino.join(' ').includes('MARIA') &&
    resMulti.modelos[1].destino.join(' ').includes('JOSE'),
    resMulti.modelos.map(m => m.destino[0]));

  const resPaginas = await E.converter(dataPaginas);
  ok('o arquivo de várias páginas gera DUAS etiquetas', resPaginas.total === 2, resPaginas.total);
  const paginasMulti2 = await conferirPdfGerado(new Uint8Array(await resPaginas.blob.arrayBuffer()));
  ok('o PDF gerado tem DUAS páginas', paginasMulti2.length === 2, paginasMulti2.length);
  ok('cada página do PDF gerado tem 100×150 mm',
    paginasMulti2.every(p => Math.abs(p.larguraMm - 100) < 0.6 && Math.abs(p.alturaMm - 150) < 0.6),
    paginasMulti2.map(p => [+p.larguraMm.toFixed(1), +p.alturaMm.toFixed(1)]));
  ok('a página 1 do PDF gerado é a etiqueta da Maria',
    /MARIA DE TESTE SILVA/.test(paginasMulti2[0].texto), paginasMulti2[0].texto.slice(0, 100));
  ok('a página 2 do PDF gerado é a etiqueta do José',
    /JOSE DE TESTE SOUZA/.test(paginasMulti2[1].texto), paginasMulti2[1].texto.slice(0, 100));
  ok('a ordem entre as páginas é preservada',
    resPaginas.modelos[0].destino.join(' ').includes('MARIA') &&
    resPaginas.modelos[1].destino.join(' ').includes('JOSE'),
    resPaginas.modelos.map(m => m.destino[0]));

  console.log('\n── 5b. A DACE em etiqueta SEPARADA ──');
  /*
   * Quem manda pelos Correios precisa de DUAS etiquetas no pacote: uma
   * com o ENDEREÇO (a de postagem) e outra com a DACE (o documento
   * fiscal, com a chave de acesso e o QR). São duas folhas separadas.
   */
  const resSeparado = await E.converter(dataMulti, { daceSeparada: true });
  ok('o gerador conta as ETIQUETAS do PDF (2, não 4)',
    resSeparado.total === 2, resSeparado.total);
  ok('o PDF tem o DOBRO de páginas (postagem + DACE de cada uma)',
    resSeparado.totalPaginas === 4, resSeparado.totalPaginas);
  ok('as páginas saem na ordem: postagem, DACE, postagem, DACE',
    JSON.stringify(resSeparado.tipos) === JSON.stringify(['postagem', 'dace', 'postagem', 'dace']),
    resSeparado.tipos);
  ok('cada etiqueta tem o seu ZPL de postagem e o seu ZPL da DACE',
    resSeparado.zpls.length === 4, resSeparado.zpls.length);
  ok('o ZPL de postagem NÃO tem a chave (ela foi para a etiqueta da DACE)',
    !resSeparado.zpls[0].includes(resMulti.modelos[0].dace.chave));
  ok('o ZPL da DACE TEM a chave de acesso',
    resSeparado.zpls[1].includes(resMulti.modelos[0].dace.chave));
  ok('o ZPL da DACE tem o QR nativo (^BQN)',
    resSeparado.zpls[1].includes('^BQN'));

  const paginasSep = await conferirPdfGerado(new Uint8Array(await resSeparado.blob.arrayBuffer()));
  ok('o PDF separado tem 4 páginas', paginasSep.length === 4, paginasSep.length);
  ok('todas as páginas do PDF separado têm 100×150 mm',
    paginasSep.every(p => Math.abs(p.larguraMm - 100) < 0.6 && Math.abs(p.alturaMm - 150) < 0.6),
    paginasSep.map(p => [+p.larguraMm.toFixed(1), +p.alturaMm.toFixed(1)]));
  ok('a página 1 é a etiqueta de POSTAGEM (endereço do cliente)',
    /MARIA DE TESTE SILVA/.test(paginasSep[0].texto) &&
    /AP 123 456 789 BR/.test(paginasSep[0].texto),
    paginasSep[0].texto.slice(0, 110));
  /* A chave sai QUEBRADA em linhas no PDF (é assim no papel), então a
     comparação é feita com os dígitos colados. */
  const digitos = t => (t || '').replace(/\D/g, '');
  ok('a página 1 de postagem NÃO tem a chave de acesso',
    !digitos(paginasSep[0].texto).includes(resMulti.modelos[0].dace.chave));
  ok('a página 2 é a etiqueta da DACE',
    /Chave de Acesso DC-e/.test(paginasSep[1].texto) &&
    digitos(paginasSep[1].texto).includes(resMulti.modelos[0].dace.chave),
    paginasSep[1].texto.slice(0, 110));
  ok('a página 2 da DACE tem o remetente e o transportador',
    /REMETENTE/.test(paginasSep[1].texto) && /TRANSPORTADORA/.test(paginasSep[1].texto),
    paginasSep[1].texto.slice(0, 160));
  ok('a página 3 é a postagem do José (a 2ª etiqueta)',
    /JOSE DE TESTE SOUZA/.test(paginasSep[2].texto),
    paginasSep[2].texto.slice(0, 110));
  ok('a página 4 é a DACE do José',
    digitos(paginasSep[3].texto).includes(resMulti.modelos[1].dace.chave),
    paginasSep[3].texto.slice(0, 110));

  /* A etiqueta de postagem sem a chave não pode estourar a folha: o
     espaço que a chave ocupava volta para o símbolo e para o texto. */
  ok('a etiqueta de postagem cabe em 100×150 mm',
    resSeparado.auditorias[0].cabe === true,
    { usada: +resSeparado.auditorias[0].alturaUsada.toFixed(1),
      disponivel: +resSeparado.auditorias[0].alturaDisponivel.toFixed(1) });
  ok('a etiqueta da DACE cabe em 100×150 mm',
    resSeparado.auditorias[1].cabe === true,
    { usada: +resSeparado.auditorias[1].alturaUsada.toFixed(1),
      disponivel: +resSeparado.auditorias[1].alturaDisponivel.toFixed(1) });
  ok('a etiqueta de postagem aproveita o espaço (sai maior que a de uma folha só)',
    resSeparado.auditorias[0].alturaUsada > resMulti.auditorias[0].alturaUsada,
    { separada: +resSeparado.auditorias[0].alturaUsada.toFixed(1),
      unica: +resMulti.auditorias[0].alturaUsada.toFixed(1) });

  /* ── A RESERVA: PDF sem chave de DACE ──────────────────────────────
     Se a pessoa pediu "duas etiquetas" e o PDF não tem chave, a
     etiqueta de postagem CONTINUA com a chave dela. A chave não pode
     sumir do papel só porque alguém marcou a opção. */
  const semDace = await E.converter(new Uint8Array(fs.readFileSync(SEM_DACE)), { daceSeparada: true });
  ok('sem chave de DACE não sai página de DACE',
    semDace.tipos.every(t => t === 'postagem'), semDace.tipos);
  ok('sem chave de DACE sai uma página por etiqueta (2)',
    semDace.totalPaginas === 2, semDace.totalPaginas);
  const paginasSem = await conferirPdfGerado(new Uint8Array(await semDace.blob.arrayBuffer()));
  /* Sem chave no PDF, os dois modos têm que dar a MESMA etiqueta: o
     modo separado não pode encurtar a etiqueta de postagem à toa
     (o lugar da chave é dela). */
  const unicaSem = await E.converter(new Uint8Array(fs.readFileSync(SEM_DACE)));
  const paginasUnicas = await conferirPdfGerado(new Uint8Array(await unicaSem.blob.arrayBuffer()));
  ok('sem chave de DACE a etiqueta separada é IGUAL à de uma folha só',
    paginasSem[0].texto === paginasUnicas[0].texto,
    { separada: paginasSem[0].texto.slice(0, 60), unica: paginasUnicas[0].texto.slice(0, 60) });
  ok('sem chave de DACE a etiqueta de postagem não encurta',
    semDace.auditorias[0].alturaUsada === unicaSem.auditorias[0].alturaUsada,
    { separada: +semDace.auditorias[0].alturaUsada.toFixed(1),
      unica: +unicaSem.auditorias[0].alturaUsada.toFixed(1) });

  console.log('\n── 6. A impressão sai no tamanho exato da etiqueta ──');

  /* A rasterização: cada página do PDF gerado vira uma imagem no tamanho
     da etiqueta (100×150 mm na dpi pedida). É isso que a folha de dentro
     usa — e é o que substitui o visualizador de PDF do navegador. */
  const paginasImg = await E.renderizarParaImpressao(
    new Uint8Array(await resMulti.blob.arrayBuffer()), 300);
  ok('a rasterização devolve uma imagem por etiqueta',
    paginasImg.length === 2, paginasImg.length);
  ok('a imagem sai em PNG', paginasImg.every(p => /^data:image\/png;base64,/.test(p.png)),
    (paginasImg[0].png || '').slice(0, 40));
  ok('a imagem tem a proporção da etiqueta (100×150 mm)',
    paginasImg.every(p => {
      const larg = p.larguraPx / (p.alturaPx / 150);
      return Math.abs(larg - 100) < 1.5;
    }), paginasImg.map(p => [p.larguraPx, p.alturaPx]));
  ok('a imagem tem resolução de impressão (≥ 250 dpi na largura)',
    paginasImg.every(p => p.larguraPx >= 900), paginasImg.map(p => p.larguraPx));

  /*
   * O TEXTO tem que estar na imagem.
   *
   * O PDF usa as fontes padrão do PDF (Helvetica), que não vêm embutidas.
   * Se o pdf.js for configurado para não usar as fontes do sistema, a
   * imagem sai com as barras, o QR e as faixas pretas — e SEM UMA LETRA.
   * A etiqueta impressa viria em branco.
   */
  async function contarEscuros(pngBase64, y0, y1) {
    const buf = Buffer.from(pngBase64.split(',')[1], 'base64');
    /* O PNG é decodificado pelo próprio @napi-rs/canvas. */
    const img = await NP.loadImage(buf);
    const tela = criarCanvas(img.width, img.height);
    const ctx = tela.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const dados = ctx.getImageData(0, 0, img.width, img.height).data;
    let escuros = 0;
    const topo = Math.floor(img.height * y0), base = Math.floor(img.height * y1);
    for (let y = topo; y < base; y++) {
      for (let x = 0; x < img.width; x++) {
        const i = (y * img.width + x) * 4;
        if (dados[i] < 140 && dados[i + 1] < 140 && dados[i + 2] < 140) escuros++;
      }
    }
    return escuros;
  }
  const escurosCabecalho = await contarEscuros(paginasImg[0].png, 0.02, 0.12);
  ok('a imagem da impressão tem o TEXTO do cabeçalho (não só as barras)',
    escurosCabecalho > 800, escurosCabecalho);
  const escurosFaixa = await contarEscuros(paginasImg[0].png, 0.30, 0.38);
  ok('a imagem da impressão tem a faixa preta e o texto do destinatário',
    escurosFaixa > 800, escurosFaixa);

  const tela = fs.readFileSync(TELA, 'utf-8');
  ok('a tela tem um botão de impressão', tela.includes('imprimir()'));
  ok('a impressão NÃO abre o PDF no visualizador do navegador',
    !/f\.src\s*=\s*previewUrl/.test(tela),
    'o iframe de impressão não usa mais o blob do PDF');
  ok('a tela declara a página de impressão em 100×150 mm',
    /@page\{size:100mm 150mm;margin:0\}/.test(tela));
  ok('a folha de impressão põe cada etiqueta em 100×150 mm',
    /\.folha\{width:100mm;height:150mm/.test(tela));
  ok('a folha de impressão quebra a página entre uma etiqueta e outra',
    /page-break-after:always/.test(tela));
  ok('a tela esconde o resto da tela quando impressa',
    /@media print[\s\S]*body>\*:not\(#superficieImpressao\)\{display:none/.test(tela));
  ok('a impressão usa a imagem rasterizada da etiqueta (não o PDF)',
    /<img src="'\+p\.png\+/.test(tela));
  ok('a tela guarda os bytes do PDF para a impressão', /pdfBytes=res\.bytes/.test(tela));
  ok('a tela tem o controle de formato de impressão (uma ou duas etiquetas)',
    tela.includes('modoUma') && tela.includes('modoDupla'));
  ok('a tela passa a escolha para o motor',
    /converter\(dados,\s*\{\s*daceSeparada:/.test(tela));
  ok('a tela explica as duas opções para quem lê',
    /postagem \(endereço\)/.test(tela) && /DACE/.test(tela));

  console.log('\n' + (fail === 0
    ? `RESULTADO: ${pass} verificações OK, nenhuma falha.`
    : `RESULTADO: ${pass} OK, ${fail} FALHA(S).`));
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('ERRO NA SUÍTE:', e); process.exit(1); });
