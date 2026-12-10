'use strict';
/* ══ V10 — ETIQUETA DE POSTAGEM: A ZEBRA ═══════════════════════════════
 *
 * A etiqueta da Zebra é o ponto mais sensível do sistema: o defeito
 * relatado foi "imprime, mas sai pequeno e no ângulo errado".
 *
 * A causa: o PDF aberto no Zebra Designer é REDESENHADO por ele (escala
 * e ângulo viram adivinhação). O ZPL não: é a linguagem nativa da
 * impressora, e cada comando diz exatamente onde cada coisa é
 * desenhada, em PONTOS.
 *
 * Aqui ficam as provas:
 *
 *  1. O ZPL ocupa a MESMA altura que o PDF (a etiqueta não pode ser
 *     "pequena" no ZPL e cheia no PDF);
 *  2. Todo ZPL começa com o cabeçalho que fixa largura, comprimento,
 *     origem e ORIENTAÇÃO;
 *  3. A resolução (dpi) e a inversão (180°) são respeitadas;
 *  4. A etiqueta da DACE sai do mesmo tamanho no ZPL e no PDF;
 *  5. A tela tem o painel da Zebra com os botões e as opções;
 *  6. O módulo da Zebra monta uma etiqueta de teste válida e manda o
 *     ZPL pela porta USB ou serial (com as peças falsificadas).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');
const { BASE } = require('./_base');

const PDFJS = path.join(BASE, 'assets', 'pdf', 'pdf.min.js');
const WORKER = path.join(BASE, 'assets', 'pdf', 'pdf.worker.min.js');
const MODULO = path.join(BASE, 'criador_etiqueta_postagem');
const MULTI = path.join(MODULO, 'samples', 'exemplo_multi_postagem.pdf');
const MOTOR = path.join(MODULO, 'etiqueta_engine.js');
const ZEBRA = path.join(MODULO, 'zebra.js');
const TELA = path.join(MODULO, 'index.html');

let pass = 0, fail = 0;
function ok(nome, cond, detalhe) {
  if (cond) { pass++; console.log('  [OK] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 200) : '')); }
  else { fail++; console.log('  [FAIL] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 260) : '')); }
}

/* O canvas de verdade (o motor precisa decodificar os códigos). */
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

/* ── o ZPL medido: a altura que o conteúdo ocupa na folha ── */
function medirZpl(zpl, dpi) {
  dpi = dpi || 203;
  /* Os campos andam na ordem: ^FO diz ONDE, ^GB diz o TAMANHO (largura e
     altura). Então o ^GB é contado a partir da posição do ^FO anterior. */
  let x = 0, y = 0, maxX = 0, maxY = 0, achou = false;
  const re = /\^FO(\d+),(\d+)|\^GB(\d+),(\d+)/g;
  let m;
  while ((m = re.exec(zpl)) !== null) {
    if (m[1] !== undefined) {
      x = +m[1]; y = +m[2];
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      achou = true;
    } else {
      const larg = +m[3], alt = +m[4];
      if (x + larg > maxX) maxX = x + larg;
      if (y + alt > maxY) maxY = y + alt;
    }
  }
  if (!achou) return { larguraMm: 0, alturaMm: 0 };
  return {
    larguraMm: maxX * 25.4 / dpi,
    alturaMm: maxY * 25.4 / dpi
  };
}

