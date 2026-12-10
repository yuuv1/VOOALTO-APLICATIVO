'use strict';
/*
 * ══ Conferir o ZPL do modo retrato ══
 *
 * O ZPL do retrato carrega o desenho da etiqueta num campo gráfico ^GFA
 * (o bitmap em hexadecimal). Este script pega esse bitmap de volta e
 * escreve um PNG — é a prova de que o que vai sair na ZD220 é o desenho
 * que estava no papel (e não um papel em branco, nem um borrão).
 *
 * Uso:  node tools/_verificar_zpl_gfa.js <zpl.txt> [saida.png]
 */
const fs = require('fs');
const path = require('path');
const NP = require('@napi-rs/canvas');

function extrairGfa(zpl) {
  const m = /\^GFA,(\d+),(\d+),(\d+),([0-9A-Fa-f]+)/.exec(zpl);
  if (!m) return null;
  return {
    total: Number(m[1]),
    bytesTotais: Number(m[2]),
    porLinha: Number(m[3]),
    hex: m[4]
  };
}

function pngDoGfa(gfa, arquivo) {
  const bytes = Buffer.from(gfa.hex, 'hex');
  const larg = gfa.porLinha * 8;
  const alt = Math.floor(bytes.length / gfa.porLinha);
  const canvas = NP.createCanvas(larg, alt);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(larg, alt);
  for (let y = 0; y < alt; y++) {
    for (let x = 0; x < larg; x++) {
      const b = bytes[y * gfa.porLinha + (x >> 3)];
      const bit = (b >> (7 - (x & 7))) & 1;      /* 1 = preto */
      const i = (y * larg + x) * 4;
      const v = bit ? 0 : 255;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  fs.writeFileSync(arquivo, canvas.toBuffer('image/png'));
  return { larg, alt, bytes: bytes.length };
}

(async () => {
  const entrada = process.argv[2];
  if (!entrada) { console.log('Uso: node tools/_verificar_zpl_gfa.js <zpl.txt> [saida.png]'); process.exit(1); }
  const zpl = fs.readFileSync(entrada, 'utf8');
  const gfa = extrairGfa(zpl);
  if (!gfa) { console.log('❌ o ZPL não tem ^GFA'); process.exit(1); }
  const saida = process.argv[3] || (entrada.replace(/\.txt$/, '') + '_gfa.png');
  const r = pngDoGfa(gfa, saida);
  console.log('^GFA: ' + gfa.total + ' bytes, ' + gfa.porLinha + ' bytes/linha');
  console.log('dados: ' + r.bytes + ' bytes  →  ' + r.larg + '×' + r.alt + ' pontos');
  console.log('PNG: ' + saida);
})();
