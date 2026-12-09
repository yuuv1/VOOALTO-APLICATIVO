/* ══ V10.22 — canvas para o jsdom (conferência do módulo de Postagem) ═══════
 *
 * O jsdom só sabe desenhar se o pacote "canvas" estiver instalado — e o
 * "canvas" oficial precisa compilar (node-gyp), o que não funciona numa
 * máquina de CI. O @napi-rs/canvas traz o mesmo desenho com binário pronto.
 *
 * A diferença de API entre os dois que atrapalha o jsdom: no "canvas"
 * oficial o `ctx.canvas` é um atributo que pode ser reescrito (o jsdom
 * reescreve, para apontar para o elemento da DOM), e no @napi-rs/canvas ele
 * é somente-leitura. Este arquivo resolve isso e é carregado pelo
 * `conferir_postagem_navegador.js`.
 */
'use strict';

const NP = require('@napi-rs/canvas');

/* `ctx.canvas` precisa aceitar escrita. */
function abrirContexto(canvas) {
  const ctx = canvas.getContext('2d');
  try {
    Object.defineProperty(ctx, 'canvas', {
      configurable: true, enumerable: true,
      get() { return canvas; },
      set(v) { /* o jsdom reescreve com o elemento da DOM: ignorado */ }
    });
  } catch (e) { /* já é gravável */ }
  return ctx;
}

/* O jsdom chama `canvas.getContext()` e depois usa `ctx.canvas`. ours
   devolvem sempre o MESMO contexto por tipo (como no navegador). */
function createCanvas(width, height) {
  const canvas = NP.createCanvas(width || 300, height || 150);
  const contextos = {};
  const original = canvas.getContext.bind(canvas);
  canvas.getContext = function (tipo, opcoes) {
    if (!contextos[tipo]) {
      const ctx = original(tipo, opcoes);
      contextos[tipo] = ctx;
      try {
        Object.defineProperty(ctx, 'canvas', {
          configurable: true, enumerable: true,
          get() { return canvas; },
          set(v) { }
        });
      } catch (e) { }
    }
    return contextos[tipo];
  };
  return canvas;
}

module.exports = {
  Canvas: NP.Canvas,
  Image: NP.Image,
  ImageData: NP.ImageData,
  Path2D: NP.Path2D,
  DOMMatrix: NP.DOMMatrix,
  createCanvas,
  loadImage: NP.loadImage,
  registerFont: (NP.GlobalFonts && NP.GlobalFonts.registerFromPath)
    ? (f) => NP.GlobalFonts.registerFromPath(f)
    : undefined
};