(async () => {
  console.log('\n── 1. O módulo da Zebra existe e carrega ──');
  ok('o módulo da Zebra está no repositório', fs.existsSync(ZEBRA), ZEBRA);
  const tela = fs.readFileSync(TELA, 'utf-8');
  ok('a tela carrega o módulo da Zebra', tela.includes('zebra.js'));

  console.log('\n── 2. O motor carrega ──');
  const pdfjs = require(PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
  const ctx = {
    console, pdfjsLib: pdfjs, ZXing: require(path.join(BASE, 'assets', 'dace', 'zxing.min.js')),
    jspdf: { jsPDF: require(path.join(BASE, 'assets', 'dace', 'jspdf.umd.min.js')).jsPDF },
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

  console.log('\n── 3. O ZPL tem o cabeçalho que fixa o tamanho e o ângulo ──');
  const data = new Uint8Array(fs.readFileSync(MULTI));
  const res = await E.converter(data);
  const zpl = res.zpls[0];
  ok('o ZPL abre com ^XA e fecha com ^XZ', zpl.startsWith('^XA') && zpl.trim().endsWith('^XZ'));
  ok('a largura de impressão é 100 mm em 203 dpi (799 pontos)',
    zpl.includes('^PW799'), (zpl.match(/\^PW\d+/) || [])[0]);
  ok('o comprimento da etiqueta é 150 mm em 203 dpi (1199 pontos)',
    zpl.includes('^LL1199'), (zpl.match(/\^LL\d+/) || [])[0]);
  ok('a origem é o canto superior esquerdo (^LH0,0)', zpl.includes('^LH0,0'));
  ok('a orientação está explícita (^PON normal)',
    zpl.includes('^PON') && !zpl.includes('^POI'), (zpl.match(/\^PO[NI]/) || [])[0]);
  ok('a quantidade é uma cópia (^PQ1)', zpl.includes('^PQ1'));
  ok('NÃO tem o "^M N" (não é um comando do ZPL II)',
    !/\^M\s*N/.test(zpl), (zpl.match(/\^M\s*\S*/) || [])[0]);
  ok('o texto é UTF-8 (^CI28), para os acentos do endereço',
    zpl.includes('^CI28'));

  console.log('\n── 4. O ZPL ocupa a MESMA altura que o PDF ──');
  const medido = medirZpl(zpl);
  ok('a etiqueta do ZPL tem a altura do PDF (diferença de até 2 mm)',
    Math.abs(medido.alturaMm - res.auditorias[0].alturaUsada) <= 2,
    { zpl: +medido.alturaMm.toFixed(1), pdf: +res.auditorias[0].alturaUsada.toFixed(1) });
  ok('a etiqueta do ZPL cabe na folha de 100×150 mm',
    medido.larguraMm <= 100 && medido.alturaMm <= 150,
    { largura: +medido.larguraMm.toFixed(1), altura: +medido.alturaMm.toFixed(1) });
  ok('a etiqueta do ZPL ocupa a folha (não fica pequena)',
    medido.alturaMm > 120, +medido.alturaMm.toFixed(1));

  console.log('\n── 5. A DACE separada sai do mesmo tamanho no ZPL e no PDF ──');
  const resSep = await E.converter(data, { daceSeparada: true });
  const medidoPost = medirZpl(resSep.zpls[0]);
  const medidoDace = medirZpl(resSep.zpls[1]);
  ok('a postagem do ZPL tem a altura do PDF',
    Math.abs(medidoPost.alturaMm - resSep.auditorias[0].alturaUsada) <= 2,
    { zpl: +medidoPost.alturaMm.toFixed(1), pdf: +resSep.auditorias[0].alturaUsada.toFixed(1) });
  ok('a DACE do ZPL tem a altura do PDF',
    Math.abs(medidoDace.alturaMm - resSep.auditorias[1].alturaUsada) <= 3,
    { zpl: +medidoDace.alturaMm.toFixed(1), pdf: +resSep.auditorias[1].alturaUsada.toFixed(1) });
  ok('a DACE do ZPL também preenche a folha',
    medidoDace.alturaMm > 130, +medidoDace.alturaMm.toFixed(1));
  ok('a etiqueta da DACE tem o QR nativo (^BQN)', resSep.zpls[1].includes('^BQN'));

  console.log('\n── 6. A resolução e a inversão são respeitadas ──');
  const res300 = await E.converter(data, { zpl: { dpi: 300 } });
  ok('em 300 dpi a largura dobra (1181 pontos = 100 mm)',
    res300.zpls[0].includes('^PW1181'), (res300.zpls[0].match(/\^PW\d+/) || [])[0]);
  ok('em 300 dpi o comprimento dobra (1772 pontos = 150 mm)',
    res300.zpls[0].includes('^LL1772'), (res300.zpls[0].match(/\^LL\d+/) || [])[0]);
  const medido300 = medirZpl(res300.zpls[0], 300);
  ok('em 300 dpi a etiqueta continua com 100 mm de largura',
    Math.abs(medido300.larguraMm - medido.larguraMm) <= 2,
    { antes: +medido.larguraMm.toFixed(1), agora: +medido300.larguraMm.toFixed(1) });
  const resInv = await E.converter(data, { zpl: { inverter: true } });
  ok('com "inverter" a orientação vira 180° (^POI)',
    resInv.zpls[0].includes('^POI') && !resInv.zpls[0].includes('^PON'),
    (resInv.zpls[0].match(/\^PO[NI]/) || [])[0]);
  const resNormal = await E.converter(data, { zpl: { inverter: false } });
  ok('sem "inverter" a orientação é a normal (^PON)', resNormal.zpls[0].includes('^PON'));

  console.log('\n── 7. A tela tem o painel da Zebra ──');
  ok('a tela tem o botão de conectar', tela.includes('btnConectar') && tela.includes('conectarZebra()'));
  ok('a tela tem o botão de enviar', tela.includes('btnEnviarZebra') && tela.includes('enviarZebra()'));
  ok('a tela tem a etiqueta de teste', tela.includes('btnTesteZebra') && tela.includes('testeZebra()'));
  ok('a tela tem a opção de imprimir ao gerar', tela.includes('zebraAuto'));
  ok('a tela tem a opção de inverter 180°', tela.includes('zebraInverter'));
  ok('a tela tem a escolha da resolução (203 e 300)', tela.includes('zebraDpi') && tela.includes('203') && tela.includes('300'));
  ok('a tela passa as opções da impressora para o motor',
    /zpl:\s*zplOpts/.test(tela));
  ok('a tela manda para a Zebra depois de gerar',
    /autoZebra\(res\)/.test(tela));

  console.log('\n── 8. O módulo da Zebra manda o ZPL (USB e serial) ──');
  /* O módulo é carregado com as peças da Zebra FALSIFICADAS: assim a
     prova é do caminho do código, sem depender de impressora. */
  const enviados = [];
  const usbFalso = {
    productName: 'Zebra ZD220 (falso)',
    opened: false,
    configuration: {
      interfaces: [{
        interfaceNumber: 0,
        alternates: [{
          endpoints: [
            { endpointNumber: 0x81, direction: 'in', type: 'bulk' },
            { endpointNumber: 0x01, direction: 'out', type: 'bulk' }
          ]
        }]
      }]
    },
    open: async function () { this.opened = true; },
    selectConfiguration: async function () { },
    claimInterface: async function () { },
    transferOut: async function (endpoint, dados) { enviados.push({ via: 'usb', endpoint, texto: new TextDecoder().decode(dados) }); return { status: 'ok' }; },
    close: async function () { }
  };
  const serialFalso = {
    writable: {
      getWriter: () => ({
        write: async (dados) => { enviados.push({ via: 'serial', texto: new TextDecoder().decode(dados) }); },
        releaseLock: () => { }
      })
    },
    open: async function () { },
    close: async function () { },
    getInfo: () => ({ usbVendorId: 0x0a5f })
  };

  function carregarZebra(navigatorFalso) {
    const c = { console, navigator: navigatorFalso, TextEncoder, TextDecoder };
    c.window = c; c.self = c; c.globalThis = c;
    vm.createContext(c);
    vm.runInContext(fs.readFileSync(ZEBRA, 'utf8'), c);
    return c.Zebra;
  }

  const Z1 = carregarZebra({
    usb: {
      getDevices: async () => [],
      requestDevice: async () => usbFalso
    }
  });
  ok('o módulo detecta o suporte do navegador',
    Z1.suporte().usb === true && Z1.suporte().serial === false,
    Z1.suporte());
  const r1 = await Z1.conectar('usb');
  ok('conecta pela USB', r1.ok && r1.modo === 'usb', r1);
  await Z1.enviar('^XA^FO10,10^FDteste^FS^XZ');
  ok('manda o ZPL pela porta USB', enviados.length === 1 && enviados[0].via === 'usb',
    enviados.map(e => e.via));
  ok('o ZPL vai íntegro (com ^XA e ^XZ)',
    enviados[0].texto.startsWith('^XA') && enviados[0].texto.trim().endsWith('^XZ'));
  ok('a impressora conectada é identificada pelo nome',
    (Z1.estado().nome || '').indexOf('Zebra') >= 0, Z1.estado().nome);

  const Z2 = carregarZebra({
    serial: {
      requestPort: async () => serialFalso
    }
  });
  const r2 = await Z2.conectar('serial');
  ok('conecta pela porta serial', r2.ok && r2.modo === 'serial', r2);
  await Z2.enviar('^XA^FO10,10^FDteste^FS^XZ');
  ok('manda o ZPL pela porta serial', enviados.length === 2 && enviados[1].via === 'serial',
    enviados.map(e => e.via));

  console.log('\n── 9. A etiqueta de teste da Zebra é válida ──');
  const teste = Z1.teste({});
  ok('a etiqueta de teste abre e fecha o ZPL',
    teste.startsWith('^XA') && teste.trim().endsWith('^XZ'));
  ok('a etiqueta de teste tem 100×150 mm',
    teste.includes('^PW799') && teste.includes('^LL1199'),
    [ (teste.match(/\^PW\d+/) || [])[0], (teste.match(/\^LL\d+/) || [])[0] ]);
  ok('a etiqueta de teste tem a borda (dá para ver se saiu cortada)',
    /\^GB7\d\d,1\d\d\d/.test(teste), (teste.match(/\^GB\d+,\d+,\d+/) || [])[0]);
  ok('a etiqueta de teste diz o que é o "cima"',
    /CIMA = topo/.test(teste));
  /* 20 mm a 203 dpi = 160 pontos (a régua que dá para medir com a
     régua de verdade, para conferir a escala). */
  ok('a etiqueta de teste tem uma régua de 20 mm',
    /\^GB160,20,20/.test(teste), (teste.match(/\^GB\d+,20,20/) || [])[0]);
  const testeInv = Z1.teste({ inverter: true });
  ok('a etiqueta de teste pode ser invertida (^POI)', testeInv.includes('^POI'));
  const teste300 = Z1.teste({ dpi: 300 });
  ok('a etiqueta de teste respeita a resolução',
    teste300.includes('^PW1181') && teste300.includes('^LL1772'),
    [ (teste300.match(/\^PW\d+/) || [])[0], (teste300.match(/\^LL\d+/) || [])[0] ]);

  console.log('\n' + (fail === 0
    ? `RESULTADO: ${pass} verificações OK, nenhuma falha.`
    : `RESULTADO: ${pass} OK, ${fail} FALHA(S).`));
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('ERRO NA SUÍTE:', e); process.exit(1); });
