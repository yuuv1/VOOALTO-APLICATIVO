'use strict';
/*
 * ══ PROVA DE NÃO-REGRESSÃO: o modo padrão não pode ter mudado ══
 *
 * A etiqueta de postagem ganhou uma opção nova (a DACE em etiqueta
 * separada). Essa opção NÃO pode mexer no formato que já estava
 * aprovado: no modo padrão (uma etiqueta só) o PDF tem que sair
 * byte a byte igual ao de antes.
 *
 * A prova compara o PDF gerado pela versão ATUAL do motor com o da
 * versão que estava no commit anterior (git show HEAD:...).
 *
 * Uso:  node tools/conferir_regressao_dace.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const Module = require('module');

const BASE = path.join(__dirname, '..');
const MODULO = path.join(BASE, 'ATUALIZACAO_V10', 'criador_etiqueta_postagem');
const MOTOR = path.join(MODULO, 'etiqueta_engine.js');
const MULTI = path.join(MODULO, 'samples', 'exemplo_multi_postagem.pdf');
const PDFJS = path.join(BASE, 'ATUALIZACAO_V10', 'assets', 'pdf', 'pdf.min.js');
const WORKER = path.join(BASE, 'ATUALIZACAO_V10', 'assets', 'pdf', 'pdf.worker.min.js');

let pass = 0, fail = 0;
function ok(nome, cond, detalhe) {
  if (cond) { pass++; console.log('  [OK] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 200) : '')); }
  else { fail++; console.log('  [FAIL] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 260) : '')); }
}

/* O canvas de verdade (o motor precisa decodificar os códigos). */
const NP = require('@napi-rs/canvas');
const SHIM_CANVAS = require(path.join(__dirname, '_canvas_jsdom'));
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
        Object.defineProperty(ctx, 'canvas', { value: canvas, configurable: true });
      } catch (e) { }
    }
    return contextos[tipo];
  };
  return canvas;
}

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

