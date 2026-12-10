'use strict';
/* Depuração: mostra os operadores da página e a matriz em cada imagem. */
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { ReadableStream, WritableStream, TransformStream } = require('stream/web');
const { Blob } = require('buffer');

const BASE = path.join(__dirname, '..');
const PDFJS = path.join(BASE, 'ATUALIZACAO_V10', 'assets', 'pdf', 'pdf.min.js');

const NP = require('@napi-rs/canvas');
const SHIM_CANVAS = require(path.join(__dirname, '_canvas_jsdom'));
const carregarOriginal = Module._load;
Module._load = function (request) {
  if (request === 'canvas') return SHIM_CANVAS;
  return carregarOriginal.apply(this, arguments);
};

const pdfjs = require(PDFJS);
pdfjs.GlobalWorkerOptions.workerSrc = path.join(BASE, 'ATUALIZACAO_V10', 'assets', 'pdf', 'pdf.worker.min.js');

(async () => {
  const arquivo = process.argv[2];
  const dados = new Uint8Array(fs.readFileSync(arquivo));
  const pdf = await pdfjs.getDocument({ data: dados, isEvalSupported: false, useSystemFonts: false, disableFontFace: true }).promise;
  const page = await pdf.getPage(1);
  const ol = await page.getOperatorList();
  const OPS = pdfjs.OPS;
  const nomes = {};
  for (const k in OPS) nomes[OPS[k]] = k;
  let m = [1, 0, 0, 1, 0, 0];
  const pilha = [];
  function mult(a, b) {
    return [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3],
            a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
  }
  let contaImagem = 0;
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i], args = ol.argsArray[i] || [];
    if (fn === OPS.save) { pilha.push(m.slice()); continue; }
    if (fn === OPS.restore) { m = pilha.pop() || [1,0,0,1,0,0]; continue; }
    if (fn === OPS.transform) { m = mult(args, m); continue; }
    if (fn === OPS.paintImageXObject || fn === OPS.paintImageMaskXObject) {
      contaImagem++;
      console.log('IMAGEM #' + contaImagem + ' ' + nomes[fn] +
        ' args=' + JSON.stringify(args) + '\n   matriz=' + m.map(v => +v.toFixed(2)).join(','));
      continue;
    }
    if (fn === OPS.constructPath) {
      const codigos = args[0] || [];
      let nRect = codigos.filter(c => c === OPS.rectangle).length;
      let nPt = codigos.filter(c => c === OPS.moveTo || c === OPS.lineTo || c === OPS.curveTo || c === 15 || c === 16).length;
      if (nPt > 0 && nRect === 0 && i < 400) {
        console.log('  caminho com ' + nPt + ' pontos (sem re) na op ' + i + '  matriz=' + m.map(v => +v.toFixed(2)).join(','));
      }
    }
  }
})();
