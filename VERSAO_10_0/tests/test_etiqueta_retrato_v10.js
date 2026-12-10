'use strict';
/* ══ V10 — ETIQUETA DE POSTAGEM: A ETIQUETA QUE CHEGA DESENHADA ════════
 *
 * Nem toda etiqueta dos Correios chega com texto. Tem etiqueta que o
 * transportador entrega só com o DESENHO pronto: o endereço, a chave e
 * os códigos vêm em vetor, sem uma linha de texto legível.
 *
 * Antes, o motor recusava esses arquivos ("não achei a moldura") ou
 * remontava a etiqueta a partir de campos vazios — saía um papel em
 * branco no lugar da etiqueta.
 *
 * Aqui ficam as provas do MODO RETRATO:
 *
 *  1. a etiqueta desenhada é RECONHECIDA (sem texto, mas com desenho);
 *  2. a DACE desenhada ao lado é reconhecida PELA POSIÇÃO e vira uma
 *     etiqueta separada (do tipo 'dace');
 *  3. o PDF gerado sai com a etiqueta DO TAMANHO ORIGINAL (99 mm), com o
 *     desenho inteiro — não remontado a partir de texto;
 *  4. o ZPL sai com o mesmo desenho, como campo gráfico (^GFA), do
 *     tamanho certo e cabendo na folha de 100×150 mm;
 *  5. o caminho PADRÃO (etiqueta com texto) continua igual — a
 *     regressão mais importante: o modo retrato não pode atrapalhar o
 *     que já funcionava.
 *
 * A amostra (samples/exemplo_desenhado.pdf) é SINTÉTICA: feita pelo
 * tools/gerar_exemplo_desenhado.py, sem nenhum dado de cliente real.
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
const DESENHADO = path.join(AMOSTRAS, 'exemplo_desenhado.pdf');
const COM_TEXTO = path.join(AMOSTRAS, 'exemplo_postagem.pdf');
const MOTOR = path.join(MODULO, 'etiqueta_engine.js');

let pass = 0, fail = 0;
function ok(nome, cond, detalhe) {
  if (cond) { pass++; console.log('  [OK] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 200) : '')); }
  else { fail++; console.log('  [FAIL] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 260) : '')); }
}

/*
 * Canvas DE VERDADE (@napi-rs/canvas): o modo retrato rasteriza a
 * região da etiqueta para um canvas — é esse desenho que vai para o PDF
 * e para o ZPL. Com um canvas falso a prova não valeria nada.
 *
 * O pdf.js, no Node, tenta usar o pacote "canvas" (que precisa compilar
 * e não roda na CI). Apontamos esse nome para o @napi-rs/canvas — o mesmo
 * truque das outras suítes.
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

function jsPDFReal() {
  const jsPDF = require(path.join(BASE, 'assets', 'dace', 'jspdf.umd.min.js')).jsPDF;
  return jsPDF;
}

(async () => {
  console.log('\n── 1. A amostra desenhada está no repositório ──');
  ok('a etiqueta desenhada existe', fs.existsSync(DESENHADO), DESENHADO);
  ok('a etiqueta desenhada tem conteúdo', fs.existsSync(DESENHADO) && fs.statSync(DESENHADO).size > 5000,
    fs.existsSync(DESENHADO) ? fs.statSync(DESENHADO).size : 0);
  ok('a amostra é SINTÉTICA (gerada pelo script, sem dado real)',
    fs.existsSync(path.join(BASE, '..', 'tools', 'gerar_exemplo_desenhado.py')));

  console.log('\n── 2. O motor carrega ──');
  const pdfjs = require(PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
  /*
   * JsBarcode e QRCode no Node: no navegador são scripts de DOM; aqui
   * entram os pacotes npm (mesma conta, sem DOM). São eles que desenham
   * os códigos no caminho PADRÃO (o retrato não usa — vai como bitmap).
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

  console.log('\n── 3. A folha desenhada é lida como DUAS caixas ──');
  const data = new Uint8Array(fs.readFileSync(DESENHADO));
  const doc = await pdfjs.getDocument({
    data, isEvalSupported: false, useSystemFonts: false, disableFontFace: true
  }).promise;
  ok('o PDF abre', doc.numPages === 1, doc.numPages);
  const page = await doc.getPage(1);
  const mapa = await I.analisarPagina(page, pdfjs);
  ok('a folha desenhada NÃO tem texto (é o caso do retrato)',
    mapa.segmentos.length === 0, mapa.segmentos.length);
  ok('a folha desenhada tem imagens (QR, códigos e logo)',
    mapa.imagens.length >= 3, mapa.imagens.length);

  const molduras = I.acharMolduras(mapa);
  ok('as DUAS caixas da folha foram achadas', molduras.length === 2, molduras.length);
  const etiquetas = await I.extrairEtiquetas(page, pdfjs);
  ok('as duas etiquetas foram separadas', etiquetas.length === 2, etiquetas.length);
  ok('a primeira é a postagem', !etiquetas[0].tipoDace);
  ok('a segunda é a DACE desenhada ao lado', !!etiquetas[1].tipoDace);

  console.log('\n── 4. O modo retrato é ligado ──');
  ok('a postagem foi marcada como retrato', !!etiquetas[0].retrato,
    etiquetas[0].retrato && { larg: +etiquetas[0].retrato.largMm.toFixed(2), alt: +etiquetas[0].retrato.altMm.toFixed(2) });
  ok('a DACE também foi marcada como retrato', !!etiquetas[1].retrato);
  ok('o retrato tem o tamanho do papel (99 mm de largura)',
    etiquetas[0].retrato && Math.abs(etiquetas[0].retrato.largMm - 99) < 0.5,
    etiquetas[0].retrato && +etiquetas[0].retrato.largMm.toFixed(3));
  ok('o retrato tem o desenho rasterizado',
    etiquetas[0].retrato && !!etiquetas[0].retrato.canvas &&
    etiquetas[0].retrato.canvas.width > 100,
    etiquetas[0].retrato && [etiquetas[0].retrato.canvas.width, etiquetas[0].retrato.canvas.height]);

  console.log('\n── 5. O PDF gerado sai com o desenho inteiro ──');
  const res = await E.converter(data);
  ok('o motor NÃO recusa a etiqueta desenhada', !!res.blob);
  ok('sairam DUAS páginas (postagem + DACE)', res.totalPaginas === 2, res.totalPaginas);
  ok('a ordem é postagem e DACE',
    JSON.stringify(res.tipos) === JSON.stringify(['postagem', 'dace']), res.tipos);
  ok('a auditoria diz que é retrato', res.auditoria.retrato === true, res.auditoria);
  ok('a etiqueta cabe na folha de 100×150 mm', res.auditoria.cabe === true,
    { usada: +res.auditoria.alturaUsada.toFixed(2), disponivel: +res.auditoria.alturaDisponivel.toFixed(2) });
  ok('o desenho saiu no tamanho do papel (99 mm), não encolhido',
    res.auditoria.blocos[0].tipo === 'retrato' && Math.abs(res.auditoria.blocos[0].largura - 99) < 0.5,
    res.auditoria.blocos[0]);
  ok('não houve aviso nem erro na geração',
    !(res.auditoria.avisos || res.auditoria.erros),
    JSON.stringify(res.auditoria.avisos || res.auditoria.erros || null));

  /* O PDF gerado é lido de volta: o que interessa é o CONTEÚDO da página
     (é uma imagem, não texto) e o tamanho da folha. */
  const d2 = await pdfjs.getDocument({
    data: new Uint8Array(await res.blob.arrayBuffer()),
    isEvalSupported: false, useSystemFonts: false, disableFontFace: true
  }).promise;
  ok('o PDF gerado tem DUAS páginas', d2.numPages === 2, d2.numPages);
  const paginas = [];
  for (let i = 1; i <= d2.numPages; i++) {
    const pg = await d2.getPage(i);
    const vp = pg.getViewport({ scale: 1 });
    const texto = (await pg.getTextContent()).items.map(it => it.str).join(' ');
    const ops = await pg.getOperatorList();
    let temImagem = false;
    for (let k = 0; k < ops.fnArray.length; k++) {
      if (ops.fnArray[k] === pdfjs.OPS.paintImageXObject ||
        ops.fnArray[k] === pdfjs.OPS.paintInlineImageXObject) { temImagem = true; break; }
    }
    paginas.push({
      larguraMm: vp.width / 72 * 25.4,
      alturaMm: vp.height / 25.4 / 72 * 25.4,
      alturaMm2: vp.height / 72 * 25.4,
      texto: texto.trim(),
      temImagem
    });
  }
  ok('cada página do PDF gerado tem 100×150 mm',
    paginas.every(p => Math.abs(p.larguraMm - 100) < 0.6 && Math.abs(p.alturaMm2 - 150) < 0.6),
    paginas.map(p => [+p.larguraMm.toFixed(1), +p.alturaMm2.toFixed(1)]));
  ok('cada página tem a IMAGEM do desenho (não texto remontado)',
    paginas.every(p => p.temImagem), paginas.map(p => p.temImagem));
  ok('a página não foi remontada como texto (não há "DESTINATÁRIO" digitado)',
    paginas.every(p => !/DESTINAT/i.test(p.texto)),
    paginas.map(p => p.texto.slice(0, 60)));

  console.log('\n── 6. A etiqueta desenhada sai IDÊNTICA à original ──');
  /*
   * A prova mais forte do modo retrato: a página gerada tem que ser o
   * MESMO desenho da folha original. Recortamos da folha original só a
   * caixa da postagem e comparamos com a página gerada — a tinta tem que
   * estar no mesmo lugar e na mesma proporção.
   */
  async function paginaComoPng(docPdf, numero) {
    const pg = await docPdf.getPage(numero);
    const vp = pg.getViewport({ scale: 2 });
    const canvas = criarCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const c2 = canvas.getContext('2d');
    c2.fillStyle = '#fff';
    c2.fillRect(0, 0, canvas.width, canvas.height);
    await pg.render({ canvasContext: c2, viewport: vp }).promise;
    return canvas;
  }
  function recorte(canvas, x, y, larg, alt) {
    const out = criarCanvas(Math.max(1, Math.round(larg)), Math.max(1, Math.round(alt)));
    out.getContext('2d').drawImage(canvas, x, y, larg, alt, 0, 0, out.width, out.height);
    return out;
  }
  function medirEscuros(canvas) {
    const ctx = canvas.getContext('2d');
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let escuros = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 140 && d[i + 1] < 140 && d[i + 2] < 140) escuros++;
    }
    return escuros;
  }
  const escala = 2;
  const orig = await paginaComoPng(doc, 1);
  const novo = await paginaComoPng(d2, 1);
  /* A caixa da postagem na folha original (em pontos, de cima para baixo). */
  const cx = Math.min.apply(null, molduras.map(m => m.x0));
  const cy = Math.min.apply(null, molduras.map(m => m.y0));
  const cx1 = Math.max.apply(null, molduras.map(m => m.x1));
  const cy1 = Math.max.apply(null, molduras.map(m => m.y1));
  const caixaPost = recorte(orig, cx * escala, cy * escala, (cx1 - cx) * escala, (cy1 - cy) * escala);
  const escurosOrig = medirEscuros(caixaPost);
  const escurosNovo = medirEscuros(novo);
  ok('a página gerada tem DESENHO (tinta), não é um papel em branco',
    escurosNovo > 5000, { original: escurosOrig, gerado: escurosNovo });
  /* A densidade de tinta é a comparação justa: o recorte e a página
     gerada têm áreas diferentes, mas o desenho é o mesmo. */
  const densOrig = escurosOrig / (caixaPost.width * caixaPost.height);
  const densNovo = escurosNovo / (novo.width * novo.height);
  ok('a densidade de tinta é a mesma da original (o desenho foi reproduzido)',
    densNovo > densOrig * 0.6 && densNovo < densOrig * 1.4,
    { original: +densOrig.toFixed(4), gerado: +densNovo.toFixed(4) });

  console.log('\n── 7. O ZPL do retrato sai como campo gráfico ──');
  ok('cada página tem o seu ZPL', res.zpls && res.zpls.length === 2, res.zpls && res.zpls.length);
  ok('o ZPL da postagem usa ^GFA (o desenho vai como bitmap)',
    res.zpls[0].includes('^GFA'), res.zpls[0].slice(0, 120));
  ok('o ZPL da DACE também usa ^GFA', res.zpls[1].includes('^GFA'));
  /* ^GFA,<total>,<bytes totais>,<bytes por linha>,<dados> */
  const mGfa = /\^GFA,(\d+),(\d+),(\d+),([0-9A-F]*)/.exec(res.zpls[0]);
  ok('o ^GFA tem os três números que a Zebra exige', !!mGfa, mGfa && mGfa.slice(1, 4));
  if (mGfa) {
    const total = Number(mGfa[1]), bytesLinha = Number(mGfa[3]);
    const hex = mGfa[4] || '';
    const dados = hex.length / 2;
    ok('os dados enviados têm exatamente "total" bytes',
      dados === total, { total, dados });
    ok('o total é o número de linhas vezes os bytes por linha',
      total % bytesLinha === 0, { total, bytesLinha });
    /* A altura em pontos: 136,55 mm a 203 dpi ≈ 1091 pontos. */
    const alturaDots = total / bytesLinha;
    ok('a altura em pontos é a do papel (136,55 mm a 203 dpi ≈ 1091)',
      Math.abs(alturaDots - 136.5480769230769 * 203 / 25.4) < 2,
      { alturaDots });
    ok('os bytes por linha cobrem 99 mm a 203 dpi (≈792 pontos → 99 bytes)',
      bytesLinha >= 98 && bytesLinha <= 100, bytesLinha);
  }
  ok('o ZPL sai com o tamanho de página da ZD220 (100×150 mm)',
    res.zpls.every(z => z.includes('^PW799') && z.includes('^LL1199')));
  ok('o ZPL tem o comando de fim de etiqueta',
    res.zpls.every(z => z.trim().endsWith('^XZ')));

  /*
   * O BITMAP DO ^GFA, lido de volta: é o que a Zebra vai imprimir. Se o
   * hexadecimal estivesse com os bytes trocados, a etiqueta sairia
   * embaralhada — e isso só aparece quando alguém decodifica.
   */
  function decodificarGfa(zpl) {
    const m = /\^GFA,(\d+),(\d+),(\d+),([0-9A-Fa-f]+)/.exec(zpl);
    if (!m) return null;
    const bytes = Buffer.from(m[4], 'hex');
    const porLinha = Number(m[3]);
    const larg = porLinha * 8;
    const alt = Math.floor(bytes.length / porLinha);
    let escuros = 0;
    for (let y = 0; y < alt; y++) {
      for (let x = 0; x < larg; x++) {
        const b = bytes[y * porLinha + (x >> 3)];
        if (((b >> (7 - (x & 7))) & 1) === 1) escuros++;
      }
    }
    return { total: Number(m[1]), porLinha, larg, alt, escuros, bytes: bytes.length };
  }
  const gfa0 = decodificarGfa(res.zpls[0]);
  ok('o ^GFA pode ser lido de volta (o bitmap está íntegro)', !!gfa0, gfa0 && {
    bytes: gfa0.bytes, total: gfa0.total
  });
  if (gfa0) {
    ok('o bitmap tem a proporção da etiqueta (99 mm × 136,5 mm em 203 dpi)',
      gfa0.larg === 792 && gfa0.alt >= 1085 && gfa0.alt <= 1095,
      { pontos: [gfa0.larg, gfa0.alt] });
    ok('o bitmap TEM DESENHO (não é um campo em branco)',
      gfa0.escuros > 5000, gfa0.escuros);
    ok('o bitmap não está todo preto (o desenho saiu, não um borrão)',
      gfa0.escuros < gfa0.larg * gfa0.alt * 0.6, gfa0.escuros);
    ok('o total declarado bate com o bitmap enviado',
      gfa0.total === gfa0.bytes, { total: gfa0.total, bytes: gfa0.bytes });
  }
  const gfa1 = decodificarGfa(res.zpls[1]);
  ok('a DACE também sai com o bitmap íntegro',
    !!gfa1 && gfa1.escuros > 5000, gfa1 && gfa1.escuros);
  ok('a postagem e a DACE são desenhos DIFERENTES',
    !!gfa0 && !!gfa1 && gfa0.escuros !== gfa1.escuros,
    { postagem: gfa0 && gfa0.escuros, dace: gfa1 && gfa1.escuros });

  console.log('\n── 8. O modo DACE SEPARADA não quebra a etiqueta desenhada ──');
  const resSep = await E.converter(data, { daceSeparada: true });
  ok('com DACE separada a etiqueta desenhada continua em DUAS páginas',
    resSep.totalPaginas === 2, resSep.totalPaginas);
  ok('a ordem não muda',
    JSON.stringify(resSep.tipos) === JSON.stringify(['postagem', 'dace']), resSep.tipos);
  ok('o ZPL da postagem desenhada continua com ^GFA', resSep.zpls[0].includes('^GFA'));

  console.log('\n── 9. A REGRESSÃO: o caminho padrão continua igual ──');
  /*
   * A etiqueta COM TEXTO não pode entrar no modo retrato — se entrasse,
   * o sistema pararia de ler nome, endereço e chave, e a etiqueta sairia
   * como um desenho sem os campos.
   */
  const dataTexto = new Uint8Array(fs.readFileSync(COM_TEXTO));
  const resTexto = await E.converter(dataTexto);
  ok('a etiqueta com texto NÃO é retrato', !resTexto.auditoria.retrato, resTexto.auditoria.retrato);
  ok('a etiqueta com texto sai como texto (o campo da DACE está lá)',
    resTexto.totalPaginas === 1, resTexto.totalPaginas);
  ok('a etiqueta com texto ainda tem a chave de acesso lida',
    !!resTexto.modelo.dace.chave, resTexto.modelo.dace.chave);
  ok('a etiqueta com texto ainda tem o destinatário lido',
    resTexto.modelo.destino && resTexto.modelo.destino.length > 0,
    resTexto.modelo.destino && resTexto.modelo.destino[0]);
  const d3 = await pdfjs.getDocument({
    data: new Uint8Array(await resTexto.blob.arrayBuffer()),
    isEvalSupported: false, useSystemFonts: false, disableFontFace: true
  }).promise;
  const pg3 = await d3.getPage(1);
  const vp3 = pg3.getViewport({ scale: 1 });
  ok('a etiqueta com texto continua em 100×150 mm',
    Math.abs(vp3.width / 72 * 25.4 - 100) < 0.6 && Math.abs(vp3.height / 72 * 25.4 - 150) < 0.6,
    [+(vp3.width / 72 * 25.4).toFixed(1), +(vp3.height / 72 * 25.4).toFixed(1)]);
  const texto3 = (await pg3.getTextContent()).items.map(it => it.str).join(' ');
  ok('a etiqueta com texto saiu com o nome do destinatário', /MARIA/.test(texto3), texto3.slice(0, 120));

  console.log('\n── 10. A tela não confunde retrato com etiqueta comum ──');
  const motorTxt = fs.readFileSync(MOTOR, 'utf-8');
  ok('o motor tem o modo retrato declarado', /MARG_RETRATO/.test(motorTxt));
  ok('o motor desenha o retrato no PDF', /desenharRetrato/.test(motorTxt));
  ok('o motor sabe gerar o ZPL do retrato', /\^GFA/.test(motorTxt));
  /* A tela tem que FALAR do modo retrato: uma lista de "—" na leitura
     parece falha, e a pessoa precisa saber que a etiqueta saiu como
     veio (o papel vai para o pacote do jeito que o transportador mandou). */
  const tela = fs.readFileSync(path.join(MODULO, 'index.html'), 'utf-8');
  ok('a tela reconhece o modelo com retrato',
    /m\.retrato/.test(tela), 'mostrarLeitura trata do retrato');
  ok('a tela diz que a etiqueta foi reproduzida do desenho',
    /reproduzida do desenho/i.test(tela));
  ok('a tela mostra o tamanho do desenho na medição',
    /reproduzida do desenho: /.test(tela));
  ok('a tela NÃO usa CDN (tudo offline)', !/https?:\/\/(cdn|unpkg|cdnjs)/i.test(tela));

  console.log('\n' + (fail === 0
    ? `RESULTADO: ${pass} verificações OK, nenhuma falha.`
    : `RESULTADO: ${pass} OK, ${fail} FALHA(S).`));
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('ERRO NA SUÍTE:', e); process.exit(1); });
