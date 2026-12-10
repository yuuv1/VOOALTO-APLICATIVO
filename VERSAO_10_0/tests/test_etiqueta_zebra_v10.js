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
  ok('a tela tem o botão de conectar por USB',
    tela.includes('btnConectar') && tela.includes("conectarZebra('usb')"));
  ok('a tela tem o botão de conectar pela porta COM',
    tela.includes('btnConectarCom') && tela.includes("conectarZebra('serial')"));
  ok('a tela tem o seletor de velocidade da porta COM (9600 é o padrão da Zebra)',
    tela.includes('zebraBaud') && tela.includes('9600') && tela.includes('115200'));
  ok('a tela explica o caminho quando a impressora não aparece na lista',
    /porta COM/.test(tela) && /Zebra Setup Utilities/.test(tela));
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
  /*
   * A ZD220 de verdade é um dispositivo COMPOSTO:
   *   interface 0 = a da IMPRESSORA (classe 7), que no Windows fica
   *                 com o driver da Zebra e NÃO dá para reivindicar;
   *   interface 1 = a da ZEBRA (classe 255), que é por onde entra o ZPL.
   *
   * A prova é que o código reivindica a interface 1 — e não a 0, que
   * vem primeiro na lista do navegador.
   */
  const usbFalso = {
    productName: 'Zebra ZD220 (falso)',
    opened: false,
    configuration: {
      interfaces: [
        {
          interfaceNumber: 0,
          alternates: [{
            interfaceClass: 7,
            endpoints: [
              { endpointNumber: 0x81, direction: 'in', type: 'bulk' },
              { endpointNumber: 0x01, direction: 'out', type: 'bulk' }
            ]
          }]
        },
        {
          interfaceNumber: 1,
          alternates: [{
            interfaceClass: 255,
            endpoints: [
              { endpointNumber: 0x82, direction: 'in', type: 'bulk' },
              { endpointNumber: 0x02, direction: 'out', type: 'bulk' }
            ]
          }]
        }
      ]
    },
    open: async function () { this.opened = true; },
    selectConfiguration: async function () { },
    claimInterface: async function (n) {
      usbFalso.reivindicadas.push(n);
      /* A interface 0 está com o driver do Windows: recusa, como na vida
         real. A 1 (da Zebra) responde. */
      if (n === 0) throw new Error('Access denied: the device is not accessible');
    },
    reivindicadas: [],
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

  function carregarZebra(navigatorFalso, memoria) {
    const c = { console, navigator: navigatorFalso, TextEncoder, TextDecoder };
    if (memoria) {
      c.localStorage = {
        dados: memoria,
        getItem: (k) => (k in memoria ? memoria[k] : null),
        setItem: (k, v) => { memoria[k] = String(v); }
      };
    }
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
  ok('reivindica a interface da ZEBRA (classe 255), e não a da impressora',
    usbFalso.reivindicadas.indexOf(1) >= 0 && usbFalso.reivindicadas.indexOf(0) === 0 ||
    (usbFalso.reivindicadas.length === 1 && usbFalso.reivindicadas[0] === 1),
    usbFalso.reivindicadas);
  await Z1.enviar('^XA^FO10,10^FDteste^FS^XZ');
  ok('manda o ZPL pela porta USB', enviados.length === 1 && enviados[0].via === 'usb',
    enviados.map(e => e.via));
  ok('manda pelo endpoint da interface da Zebra (2), não pelo da impressora (1)',
    enviados.length === 1 && enviados[0].endpoint === 2, enviados.map(e => e.endpoint));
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

  console.log('\n── 8b. O erro da conexão é explicado, não só jogado na tela ──');
  const usbPreso = {
    productName: 'Zebra ZD220 (preso)',
    opened: false,
    configuration: {
      interfaces: [{
        interfaceNumber: 0,
        alternates: [{
          interfaceClass: 7,
          endpoints: [{ endpointNumber: 0x01, direction: 'out', type: 'bulk' }]
        }]
      }]
    },
    open: async function () { this.opened = true; },
    selectConfiguration: async function () { },
    claimInterface: async function () { throw new Error('Access denied: the device is not accessible'); },
    transferOut: async function () { return { status: 'ok' }; },
    close: async function () { }
  };
  const Z3 = carregarZebra({
    usb: { getDevices: async () => [], requestDevice: async () => usbPreso }
  });
  const r3 = await Z3.conectar('usb');
  ok('quando o Windows segura a impressora, o erro explica o caminho',
    !r3.ok && /porta COM|Zebra Setup/i.test(r3.erro), r3.erro);
  ok('o erro traduzido não vaza o texto cru do navegador',
    !/Access denied/.test(r3.erro || ''), r3.erro);

  console.log('\n── 8c. O cancelamento da porta COM não esconde a falha da USB ──');
  const usbPreso2 = {
    productName: 'Zebra ZD220 (preso 2)',
    opened: false,
    configuration: {
      interfaces: [{
        interfaceNumber: 0,
        alternates: [{
          interfaceClass: 7,
          endpoints: [{ endpointNumber: 0x01, direction: 'out', type: 'bulk' }]
        }]
      }]
    },
    open: async function () { this.opened = true; },
    selectConfiguration: async function () { },
    claimInterface: async function () { throw new Error('Access denied: the device is not accessible'); },
    transferOut: async function () { return { status: 'ok' }; },
    close: async function () { }
  };
  const Z4 = carregarZebra({
    usb: { getDevices: async () => [], requestDevice: async () => usbPreso2 },
    serial: {
      /* A pessoa fecha a janela da porta COM: cancelamento. */
      requestPort: async () => { throw new Error('No port selected by user.'); }
    }
  });
  const r4 = await Z4.conectar();
  ok('o cancelamento da serial não mascara a falha técnica da USB',
    !r4.ok && /driver da Zebra/i.test(r4.erro || ''), r4.erro);
  ok('o erro da USB é o que aparece (não "porta cancelada")',
    !/cancelad/i.test(r4.erro || ''), r4.erro);

  const Z5 = carregarZebra({
    usb: { getDevices: async () => [], requestDevice: async () => usbPreso2 },
    serial: { requestPort: async () => { throw new Error('No port selected by user.'); } }
  });
  const r5 = await Z5.conectar('serial');
  ok('se só a porta COM foi pedida, o cancelamento dela é dito na cara',
    !r5.ok && r5.cancelado === true && /cancelad/i.test(r5.erro || ''), r5);

  console.log('\n── 8c2. A porta COM abre na velocidade escolhida ──');
  const serialBaud = {
    baud: 0,
    writable: {
      getWriter: () => ({ write: async () => { }, releaseLock: () => { } })
    },
    open: async function (o) { serialBaud.baud = o.baudRate; },
    close: async function () { },
    getInfo: () => ({ usbVendorId: 0x0a5f })
  };
  const Z3b = carregarZebra({ serial: { requestPort: async () => serialBaud } });
  await Z3b.conectar('serial', { baud: 115200 });
  ok('a porta COM abre na velocidade pedida', serialBaud.baud === 115200, serialBaud.baud);
  ok('a velocidade escolhida fica no estado', Z3b.estado().baud === 115200, Z3b.estado().baud);

  console.log('\n── 8d. A impressora já autorizada reconecta sozinha ──');
  const usbAuto = {
    productName: 'Zebra ZD220 (autorizada)',
    opened: false,
    configuration: {
      interfaces: [
        {
          interfaceNumber: 0,
          alternates: [{
            interfaceClass: 7,
            endpoints: [{ endpointNumber: 0x01, direction: 'out', type: 'bulk' }]
          }]
        },
        {
          interfaceNumber: 1,
          alternates: [{
            interfaceClass: 255,
            endpoints: [{ endpointNumber: 0x02, direction: 'out', type: 'bulk' }]
          }]
        }
      ]
    },
    open: async function () { this.opened = true; },
    selectConfiguration: async function () { },
    claimInterface: async function (n) { usbAuto.reivindicadas.push(n); },
    reivindicadas: [],
    transferOut: async function () { return { status: 'ok' }; },
    close: async function () { }
  };
  const Z6 = carregarZebra({
    usb: { getDevices: async () => [usbAuto], requestDevice: async () => usbAuto }
  });
  const r6 = await Z6.conectarSeAutorizado();
  ok('reconecta sozinho com a impressora já autorizada',
    r6.ok && r6.modo === 'usb', r6);
  ok('na reconexão automática também é a interface da Zebra (1)',
    usbAuto.reivindicadas.length === 1 && usbAuto.reivindicadas[0] === 1,
    usbAuto.reivindicadas);

  const serialAuto = {
    writable: {
      getWriter: () => ({ write: async () => { }, releaseLock: () => { } })
    },
    open: async function () { },
    close: async function () { },
    getInfo: () => ({ usbVendorId: 0x0a5f })
  };
  const Z7 = carregarZebra({
    serial: { requestPort: async () => serialAuto, getPorts: async () => [serialAuto] }
  });
  const r7 = await Z7.conectarSeAutorizado();
  ok('reconecta sozinho pela porta COM já autorizada',
    r7.ok && r7.modo === 'serial', r7);

  console.log('\n── 8d2. Com mais de um aparelho autorizado, a Zebra vem primeiro ──');
  function usbFalsoDe(nome, vendorId) {
    return {
      productName: nome,
      manufacturerName: '',
      usbVendorId: vendorId,
      opened: false,
      configuration: {
        interfaces: [{
          interfaceNumber: 0,
          alternates: [{
            interfaceClass: 255,
            endpoints: [{ endpointNumber: 0x01, direction: 'out', type: 'bulk' }]
          }]
        }]
      },
      open: async function () { this.opened = true; },
      selectConfiguration: async function () { },
      claimInterface: async function () { },
      transferOut: async function () { return { status: 'ok' }; },
      close: async function () { }
    };
  }
  const usbOutro = usbFalsoDe('Teclado USB', 0x046d);
  const usbZebra = usbFalsoDe('Zebra ZD220', 0x0a5f);
  const Z9 = carregarZebra({
    usb: { getDevices: async () => [usbOutro, usbZebra], requestDevice: async () => usbZebra }
  });
  await Z9.conectar('usb');
  ok('com mais de um aparelho autorizado, a Zebra é a escolhida',
    Z9.estado().nome.indexOf('Zebra') >= 0, Z9.estado().nome);

  console.log('\n── 8d3. A reconexão automática volta pelo mesmo caminho ──');
  const memoriaModo = {};
  const usbSo = usbFalsoDe('Zebra ZD220 (so usb)', 0x0a5f);
  const Z10 = carregarZebra({
    usb: { getDevices: async () => [usbSo], requestDevice: async () => usbSo },
    serial: { requestPort: async () => serialAuto, getPorts: async () => [serialAuto] }
  }, memoriaModo);
  await Z10.conectar('usb');
  ok('o modo que funcionou fica guardado', memoriaModo['vooalto.zebra.modo'] === 'usb',
    memoriaModo);
  const Z11 = carregarZebra({
    usb: { getDevices: async () => [usbSo], requestDevice: async () => usbSo },
    serial: { requestPort: async () => serialAuto, getPorts: async () => [serialAuto] }
  }, memoriaModo);
  const r11 = await Z11.conectarSeAutorizado();
  ok('a reconexão automática volta pela USB, que foi a que funcionou',
    r11.ok && r11.modo === 'usb', r11);

  console.log('\n── 8e. A falha no envio também é explicada ──');
  const Z8 = carregarZebra({
    usb: {
      getDevices: async () => [], requestDevice: async () => ({
        productName: 'Zebra quebrada',
        opened: false,
        configuration: {
          interfaces: [{
            interfaceNumber: 0,
            alternates: [{
              interfaceClass: 255,
              endpoints: [{ endpointNumber: 0x01, direction: 'out', type: 'bulk' }]
            }]
          }]
        },
        open: async function () { this.opened = true; },
        selectConfiguration: async function () { },
        claimInterface: async function () { },
        transferOut: async function () { throw new Error('NetworkError: the device was disconnected'); },
        close: async function () { }
      })
    }
  });
  await Z8.conectar('usb');
  let erroEnvio = '';
  try { await Z8.enviar('^XA^FO10,10^FDteste^FS^XZ'); }
  catch (e) { erroEnvio = e.message || ''; }
  ok('a falha de envio vira uma frase, não um erro cru',
    erroEnvio && !/NetworkError/.test(erroEnvio), erroEnvio);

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