function carregarMotor(caminho) {
  const pdfjs = require(PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
  const jsPDF = require(path.join(BASE, 'ATUALIZACAO_V10', 'assets', 'dace', 'jspdf.umd.min.js')).jsPDF;
  const ctx = {
    console, pdfjsLib: pdfjs, ZXing: require(path.join(BASE, 'ATUALIZACAO_V10', 'assets', 'dace', 'zxing.min.js')),
    jspdf: { jsPDF },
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
  vm.runInContext(fs.readFileSync(caminho, 'utf8'), ctx);
  return ctx.EtiquetaEngine;
}

function sha(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

(async () => {
  console.log('\n── O modo padrão (uma etiqueta) NÃO pode ter mudado ──');

  /*
   * A versão ANTERIOR do motor: o commit de antes da Zebra (V10.24.0),
   * que é a versão aprovada do modo padrão. O comparativo é fixado
   * nesse commit de propósito: se ficasse no "HEAD", a prova perderia
   * o sentido assim que a mudança da Zebra fosse publicada (o HEAD
   * passaria a ser o novo, e "antes" = "depois").
   */
  const BASELINE = 'b176315';
  let anterior = null;
  let baselineAusente = false;
  for (const ref of [BASELINE, 'HEAD']) {
    try {
      const codigo = execFileSync('git', ['show', ref + ':VERSAO_10_0/ATUALIZACAO_V10/criador_etiqueta_postagem/etiqueta_engine.js'],
        { cwd: path.dirname(BASE), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
      /* Se o baseline fixado não existe no clone (checkout raso, por exemplo)
         a prova cai para o HEAD — que é o MESMO motor atual, e as diferenças
         esperadas viram trivialidades falsas. Nesse caso a prova é pulada
         com aviso, para não viciar a suíte. */
      if (ref === 'HEAD' && codigo === fs.readFileSync(MOTOR, 'utf8')) {
        baselineAusente = true;
        console.log('  (baseline ' + BASELINE + ' não está neste clone e o HEAD é o motor atual: prova de diferença pulada)');
        break;
      }
      const tmp = path.join('/tmp', 'engine_anterior_etiqueta.js');
      fs.writeFileSync(tmp, codigo);
      anterior = carregarMotor(tmp);
      console.log('  (comparando com o motor de ' + ref + ')');
      break;
    } catch (e) { }
  }
  if (!anterior && !baselineAusente) console.log('  (sem a versão anterior no git: a prova é pulada)');
  if (!anterior) baselineAusente = true;

  const atual = carregarMotor(MOTOR);
  const dados = new Uint8Array(fs.readFileSync(MULTI));

  const resAtual = await atual.converter(dados);
  const bufAtual = Buffer.from(await resAtual.blob.arrayBuffer());

  /*
   * O PDF tem data de criação dentro: dois geramentos seguidos não são
   * byte a byte iguais. A prova compara o CONTEÚDO — o texto de cada
   * página, na posição em que ele está, e as imagens desenhadas.
   */
  async function conteudo(buf) {
    const pdfjs = require(PDFJS);
    pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: false, disableFontFace: true
    }).promise;
    const paginas = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pagina = await doc.getPage(i);
      const vp = pagina.getViewport({ scale: 1 });
      const conteudoTexto = await pagina.getTextContent();
      const itens = conteudoTexto.items.map(it => ({
        s: it.str,
        x: Math.round(it.transform[4] * 100) / 100,
        y: Math.round(it.transform[5] * 100) / 100,
        w: Math.round(it.width * 100) / 100
      }));
      const ops = await pagina.getOperatorList();
      const imagens = ops.fnArray.filter(f => f === pdfjs.OPS.paintImageXObject ||
        f === pdfjs.OPS.paintInlineImageXObject).length;
      paginas.push({
        largura: Math.round(vp.width * 100) / 100,
        altura: Math.round(vp.height * 100) / 100,
        itens, imagens,
        /* As FAIXAS pretas e as barras saem como desenhos: o número de
           operações de path diz se o desenho é o mesmo. */
        paths: ops.fnArray.filter(f => f === pdfjs.OPS.constructPath).length
      });
    }
    return paginas;
  }

  if (anterior) {
    const resAnt = await anterior.converter(dados);
    const bufAnt = Buffer.from(await resAnt.blob.arrayBuffer());
    const contAnt = await conteudo(bufAnt);
    const contAtual = await conteudo(bufAtual);
    ok('o modo padrão tem as MESMAS páginas (mesmo tamanho)',
      JSON.stringify(contAnt.map(p => [p.largura, p.altura])) ===
      JSON.stringify(contAtual.map(p => [p.largura, p.altura])),
      { antes: contAnt.map(p => [p.largura, p.altura]), agora: contAtual.map(p => [p.largura, p.altura]) });
    ok('o texto do modo padrão está nas MESMAS posições',
      JSON.stringify(contAnt.map(p => p.itens)) === JSON.stringify(contAtual.map(p => p.itens)),
      { antes: contAnt[0] && contAnt[0].itens.length, agora: contAtual[0] && contAtual[0].itens.length });
    ok('o desenho do modo padrão é o mesmo (mesmas imagens e mesmos traços)',
      JSON.stringify(contAnt.map(p => [p.imagens, p.paths])) ===
      JSON.stringify(contAtual.map(p => [p.imagens, p.paths])),
      { antes: contAnt.map(p => [p.imagens, p.paths]), agora: contAtual.map(p => [p.imagens, p.paths]) });
    /* O ZPL mudou DE PROPÓSITO: o cabeçalho agora fixa a largura, o
       comprimento, a origem e a orientação (é o que conserta a etiqueta
       pequena e deitada na Zebra), e o conteúdo passa a ocupar a folha
       como o PDF. O que não pode mudar é o PDF. */
    if (baselineAusente) {
      console.log('  [SKIP] o ZPL mudou (cabeçalho novo, com a orientação explícita) — sem baseline no clone');
    } else {
      ok('o ZPL mudou (cabeçalho novo, com a orientação explícita)',
        resAtual.zpl !== resAnt.zpl &&
        resAtual.zpl.includes('^PON') && resAnt.zpl.includes('^M N'),
        { antes: resAnt.zpl.length, agora: resAtual.zpl.length });
    }
    ok('a quantidade de páginas é a mesma',
      resAtual.totalPaginas === resAnt.modelos.length,
      { antes: resAnt.modelos.length, agora: resAtual.totalPaginas });
    ok('a altura usada na etiqueta é a mesma',
      Math.abs(resAtual.auditoria.alturaUsada - resAnt.auditoria.alturaUsada) < 0.01,
      { antes: +resAnt.auditoria.alturaUsada.toFixed(2), agora: +resAtual.auditoria.alturaUsada.toFixed(2) });
  }

  /* O ZPL ocupa a folha como o PDF (a etiqueta não pode sair pequena). */
  function medirZpl(zpl, dpi) {
    dpi = dpi || 203;
    let x = 0, y = 0, maxX = 0, maxY = 0;
    const re = /\^FO(\d+),(\d+)|\^GB(\d+),(\d+)/g;
    let m;
    while ((m = re.exec(zpl)) !== null) {
      if (m[1] !== undefined) {
        x = +m[1]; y = +m[2];
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      } else {
        if (x + (+m[3]) > maxX) maxX = x + (+m[3]);
        if (y + (+m[4]) > maxY) maxY = y + (+m[4]);
      }
    }
    return { larguraMm: maxX * 25.4 / dpi, alturaMm: maxY * 25.4 / dpi };
  }
  const medZpl = medirZpl(resAtual.zpls[0]);
  ok('o ZPL ocupa a folha como o PDF (mesma altura, até 2 mm)',
    Math.abs(medZpl.alturaMm - resAtual.auditoria.alturaUsada) <= 2,
    { zpl: +medZpl.alturaMm.toFixed(1), pdf: +resAtual.auditoria.alturaUsada.toFixed(1) });
  ok('o ZPL cabe na folha de 100×150 mm',
    medZpl.larguraMm <= 100 && medZpl.alturaMm <= 150,
    { largura: +medZpl.larguraMm.toFixed(1), altura: +medZpl.alturaMm.toFixed(1) });

  /* E o modo separado tem que ser o ÚNICO que muda de forma. */
  const resSep = await atual.converter(dados, { daceSeparada: true });
  const bufSep = Buffer.from(await resSep.blob.arrayBuffer());
  ok('o modo separado gera um PDF diferente do padrão',
    sha(bufSep) !== sha(bufAtual));
  ok('o modo separado dobra as páginas',
    resSep.totalPaginas === resAtual.totalPaginas * 2,
    { padrao: resAtual.totalPaginas, separado: resSep.totalPaginas });

  console.log('\n' + (fail === 0
    ? `RESULTADO: ${pass} verificações OK, nenhuma falha.`
    : `RESULTADO: ${pass} OK, ${fail} FALHA(S).`));
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('ERRO NA PROVA:', e); process.exit(1); });
