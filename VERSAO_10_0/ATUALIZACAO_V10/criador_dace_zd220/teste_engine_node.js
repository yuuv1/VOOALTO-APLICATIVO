/*
 * teste_engine_node.js — harness Node que exercita o caminho de renderização do
 * motor DACE com as bibliotecas reais (jsPDF, JsBarcode, qrcodejs) e um mock de
 * canvas mínimo. Não precisa de node-canvas nem de navegador.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DACE_DIR = __dirname;
const APP = path.resolve(DACE_DIR, '..');

// ---- mock de canvas + document mínimo (só o que JsBarcode/qrcodejs usam) ----
// PNG 1x1 branco válido (base64) — para que jsPDF.addImage não falhe no mock.
const PNG_1X1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';

function makeCanvas() {
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left',
    save() {}, restore() {}, translate() {}, clearRect() {}, fillRect() {}, strokeRect() {},
    fillText() {}, setTransform() {}
  };
  return {
    width: 0, height: 0,
    getContext: () => ctx,
    toDataURL: () => PNG_1X1,
    appendChild() {}, querySelector: () => null, style: {}
  };
}
function makeDiv() {
  const c = makeCanvas();
  const div = {
    childNodes: [], style: {},
    appendChild(n) { this.childNodes.push(n); },
    removeChild() {}, hasChildNodes: () => true,
    querySelector: (sel) => (sel === 'canvas' ? c : null),
    innerHTML: ''
  };
  return { div, canvas: c };
}

const documentMock = {
  documentElement: { tagName: 'HTML' },
  createElement: (tag) => {
    if (tag === 'canvas') return makeCanvas();
    if (tag === 'div') { const d = makeDiv(); return d.div; }
    return { style: {}, appendChild() {}, setAttribute() {} };
  },
  head: { appendChild() {} },
  getElementById: () => null
};
// qrcodejs escolhe o renderer de canvas se CanvasRenderingContext2D existir.

const ctx = {
  console, document: documentMock,
  globalThis: null, self: null, window: null, navigator: { userAgent: 'node' },
  URL: globalThis.URL, location: { href: 'http://localhost/' },
  atob: globalThis.atob, btoa: globalThis.btoa,
  CanvasRenderingContext2D: function CanvasRenderingContext2D() {},
  Blob: globalThis.Blob,
  TextEncoder: globalThis.TextEncoder,
  TextDecoder: globalThis.TextDecoder,
  Uint8Array: globalThis.Uint8Array, Uint16Array: globalThis.Uint16Array,
  Uint32Array: globalThis.Uint32Array, Int8Array: globalThis.Int8Array,
  Int16Array: globalThis.Int16Array, Int32Array: globalThis.Int32Array,
  Float32Array: globalThis.Float32Array, Float64Array: globalThis.Float64Array,
  DataView: globalThis.DataView, ArrayBuffer: globalThis.ArrayBuffer,
  Promise: globalThis.Promise, Map: globalThis.Map, Set: globalThis.Set,
  Math: globalThis.Math, Date: globalThis.Date, JSON: globalThis.JSON,
  Error: globalThis.Error, RegExp: globalThis.RegExp, String: globalThis.String,
  Number: globalThis.Number, Boolean: globalThis.Boolean, Object: globalThis.Object,
  Array: globalThis.Array, parseInt: globalThis.parseInt, parseFloat: globalThis.parseFloat,
  isNaN: globalThis.isNaN, encodeURI: globalThis.encodeURI, decodeURI: globalThis.decodeURI,
  BigUint64Array: globalThis.BigUint64Array, BigInt64Array: globalThis.BigInt64Array
};
ctx.globalThis = ctx; ctx.self = ctx; ctx.window = ctx;
vm.createContext(ctx);

// carregar as libs UMD reais no contexto
function loadLib(file) {
  const code = fs.readFileSync(file, 'utf8');
  vm.runInContext(code, ctx, { filename: file });
}
loadLib(path.join(APP, 'assets/dace/jspdf.umd.min.js'));
loadLib(path.join(APP, 'assets/dace/JsBarcode.all.min.js'));
loadLib(path.join(APP, 'assets/dace/qrcode.min.js'));

// carregar o motor (usa global.jspdf, global.JsBarcode, global.QRCode, global.document)
// o motor é um IIFE que recebe `global`; no Node, `this` = module.exports.
// Para carregar com o contexto, eval o conteúdo com o ctx como global.
const engineCode = fs.readFileSync(path.join(DACE_DIR, 'dace_engine.js'), 'utf8');
vm.runInContext(engineCode, ctx, { filename: 'dace_engine.js' });

const E = ctx.module && ctx.module.exports ? ctx.module.exports : null;
// o motor faz module.exports no final; no vm, `module` não existe — então re-exportamos via global.
// Recarregamos com um wrapper que captura module.exports.
const wrapped = '(function(global){' + engineCode.replace(/^\/\*[\s\S]*?\*\//, '') + '\n})(this);';
// Simples: reescrever para capturar. Em vez disso, eval direto com module fictício.
ctx.module = { exports: {} };
vm.runInContext(engineCode, ctx, { filename: 'dace_engine.js' });
const Engine = ctx.module.exports;

if (!Engine || !Engine.renderizar) {
  console.error('FALHA: motor não exportou renderizar. Exports:', Object.keys(Engine || {}));
  process.exit(1);
}

// campos parseados (valores da DACE de exemplo)
const campos = {
  num: '86123479', serie: '001',
  chdce: '52261234028316000103990010861234791403526987', chdce_texto: '52261234028316000103990010861234791403526987',
  emissao: '02/12/2026 08:20:01', modalidade: '0 - TRANSPORTE PELOS CORREIOS',
  protocolo: '3522600006659913',
  remetente: { CNPJ: '51919138000120', NOME: 'VOO ALTO CONFECCOES LTDA', CIDADE_UF: 'GOIÂNIA-GO', ENDEREÇO: 'AVENIDA JACINTO ALVES DE ABREU - Nº: 212', CEP: '74370661', BAIRRO: 'RESIDENCIAL VEREDA D' },
  destinatario: { CPF: '15069260618', NOME: 'EDUARDA SEABRA', CIDADE_UF: 'TAPIRA-MG', ENDEREÇO: 'RUA CLODOMIRO DE AQUINO - Nº: 120', CEP: '38189000', BAIRRO: 'PARQUE FLORIDO' },
  transportadora: { CNPJ: '34028316000103', NOME: 'EMPRESA BRASILEIRA DE CORREIOS E TELÉGRAFOS' },
  bens: [
    { item: '1', desc: 'CAMISETA GOLA PADRE COM ZIPER MANGA LONGA', qtde: '29', valor: '42,45' },
    { item: '2', desc: 'CAMISETA GOLA POLO MANGA CURTA', qtde: '13', valor: '27,45' }
  ],
  total: '1.587,90',
  qr_url: 'https://www.fazenda.pr.gov.br/dce/qrcode?chDCe=52261234028316000103990010861234791403526987&tpAmb=1',
  observacoes: 'É contribuinte de ICMS qualquer pessoa física ou jurídica'
};

const bcTexto = '52261234028316000103990010861234791403526987';
const qrTexto = campos.qr_url;

try {
  const jsPDF = ctx.jspdf && ctx.jspdf.jsPDF;
  console.log('1) jsPDF carregado:', typeof jsPDF);
  console.log('2) JsBarcode carregado:', typeof ctx.JsBarcode);
  console.log('3) QRCode carregado:', typeof ctx.QRCode);

  // renderizar (retorna { doc, bCanvas, qrCanvas })
  const rendered = Engine.renderizar(campos, null, null, jsPDF);
  console.log('4) renderizar OK');
  console.log('   bCanvas:', !!rendered.bCanvas, '| qrCanvas:', !!rendered.qrCanvas);
  console.log('   bCanvas dim:', rendered.bCanvas ? rendered.bCanvas.width + 'x' + rendered.bCanvas.height : '-');
  console.log('   qrCanvas dim:', rendered.qrCanvas ? rendered.qrCanvas.width + 'x' + rendered.qrCanvas.height : '-');

  // produção do blob/pdf
  const blob = rendered.doc.output('blob');
  console.log('5) blob gerado:', blob ? blob.type + ' ' + blob.size + ' bytes' : 'NÃO');

  // validarSaida (mock: zxing não está no contexto — pula, mas valida a assinatura)
  console.log('6) validarSaida (assinatura):', typeof Engine.validarSaida);

  // converter (fluxo completo) — precisa de pdfjs + canvas real; não roda no mock.
  console.log('7) converter (fluxo completo) exige pdfjs + canvas real → testado em navegador.');

  console.log('\nRESULTADO: caminho de renderização do motor DACE funciona com as libs reais (jsPDF+JsBarcode+qrcodejs).');
} catch (e) {
  console.error('ERRO NO MOTOR:', e && e.stack ? e.stack : e);
  process.exit(1);
}
