/*
 * teste_zxing_node.js — valida a API de decodificação que o motor DACE usa
 * (@zxing/library), decodificando as imagens reais da DACE (Code 128 + QR)
 * extraídas do PDF de exemplo. Usa a API de baixo nível
 * (RGBLuminanceSource + HybridBinarizer + MultiFormatReader) — o mesmo motor
 * que BrowserMultiFormatReader usa internamente — para evitar a dependência de
 * DOM/Image do browser wrapper.
 */
const fs = require('fs');
const zlib = require('zlib');
const vm = require('vm');

process.on('uncaughtException', (e) => {
  console.log('UNCAUGHT EXCEPTION:', (e && e.message ? e.message : String(e)).slice(0, 200));
});
process.on('unhandledRejection', (e) => {
  console.log('UNHANDLED REJECTION:', (e && e.message ? e.message : String(e)).slice(0, 200));
});

const APP = '/home/user/VOOALTO-APLICATIVO/VERSAO_10_0/ATUALIZACAO_V10';
const zxingCode = fs.readFileSync(APP + '/assets/dace/zxing.min.js', 'utf8');

// ---- decoder PNG mínimo (8-bit + 1-bit, filtros 0-4) → RGBA ----
function decodificarPng(buf) {
  let o = 8, w = 0, h = 0, ct = 0, bd = 8; const id = [];
  while (o < buf.length) {
    const l = buf.readUInt32BE(o); o += 4;
    const t = buf.toString('ascii', o, o + 4); o += 4;
    const d = buf.slice(o, o + l); o += l + 4;
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; }
    else if (t === 'IDAT') id.push(d);
    else if (t === 'IEND') break;
  }
  const raw = zlib.inflateSync(Buffer.concat(id));
  // 1-bit (modo "1")
  if (bd === 1) {
    const st = Math.ceil(w / 8);
    const out = Buffer.alloc(h * st);
    let pv = Buffer.alloc(st); let p = 0;
    for (let y = 0; y < h; y++) {
      const f = raw[p++];
      const cur = Buffer.from(raw.slice(p, p + st)); p += st;
      for (let x = 0; x < st; x++) {
        const a = x >= 1 ? cur[x - 1] : 0, b = pv[x], c = x >= 1 ? pv[x - 1] : 0;
        let v = cur[x];
        if (f === 1) v = (v + a) & 255;
        else if (f === 2) v = (v + b) & 255;
        else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
        else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
        cur[x] = v;
      }
      cur.copy(out, y * st); pv = cur;
    }
    const rgba = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const byte = out[y * st + (x >> 3)];
      const bit = (byte >> (7 - (x & 7))) & 1;
      const i = (y * w + x) * 4;
      rgba[i] = bit ? 0 : 255; rgba[i+1] = bit ? 0 : 255; rgba[i+2] = bit ? 0 : 255; rgba[i+3] = 255;
    }
    return { w, h, data: rgba, ch: 4 };
  }
  const ch = ct === 6 ? 4 : ct === 2 ? 3 : 1;
  const st = w * ch;
  const out = Buffer.alloc(h * st);
  let pv = Buffer.alloc(st); let p = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[p++];
    const cur = Buffer.from(raw.slice(p, p + st)); p += st;
    for (let x = 0; x < st; x++) {
      const a = x >= ch ? cur[x - ch] : 0, b = pv[x], c = x >= ch ? pv[x - ch] : 0;
      let v = cur[x];
      if (f === 1) v = (v + a) & 255;
      else if (f === 2) v = (v + b) & 255;
      else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
      cur[x] = v;
    }
    cur.copy(out, y * st); pv = cur;
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    if (ch === 4) { rgba[j] = out[i*4]; rgba[j+1] = out[i*4+1]; rgba[j+2] = out[i*4+2]; rgba[j+3] = out[i*4+3]; }
    else if (ch === 3) { rgba[j] = out[i*3]; rgba[j+1] = out[i*3+1]; rgba[j+2] = out[i*3+2]; rgba[j+3] = 255; }
    else { rgba[j] = out[i]; rgba[j+1] = out[i]; rgba[j+2] = out[i]; rgba[j+3] = 255; }
  }
  return { w, h, data: rgba, ch: 4 };
}

