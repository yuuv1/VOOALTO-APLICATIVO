'use strict';
/*
 * ══ Conferir um PDF REAL (do Correios) pelo motor ══
 *
 * Roda o arquivo pelo mesmo motor da tela e mostra o que ele enxergou:
 * as leituras, as páginas, a auditoria e a medição do ZPL.
 *
 * Uso:  node tools/_conferir_arquivo_real.js <arquivo.pdf> [mais.pdf ...]
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');

const BASE = path.join(__dirname, '..');
const MODULO = path.join(BASE, 'ATUALIZACAO_V10', 'criador_etiqueta_postagem');
const MOTOR = path.join(MODULO, 'etiqueta_engine.js');
const PDFJS = path.join(BASE, 'ATUALIZACAO_V10', 'assets', 'pdf', 'pdf.min.js');
const WORKER = path.join(BASE, 'ATUALIZACAO_V10', 'assets', 'pdf', 'pdf.worker.min.js');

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
      try { Object.defineProperty(ctx, 'canvas', { value: canvas, configurable: true }); } catch (e) { }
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

function carregarMotor() {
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
  vm.runInContext(fs.readFileSync(MOTOR, 'utf8'), ctx);
  return ctx.EtiquetaEngine;
}

/* A medição do ZPL: a largura e a altura ocupadas, em mm. */
function medirZpl(zpl, dpi) {
  dpi = dpi || 203;
  let x = 0, y = 0, maxX = 0, maxY = 0;
  const re = /\^FO(\d+),(\d+)|\^GB(\d+),(\d+)/g;
  let m;
  while ((m = re.exec(zpl)) !== null) {
    if (m[1] !== undefined) { x = +m[1]; y = +m[2]; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }
    else {
      if (x + (+m[3]) > maxX) maxX = x + (+m[3]);
      if (y + (+m[4]) > maxY) maxY = y + (+m[4]);
    }
  }
  return { larguraMm: +(maxX * 25.4 / dpi).toFixed(1), alturaMm: +(maxY * 25.4 / dpi).toFixed(1) };
}

(async () => {
  const arquivos = process.argv.slice(2);
  if (!arquivos.length) { console.log('Falta o PDF.'); process.exit(1); }
  const motor = carregarMotor();
  for (const arquivo of arquivos) {
    console.log('\n══════════════════════════════════════════════════════');
    console.log('📄 ' + arquivo);
    console.log('══════════════════════════════════════════════════════');
    const dados = new Uint8Array(fs.readFileSync(arquivo));
    for (const modo of [false, true]) {
      console.log('\n── ' + (modo ? 'DACE SEPARADA' : 'MODO PADRÃO') + ' ──');
      let res;
      try {
        res = await motor.converter(dados, { daceSeparada: modo });
      } catch (e) {
        console.log('  ❌ ERRO: ' + (e && e.message ? e.message : String(e)));
        continue;
      }
      console.log('  páginas: ' + res.totalPaginas + '   tipos: ' + JSON.stringify(res.tipos || []));
      console.log('  auditoria: ' + JSON.stringify(res.auditoria));
      const m = res.modelo || {};
      for (const chave of Object.keys(m)) {
        const v = m[chave];
        if (v && (v.valor || v.texto)) {
          console.log('  leitura ' + (chave === 'chaveAcesso' ? 'chaveAcesso ' : chave).padEnd(18) +
            ': ' + String(v.valor || v.texto).slice(0, 70).replace(/\n/g, ' | '));
        }
      }
      console.log('  avisos/erros: ' + JSON.stringify((res.auditoria && (res.auditoria.avisos || res.auditoria.erros)) || null));
      /* Salva o PDF gerado, para conferência visual. */
      if (process.env.SALVAR) {
        const nome = (process.env.SALVAR + '_' + require('path').basename(arquivo, '.pdf') +
          (modo ? '_dace' : '') + '.pdf').replace(/[^A-Za-z0-9_.-]/g, '_');
        fs.writeFileSync(nome, Buffer.from(res.bytes));
        console.log('  salvo: ' + nome);
      }
      const zpls = res.zpls || (res.zpl ? [res.zpl] : []);
      zpls.forEach((z, i) => {
        const med = medirZpl(z);
        console.log('  ZPL ' + (i + 1) + ': ' + z.length + ' bytes   mede ' + med.larguraMm + '×' + med.alturaMm + ' mm' +
          '   cabe na folha: ' + (med.larguraMm <= 100.5 && med.alturaMm <= 150.5 ? 'SIM' : 'NÃO'));
        const cabecalho = z.split('\n').slice(0, 14).join(' | ');
        console.log('    cabeçalho: ' + cabecalho.slice(0, 200));
      });
    }
  }
})();
