/* Ferramenta de inspeção: mostra o que o motor ENXERGA numa folha.
 *
 * Carrega a TELA REAL do módulo (jsdom) para usar o mesmo pdf.js do app.
 * É o jeito de conferir, quando um arquivo do Correios vem com um lay-out
 * diferente do esperado, onde estão as molduras, os painéis DACE, as barras
 * e as faixas — sem precisar abrir o navegador.
 *
 * Uso:  node tools/_dump_mapa.js <arquivo.pdf>
 */
'use strict';
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { ReadableStream, WritableStream, TransformStream } = require('stream/web');
const { Blob } = require('buffer');

const RAIZ = path.join(__dirname, '..');
const NPM = path.join(RAIZ, 'node_modules');
const BASE = path.join(RAIZ, 'ATUALIZACAO_V10');
const NP = require(path.join(NPM, '@napi-rs/canvas'));
const SHIM_CANVAS = require('./_canvas_jsdom');
const carregarOriginal = Module._load;
Module._load = function (request) {
  if (request === 'canvas') return SHIM_CANVAS;
  return carregarOriginal.apply(this, arguments);
};
const { JSDOM, ResourceLoader } = require(path.join(NPM, 'jsdom'));

class Local extends ResourceLoader {
  fetch(url) {
    try {
      const u = new URL(url);
      if (u.hostname === 'localhost' || u.hostname === '' || u.hostname === '127.0.0.1') {
        const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
        const p = path.resolve(BASE, rel);
        if (p.startsWith(BASE) && fs.existsSync(p) && fs.statSync(p).isFile()) {
          return Promise.resolve(fs.readFileSync(p));
        }
      }
    } catch (e) { }
    return null;
  }
}

const html = fs.readFileSync(path.join(BASE, 'criador_etiqueta_postagem/index.html'), 'utf-8');
const dom = new JSDOM(html, {
  url: 'http://localhost:4800/criador_etiqueta_postagem/index.html',
  runScripts: 'dangerously', pretendToBeVisual: true, resources: new Local(),
  beforeParse(w) {
    w.matchMedia = q => ({ matches: false, media: q, addListener() { }, removeListener() { }, addEventListener() { }, removeEventListener() { } });
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    w.ReadableStream = ReadableStream; w.WritableStream = WritableStream; w.TransformStream = TransformStream;
    w.Blob = Blob; w.structuredClone = structuredClone; w.Image = NP.Image;
    w.URL.createObjectURL = () => 'blob:mock'; w.URL.revokeObjectURL = () => { };
    w.fetch = async () => ({ ok: false, status: 404, text: async () => '' });
  }
});
const w = dom.window;
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await wait(2500);
  const engine = w.EtiquetaEngine;
  const pdfjs = w.pdfjsLib;
  const arq = process.argv[2];
  const data = new Uint8Array(fs.readFileSync(arq));
  const pdf = await pdfjs.getDocument({
    data, isEvalSupported: false, useSystemFonts: false, disableFontFace: true
  }).promise;
  console.log('páginas:', pdf.numPages);
  const page = await pdf.getPage(1);
  const mapa = await engine._interno.analisarPagina(page, pdfjs);
  const fmt = r => `x ${(r.x0||0).toFixed(1)}..${(r.x1||0).toFixed(1)}  y ${(r.y0||0).toFixed(1)}..${(r.y1||0).toFixed(1)}`;
  console.log('altura da página:', mapa.altura.toFixed(1));
  console.log('CONTORNOS:', mapa.contornos.length);
  mapa.contornos.forEach(c => console.log('  ', fmt(c), 'w', c.largura.toFixed(1), 'h', c.altura.toFixed(1)));
  console.log('BARRAS:', mapa.barras.length);
  mapa.barras.slice(0, 10).forEach(b => console.log('  ', fmt(b)));
  console.log('IMAGENS:', mapa.imagens.length);
  mapa.imagens.forEach(i => console.log('  ', fmt(i)));
  console.log('PREENCHIDOS:', mapa.preenchidos.length);
  mapa.preenchidos.slice(0, 14).forEach(p => console.log('  ', fmt(p), 'w', p.largura.toFixed(1), 'h', p.altura.toFixed(1)));
  console.log('SEGMENTOS:', mapa.segmentos.length);
  mapa.segmentos.slice(0, 70).forEach(s => console.log('  ', fmt(s), JSON.stringify(s.texto).slice(0, 70)));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
