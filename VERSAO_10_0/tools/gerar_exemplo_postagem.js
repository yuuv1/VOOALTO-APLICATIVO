/* gerar_exemplo_postagem.js — dá ao gerador do PDF de exemplo os dados que
 * só o Node sabe fazer: a matriz do QR-CODE e as barras do Code 128.
 *
 * Uso:  node tools/gerar_exemplo_postagem.js > /tmp/arte_exemplo.json
 *
 * As bibliotecas vêm do package.json do projeto (jsbarcode e qrcode), então
 * o resultado é o mesmo em qualquer máquina. O PDF gerado já está no
 * repositório — este script só é preciso se o exemplo for refeito.
 */
'use strict';
const QRCode = require('qrcode');
const { JSDOM } = require('jsdom');

/* O JsBarcode desenha no DOM: o jsdom dá a casa (createElementNS etc.). */
const dom = new JSDOM('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
global.document = dom.window.document;
global.window = dom.window;
const JsBarcode = require('jsbarcode');

/* ── Code 128 como lista de barras ───────────────────────────────────────── */
function barrasCode128(valor) {
  const svg = dom.window.document.querySelector('svg');
  JsBarcode(svg, valor, {
    format: 'CODE128', width: 2, height: 70, margin: 0, displayValue: false
  });
  const todos = [...svg.querySelectorAll('rect')]
    .map(r => ({
      x: parseFloat(r.getAttribute('x')),
      y: parseFloat(r.getAttribute('y')),
      w: parseFloat(r.getAttribute('width')),
      h: parseFloat(r.getAttribute('height'))
    }))
    .filter(r => r.w > 0 && r.h > 0);
  /* O renderizador SVG do JsBarcode desenha também o fundo (o retângulo que
     cobre tudo). Ele não é uma barra e precisa sair. */
  const maxW = Math.max(...todos.map(r => r.x + r.w));
  const maxH = Math.max(...todos.map(r => r.y + r.h));
  return todos
    .filter(r => !(r.x === 0 && r.y === 0 && r.w === maxW && r.h === maxH))
    .sort((a, b) => a.x - b.x);
}

/* ── matriz do QR ────────────────────────────────────────────────────────── */
function matrizQr(texto) {
  const q = QRCode.create(texto, { errorCorrectionLevel: 'M' });
  const n = q.modules.size;
  const m = [];
  for (let r = 0; r < n; r++) {
    const linha = [];
    for (let c = 0; c < n; c++) linha.push(q.modules.data[r * n + c] ? 1 : 0);
    m.push(linha);
  }
  return m;
}

const CHAVE = '52261234028316000103990010882990371408540454';
const QR = 'https://www.fazenda.pr.gov.br/dce/qrcode?chDCe=' + CHAVE + '&tpAmb=1';

/* A segunda etiqueta (folha com DUAS etiquetas) tem códigos próprios — é
   isso que prova que o sistema separa as duas e não repete a primeira. */
const CHAVE2 = '52261234028316000103990010882990381408540455';
const QR2 = 'https://www.fazenda.pr.gov.br/dce/qrcode?chDCe=' + CHAVE2 + '&tpAmb=1';

process.stdout.write(JSON.stringify({
  qr: { matriz: matrizQr(QR), texto: QR },
  qr2: { matriz: matrizQr(QR2), texto: QR2 },
  barras: {
    rastreio: barrasCode128('AP123456789BR'),
    cep: barrasCode128('30000000')
  },
  barras2: {
    rastreio: barrasCode128('AP987654321BR'),
    cep: barrasCode128('40000000')
  },
  chave: CHAVE,
  chave2: CHAVE2
}));