const ctx = {
  console, navigator: { userAgent: 'node' },
  atob: globalThis.atob, btoa: globalThis.btoa,
  TextEncoder: globalThis.TextEncoder, TextDecoder: globalThis.TextDecoder,
  Promise: globalThis.Promise, Map: globalThis.Map, Set: globalThis.Set,
  Math: globalThis.Math, Date: globalThis.Date, JSON: globalThis.JSON,
  Error: globalThis.Error, Object: globalThis.Object, Array: globalThis.Array,
  Uint8Array: globalThis.Uint8Array, Uint16Array: globalThis.Uint16Array,
  Uint32Array: globalThis.Uint32Array, Int8Array: globalThis.Int8Array,
  Int16Array: globalThis.Int16Array, Int32Array: globalThis.Int32Array,
  DataView: globalThis.DataView, ArrayBuffer: globalThis.ArrayBuffer,
  Float32Array: globalThis.Float32Array, Float64Array: globalThis.Float64Array,
  Uint8ClampedArray: globalThis.Uint8ClampedArray,
  BigUint64Array: globalThis.BigUint64Array, BigInt64Array: globalThis.BigInt64Array
};
ctx.globalThis = ctx; ctx.self = ctx; ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(zxingCode, ctx);

const Z = ctx.ZXing;
console.log('ZXing carregado:', typeof Z);
const { RGBLuminanceSource, HybridBinarizer, BinaryBitmap, MultiFormatReader, DecodeHintType, BarcodeFormat } = Z;
console.log('API de baixo nível:',
  'RGBLuminanceSource:', typeof RGBLuminanceSource,
  '| HybridBinarizer:', typeof HybridBinarizer,
  '| BinaryBitmap:', typeof BinaryBitmap,
  '| MultiFormatReader:', typeof MultiFormatReader);

function hintsDe(formatos) {
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, formatos);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return hints;
}

function decodificar(pngBuf, formatos) {
  const { w, h, data } = decodificarPng(pngBuf);
  const luminances = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    luminances[i] = (data[j]*19595 + data[j+1]*38470 + data[j+2]*7471 + 0x8000) >> 16;
  }
  const source = new RGBLuminanceSource(luminances, w, h);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  const reader = new MultiFormatReader();
  reader.setHints(hintsDe(formatos));
  try {
    const result = reader.decode(bitmap);
    const texto = result.getText ? result.getText() : result.text;
    const fmt = result.getBarcodeFormat ? result.getBarcodeFormat() : result.format;
    return { texto: texto || null, formato: fmt };
  } catch (e) {
    return { texto: null, formato: '' };
  } finally {
    reader.reset();
  }
}

const CH = '52261234028316000103990010861234791403526987';
const QR = 'https://www.fazenda.pr.gov.br/dce/qrcode?chDCe=52261234028316000103990010861234791403526987&tpAmb=1';

// Classificação por formato real (espelha decodificarCanvas do motor):
// cada passa com hint de um formato, mas classifica o resultado pelo
// getBarcodeFormat efetivamente decodificado.
function classificar(pngBuf) {
  var bc = null, qr = null;
  var QR_F = String(BarcodeFormat.QR_CODE);
  var r1 = decodificar(pngBuf, [BarcodeFormat.CODE_128]);
  var r2 = decodificar(pngBuf, [BarcodeFormat.QR_CODE]);
  [r1, r2].forEach(function (r) {
    if (!r.texto) return;
    if (String(r.formato) === QR_F) qr = r.texto; else bc = r.texto;
  });
  return { bc: bc, qr: qr };
}

const img0 = fs.readFileSync('/tmp/dace_img0.png');
const img1 = fs.readFileSync('/tmp/dace_img1.png');

const c0 = classificar(img0);
console.log('img0 (Code128 real):', JSON.stringify(c0));
console.log('  chDCe img0:', c0.bc === CH ? 'SIM' : 'NÃO');

const c1 = classificar(img1);
console.log('img1 (QR real):', JSON.stringify(c1));
console.log('  URL img1:', c1.qr === QR ? 'SIM' : 'NÃO');

// img0 deve ter só Code128 (qr null), img1 só QR (bc null)
const ok = c0.bc === CH && c0.qr === null && c1.qr === QR && c1.bc === null;
console.log(ok ? '\nRESULTADO: zxing decodifica Code 128 + QR das imagens reais da DACE, classificado por formato (API validada).' : '\nRESULTADO: FALHA.');
process.exit(ok ? 0 : 1);
