/*
 * etiqueta_engine.js — PDF de postagem (etiqueta dos Correios + DACE
 * resumida) → etiqueta 100×150 mm para a Zebra ZD220.
 *
 * Roda 100% no navegador, sem depender de Python nem do servidor, igual aos
 * outros sistemas do app.
 *
 * ── O que este motor faz (e por quê) ──────────────────────────────────────
 *
 *  1. LÊ o PDF de entrada e monta um MAPA ESTRUTURAL da página 1: onde estão
 *     as imagens (logo, símbolo 2D, QR, logo dos Correios), onde estão os
 *     códigos de barras desenhados em vetor, onde estão as faixas pretas
 *     (DESTINATÁRIO / ENTREGA NO VIZINHO), onde estão as linhas de texto e
 *     onde está a moldura da etiqueta.
 *
 *  2. CLASSIFICA cada pedaço pelo que ele É — nunca por coordenada fixa,
 *     porque cada etiqueta da impressora tem um lay-out diferente. Cada região
 *     candidata é renderizada e decodificada: o que sai como QR vira QR, o que
 *     sai como Code 128 vira Code 128, e o que NÃO decodifica (o símbolo 2D
 *     dos Correios) é COPIADO pixel a pixel. Copiar é a única coisa segura:
 *     regerar um código que o sistema não sabe ler é como se perde a etiqueta
 *     no correio.
 *
 *  3. LÊ OS CAMPOS por rótulo, tolerando acento, caixa e pontuação — tanto no
 *     painel dos Correios quanto na "DACE RESUMIDA" do lado direito.
 *
 *  4. REMONTA tudo numa etiqueta 100×150 mm: cada bloco recebe a altura que o
 *     SEU conteúdo precisa e o conjunto é encolhido (ou esticado) até caber
 *     exatamente na etiqueta — nada estoura, nada fica miúdo.
 *
 *  5. VALIDA: os códigos gerados são decodificados de novo e comparados com
 *     os do original. Se qualquer um divergir, o arquivo NÃO sai.
 *
 * Dependências (carregadas pelo index.html):
 *   - pdf.js   (assets/pdf/pdf.min.js + pdf.worker.min.js) → leitura do PDF
 *   - zxing    (assets/dace/zxing.min.js)                   → decodificação
 *   - jsPDF    (assets/dace/jspdf.umd.min.js)               → desenho do PDF
 *   - JsBarcode (assets/dace/JsBarcode.all.min.js)          → Code 128 nítido
 *   - qrcodejs (assets/dace/qrcode.min.js)                  → QR nítido
 */
(function (global) {
  'use strict';

  /* ── medidas ───────────────────────────────────────────────────────────── */
  var PT_MM = 25.4 / 72;              // quantos mm vale 1 ponto do PDF
  var W_MM = 100.0;                   // largura da etiqueta ZD220
  var H_MM = 150.0;                   // altura da etiqueta ZD220
  var MARG = 3.2;                     // margem interna
  var DPI_CODIGO = 600;               // resolução em que os códigos são lidos
  var LARG_UTIL = W_MM - 2 * MARG;
  var GAP_COLUNAS = 26;               // a partir disto, o texto é outra coluna

  /*
   * ══ A ETIQUETA "RETRATO" ═════════════════════════════════════════════
   *
   * Nem toda etiqueta do Correios vem com TEXTO. Quando o transportador
   * (ou o sistema dele) entrega o arquivo com o desenho já pronto — o
   * endereço, os códigos, tudo em VETOR — não existe uma linha de texto
   * para ler. Aí a etiqueta não pode ser "remontada" (o motor trabalha
   * lendo o texto e redesenhando), e o jeito certo é REPRODUZIR: a
   * região da folha é desenhada na folha de 100×150 mm, no mesmo
   * tamanho e no mesmo lugar.
   *
   * O que sai é o que o transportador desenhou — o endereço é o que
   * estava no papel, e o papel é o que vai para o pacote.
   */
  var MARG_RETRATO = 0.5;             // mm: a etiqueta entra quase toda

  /* ── utilidades de texto ───────────────────────────────────────────────── */
  function norm(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  /* Tira acento e caixa. PRESERVA O TAMANHO da string (NFD + remoção dos
     diacríticos é 1:1), o que permite cortar o texto original pela posição
     encontrada aqui. */
  function semAcento(s) {
    return String(s == null ? '' : s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/º/g, 'o').replace(/°/g, 'o')
      .toUpperCase();
  }

  /* Chave de comparação de rótulo: só letras e números, sem acento. */
  function chave(s) {
    return semAcento(s).replace(/[^A-Z0-9]+/g, '');
  }

  function erro(msg) {
    var e = new Error(msg);
    e.etiqueta = true;
    return e;
  }

  /* ── pdf.js ────────────────────────────────────────────────────────────── */
  var pdfjsCarregando = null;
  function carregarPdfJs() {
    if (global.pdfjsLib) return Promise.resolve(global.pdfjsLib);
    if (pdfjsCarregando) return pdfjsCarregando;
    pdfjsCarregando = new Promise(function (resolve, reject) {
      var sc = global.document.createElement('script');
      sc.src = '../assets/pdf/pdf.min.js';
      sc.onload = function () {
        var lib = global.pdfjsLib;
        if (!lib) { pdfjsCarregando = null; reject(erro('pdf.js não carregou.')); return; }
        try {
          lib.GlobalWorkerOptions.workerSrc =
            new URL('../assets/pdf/pdf.worker.min.js', global.location.href).href;
        } catch (e) { }
        resolve(lib);
      };
      sc.onerror = function () {
        pdfjsCarregando = null;
        reject(erro('Não foi possível carregar o leitor de PDF (pdf.js).'));
      };
      global.document.head.appendChild(sc);
    });
    return pdfjsCarregando;
  }

  /* ── matrizes ──────────────────────────────────────────────────────────── */
  /* Multiplica duas matrizes [a,b,c,d,e,f] (a b; c d; e f). */
  function multMat(a, b) {
    return [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4],
      a[1] * b[4] + a[3] * b[5] + a[5]
    ];
  }

  /* Aplica a matriz a um ponto. */
  function aplicarMat(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  /* ── leitura estrutural da página ─────────────────────────────────────── */

  /*
   * Devolve o mapa da página 1:
   *   { altura, segmentos, imagens, preenchidos, contornos, barras }
   * Tudo em pontos do PDF, com o Y já virado para "de cima para baixo"
   * (Y crescendo = descendo na página), que é como se lê um documento.
   */
  function analisarPagina(page, pdfjs) {
    return Promise.all([page.getTextContent(), page.getOperatorList()]).then(function (r) {
      var tc = r[0], ol = r[1];
      var OPS = pdfjs.OPS;
      var view = page.view || [0, 0, 612, 792];
      var alturaPagina = view[3] - view[1];
      var larguraPagina = view[2] - view[0];

      /* ---- texto ---- */
      var itens = [];
      (tc.items || []).forEach(function (it) {
        if (!it || typeof it.str !== 'string' || !it.str) return;
        var t = it.transform || [1, 0, 0, 1, 0, 0];
        itens.push({
          str: it.str,
          x: t[4],
          y: alturaPagina - t[5],                 // top-down
          larg: it.width || 0,
          alt: it.height || Math.abs(t[3]) || 8,
          tam: Math.abs(t[3]) || Math.abs(t[0]) || 8
        });
      });

      /* ---- operador: imagens, formas preenchidas e contornadas ---- */
      var m = [1, 0, 0, 1, 0, 0];
      var pilha = [];
      var caminho = null;
      var imagens = [], preenchidos = [], contornos = [], barras = [];

      function boundingDe(lista, matriz) {
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        lista.forEach(function (p) {
          var q = aplicarMat(matriz, p.x, p.y);
          if (q[0] < x0) x0 = q[0];
          if (q[0] > x1) x1 = q[0];
          if (q[1] < y0) y0 = q[1];
          if (q[1] > y1) y1 = q[1];
        });
        if (!isFinite(x0)) return null;
        return { x0: x0, x1: x1, y0: alturaPagina - y1, y1: alturaPagina - y0 };
      }

      function cornersDeRetangulo(r, matriz) {
        return [
          { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y },
          { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }
        ].map(function (p) {
          var q = aplicarMat(matriz, p.x, p.y);
          return { x: q[0], y: q[1] };
        });
      }

      for (var i = 0; i < ol.fnArray.length; i++) {
        var fn = ol.fnArray[i], args = ol.argsArray[i] || [];
        if (fn === OPS.save) { pilha.push(m.slice()); continue; }
        if (fn === OPS.restore) { m = pilha.pop() || [1, 0, 0, 1, 0, 0]; continue; }
        /*
         * A composição das matrizes: no PDF, um "cm" novo entra pela
         * DIREITA (CTM' = M × CTM), ou seja, ele age no ponto ANTES
         * da matriz que já estava acumulada. A ordem importa quando
         * alguma das duas tem escala ou espelho — e é exatamente o
         * caso das imagens: a do QR e a dos códigos de barras, que
         * vêm com a escala do desenho.
         *
         * Feito ao contrário, a matriz acumulada (0,75 de escala e o
         * espelho do Y) era aplicada antes da escala da imagem, e a
         * imagem saía em um lugar absurdo (y = 81327 numa página de
         * 841) — o QR e os códigos sumiam da etiqueta.
         */
        if (fn === OPS.transform) { m = multMat(m, args); continue; }

        if (fn === OPS.paintImageXObject || fn === OPS.paintImageMaskXObject ||
            fn === OPS.paintImageXObjectRepeat || fn === OPS.paintImageMaskXObjectRepeat) {
          var p1 = aplicarMat(m, 0, 0), p2 = aplicarMat(m, 1, 0);
          var p3 = aplicarMat(m, 1, 1), p4 = aplicarMat(m, 0, 1);
          var xs = [p1[0], p2[0], p3[0], p4[0]], ys = [p1[1], p2[1], p3[1], p4[1]];
          var ix0 = Math.min.apply(null, xs), ix1 = Math.max.apply(null, xs);
          var iy0 = Math.min.apply(null, ys), iy1 = Math.max.apply(null, ys);
          imagens.push({
            x0: ix0, x1: ix1,
            y0: alturaPagina - iy1,
            y1: alturaPagina - iy0,
            pxW: args[1] || 0,
            pxH: args[2] || 0
          });
          continue;
        }

        if (fn === OPS.constructPath) {
          /* O pdf.js manda o caminho em três partes: os códigos das operações,
             as coordenadas (todas em sequência) e a caixa mínima/máxima. */
          var codigos = args[0] || [];
          var coords = args[1] || [];
          var retangulos = [], pontos = [];
          var ci = 0;
          codigos.forEach(function (cod) {
            if (cod === OPS.rectangle) {
              retangulos.push({ x: coords[ci], y: coords[ci + 1], w: coords[ci + 2], h: coords[ci + 3] });
              ci += 4;
            } else if (cod === OPS.moveTo || cod === OPS.lineTo) {
              pontos.push({ x: coords[ci], y: coords[ci + 1] });
              ci += 2;
            } else if (cod === OPS.curveTo) {
              pontos.push({ x: coords[ci + 4], y: coords[ci + 5] });
              ci += 6;
            } else if (cod === 15) { pontos.push({ x: coords[ci + 2], y: coords[ci + 3] }); ci += 4; }  /* curveTo2 */
            else if (cod === 16) { pontos.push({ x: coords[ci], y: coords[ci + 1] }); ci += 4; }  /* curveTo3 */
            else if (cod === OPS.closePath) { /* sem coordenadas */ }
            else { ci += 0; }
          });
          caminho = (retangulos.length || pontos.length)
            ? { retangulos: retangulos, pontos: pontos }
            : caminho;   /* "closePath" vem sozinho: não apaga o caminho */
          continue;
        }

        if (fn === OPS.fill || fn === OPS.eoFill || fn === OPS.fillStroke ||
            fn === OPS.closeFillStroke || fn === OPS.closeEOFillStroke) {
          if (caminho && caminho.retangulos.length) {
            var todos = [];
            caminho.retangulos.forEach(function (r) {
              cornersDeRetangulo(r, m).forEach(function (c) { todos.push(c); });
            });
            var bb = boundingDe(todos, [1, 0, 0, 1, 0, 0]);
            if (bb) {
              var rec = {
                x0: bb.x0, x1: bb.x1, y0: bb.y0, y1: bb.y1,
                n: caminho.retangulos.length,
                largura: bb.x1 - bb.x0, altura: bb.y1 - bb.y0
              };
              /* Vários retângulos finos na MESMA linha = código de barras
                 desenhado em vetor. */
              if (rec.n >= 6) barras.push(rec);
              else preenchidos.push(rec);
            }
          }
          continue;
        }

        if (fn === OPS.stroke || fn === OPS.closeStroke) {
          if (caminho) {
            var pts = [];
            caminho.retangulos.forEach(function (r) {
              cornersDeRetangulo(r, m).forEach(function (c) { pts.push(c); });
            });
            caminho.pontos.forEach(function (p) {
              var q = aplicarMat(m, p.x, p.y);
              pts.push({ x: q[0], y: q[1] });
            });
            var bb2 = boundingDe(pts, [1, 0, 0, 1, 0, 0]);
            if (bb2) {
              contornos.push({
                x0: bb2.x0, x1: bb2.x1, y0: bb2.y0, y1: bb2.y1,
                largura: bb2.x1 - bb2.x0, altura: bb2.y1 - bb2.y0
              });
            }
          }
          continue;
        }
      }

      /* Códigos de barras espalhados em vários caminhos: junta por faixa e
         tira as barras da lista de "preenchidos" (que é das faixas pretas). */
      var agrupadas = agruparBarras(preenchidos);
      if (agrupadas.length) {
        var usados = agrupadas.map(function (g) { return g; });
        preenchidos = preenchidos.filter(function (r) {
          return !usados.some(function (g) {
            return Math.abs(g.y0 - r.y0) < 1.5 && Math.abs(g.y1 - r.y1) < 1.5 &&
                   r.x0 >= g.x0 - 1 && r.x1 <= g.x1 + 1;
          });
        });
        barras = barras.concat(agrupadas);
      }

      return {
        altura: alturaPagina,
        largura: larguraPagina,
        segmentos: agruparSegmentos(itens),
        imagens: imagens,
        preenchidos: preenchidos,
        contornos: contornos,
        barras: barras
      };
    });
  }

  /*
   * Agrupa retângulos finos que estão na MESMA faixa vertical. Um código de
   * barras desenhado em vetor pode vir como um caminho só (com todas as barras
   * juntas) ou como um retângulo por barra — nos dois casos o que vale é a
   * faixa: mesma altura, mesma linha, muitas barras finas.
   */
  function agruparBarras(lista) {
    var grupos = [];
    lista.forEach(function (r) {
      var g = null;
      for (var i = 0; i < grupos.length; i++) {
        if (Math.abs(grupos[i].y0 - r.y0) < 1.5 && Math.abs(grupos[i].y1 - r.y1) < 1.5) {
          g = grupos[i]; break;
        }
      }
      if (!g) { g = { y0: r.y0, y1: r.y1, x0: r.x0, x1: r.x1, n: 0 }; grupos.push(g); }
      g.x0 = Math.min(g.x0, r.x0);
      g.x1 = Math.max(g.x1, r.x1);
      g.n++;
    });
    return grupos.filter(function (g) {
      var larg = g.x1 - g.x0, alt = g.y1 - g.y0;
      return g.n >= 6 && alt > 3 && larg / alt > 1.4;
    }).map(function (g) {
      return {
        x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1, n: g.n,
        largura: g.x1 - g.x0, altura: g.y1 - g.y0
      };
    });
  }

  /*
   * Agrupa os itens de texto em SEGMENTOS: uma linha de base é uma linha, e
   * uma linha com um vão grande vira mais de um segmento (é assim que o
   * painel dos Correios e o da DACE, que estão lado a lado, não se misturam).
   */
  function agruparSegmentos(itens) {
    var ord = itens.slice().sort(function (a, b) {
      if (Math.abs(a.y - b.y) > 1.2) return a.y - b.y;
      return a.x - b.x;
    });
    var grupos = [], atual = null;
    ord.forEach(function (it) {
      if (!atual || Math.abs(it.y - atual.y) > 1.8) {
        atual = { y: it.y, itens: [it], x0: it.x, x1: it.x + it.larg, tam: it.tam };
        grupos.push(atual);
      } else {
        atual.itens.push(it);
        atual.x0 = Math.min(atual.x0, it.x);
        atual.x1 = Math.max(atual.x1, it.x + it.larg);
        atual.tam = Math.max(atual.tam, it.tam);
      }
    });

    var segmentos = [];
    grupos.forEach(function (g) {
      g.itens.sort(function (a, b) { return a.x - b.x; });
      var s = null;
      var ultimoFim = -Infinity;   /* fim da última tinta (ignora os espaços) */
      g.itens.forEach(function (it) {
        var gap = s ? it.x - ultimoFim : 0;
        if (!s || gap > GAP_COLUNAS) {
          s = { y: g.y, itens: [it], x0: it.x, x1: it.x + it.larg, tam: it.tam, rotulos: [] };
          segmentos.push(s);
        } else {
          s.itens.push(it);
          s.x1 = Math.max(s.x1, it.x + it.larg);
        }
        if (it.str && it.str.trim() !== '') ultimoFim = Math.max(ultimoFim, it.x + it.larg);
      });
    });

    segmentos.forEach(function (l) {
      var s = '';
      l.itens.forEach(function (it, i) {
        if (i > 0) {
          var ant = l.itens[i - 1];
          var gap = it.x - (ant.x + ant.larg);
          var ult = ant.str.replace(/\s+$/, '').charAt(ant.str.replace(/\s+$/, '').length - 1);
          var pri = it.str.charAt(0);
          var ultAlfa = /[0-9A-Za-zÀ-ÿ]/.test(ult);
          var priAlfa = /[0-9A-Za-zÀ-ÿ]/.test(pri);
          if (gap > 0.8) s += ' ';
          else if (ultAlfa && priAlfa && (gap > 0 || /[0-9]/.test(ult) !== /[0-9]/.test(pri))) s += ' ';
        }
        s += it.str;
      });
      l.texto = norm(s);
    });
    return segmentos;
  }

  /* ── rótulos ───────────────────────────────────────────────────────────── */
  /*
   * Cada rótulo do PDF é mapeado para um campo. `modo`:
   *   'valor'      → começa um valor (o texto que vem depois é o valor)
   *   'posicional' → é um título de bloco (DESTINATÁRIO, REMETENTE): marca
   *                  onde o bloco começa, sem acumular texto
   *   'fixo'       → o rótulo é o próprio valor (PAC CONTRATO, VD)
   * A lista é casada por CHAVE (sem acento, sem pontuação, sem espaço), o que
   * faz "DATA DE EMISSÃO:", "Data de Emissao:" e "DATA DE EMISSAO :" caírem
   * no mesmo campo.
   */
  var ROTULOS = [
    /* ---- painel DACE (lado direito) ---- */
    { chaves: ['Nº', 'N°', 'NÚMERO', 'NÚMERO DACE'], campo: 'dace.num', modo: 'valor' },
    { chaves: ['SÉRIE'], campo: 'dace.serie', modo: 'valor' },
    { chaves: ['DATA DE EMISSÃO', 'DATA EMISSÃO', 'DATA DE EMISSAO'], campo: 'dace.emissao', modo: 'valor' },
    { chaves: ['PROTOCOLO DE AUTORIZAÇÃO'], campo: 'dace.protocolo', modo: 'valor' },
    { chaves: ['MODALIDADE DO TRANSPORTE'], campo: 'dace.modalidade', modo: 'valor' },
    { chaves: ['CNPJ REMETENTE (USUARIO EMITENTE)', 'CNPJ REMETENTE (USUÁRIO EMITENTE)', 'CNPJ REMETENTE'],
      campo: 'dace.remetenteCnpj', modo: 'valor' },
    { chaves: ['NOME REMETENTE'], campo: 'dace.remetenteNome', modo: 'valor' },
    { chaves: ['CIDADE-UF REMETENTE'], campo: 'dace.remetenteCidade', modo: 'valor' },
    { chaves: ['ENDEREÇO REMETENTE'], campo: 'dace.remetenteEndereco', modo: 'valor' },
    { chaves: ['IDOUTROS DESTINATARIO', 'CPF DESTINATARIO'], campo: 'dace.destinatarioCpf', modo: 'valor' },
    { chaves: ['NOME DESTINATARIO', 'NOME DESTINATÁRIO'], campo: 'dace.destinatarioNome', modo: 'valor' },
    { chaves: ['CIDADE-UF DESTINATÁRIO'], campo: 'dace.destinatarioCidade', modo: 'valor' },
    { chaves: ['ENDEREÇO DESTINATÁRIO'], campo: 'dace.destinatarioEndereco', modo: 'valor' },
    { chaves: ['CNPJ FISCO/ MARKETPLACE/TRANSPORTADOR', 'CNPJ FISCO/ MARKET/ TRANSPORT', 'CNPJ TRANSPORTADORA'],
      campo: 'dace.transportadoraCnpj', modo: 'valor' },
    { chaves: ['NOME FISCO/ MARKETPLACE/ TRANSPORTADOR', 'NOME FISCO/ MARKETPLACE/TRANSPORTADOR', 'NOME TRANSPORTADORA'],
      campo: 'dace.transportadoraNome', modo: 'valor' },

    /* ---- painel dos Correios (lado esquerdo) ---- */
    { chaves: ['NF'], campo: 'postal.nf', modo: 'valor' },
    { chaves: ['PEDIDO'], campo: 'postal.pedido', modo: 'valor' },
    { chaves: ['CONTRATO'], campo: 'postal.contrato', modo: 'valor' },
    { chaves: ['DESTINATÁRIO'], campo: 'postal.blocoDestinatario', modo: 'posicional' },
    { chaves: ['REMETENTE'], campo: 'postal.blocoRemetente', modo: 'posicional' },
    { chaves: ['RECEBEDOR'], campo: 'postal.recebedor', modo: 'valor' },
    { chaves: ['ASSINATURA'], campo: 'postal.assinatura', modo: 'valor' },
    { chaves: ['DOCUMENTO'], campo: 'postal.documento', modo: 'valor' },
    { chaves: ['OBS'], campo: 'postal.obs', modo: 'valor' },
    { chaves: ['PAC CONTRATO'], campo: 'postal.servico', modo: 'fixo', valor: 'PAC CONTRATO' },
    { chaves: ['VD'], campo: 'postal.vd', modo: 'fixo', valor: 'VD' },
    { chaves: ['ENTREGA NO VIZINHO'], campo: 'postal.entrega', modo: 'fixo', valor: 'ENTREGA NO VIZINHO' },
    { chaves: ['NÃO AUTORIZADA'], campo: 'postal.naoAutorizada', modo: 'fixo', valor: 'NÃO AUTORIZADA' }
  ];

  /* Converte um rótulo em padrão de busca: "NOME REMETENTE" vira
     "NOME\s+REMETENTE" — assim o texto do PDF casa com o rótulo mesmo que
     tenha espaços a mais, a menos ou diferente. */
  function padraoDeRotulo(rotulo) {
    return semAcento(rotulo)
      .split(/\s+/)
      .filter(function (p) { return !!p; })
      .map(function (p) { return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
      .join('\\s+');
  }

  /* Índice do mais longo para o mais curto (para o casamento por prefixo
     pegar o rótulo mais específico). */
  var INDICE_ROTULOS = ROTULOS.slice().sort(function (a, b) {
    return chave(b.chaves[0]).length - chave(a.chaves[0]).length;
  }).map(function (r) {
    return {
      chaves: r.chaves.map(chave),
      padroes: r.chaves.map(padraoDeRotulo),
      campo: r.campo, modo: r.modo, valor: r.valor
    };
  });

  function acharRotulo(k) {
    var i, j;
    for (i = 0; i < INDICE_ROTULOS.length; i++) {
      for (j = 0; j < INDICE_ROTULOS[i].chaves.length; j++) {
        if (k === INDICE_ROTULOS[i].chaves[j]) return INDICE_ROTULOS[i];
      }
    }
    /* Casamento por prefixo: "Nº DACE" cai no "NO". */
    for (i = 0; i < INDICE_ROTULOS.length; i++) {
      for (j = 0; j < INDICE_ROTULOS[i].chaves.length; j++) {
        var c = INDICE_ROTULOS[i].chaves[j];
        if (c.length >= 4 && k.indexOf(c) === 0) return INDICE_ROTULOS[i];
      }
    }
    return null;
  }

  /*
   * Acha rótulos DENTRO de um texto. Devolve as posições (na string normalizada
   * sem acento, que tem o MESMO tamanho da original — por isso o índice serve
   * para cortar o texto original).
   */
  function acharRotulosNoTexto(t) {
    var n = semAcento(t);
    var achados = [];
    INDICE_ROTULOS.forEach(function (r) {
      r.padroes.forEach(function (pad, i) {
        if (r.chaves[i].length < 4) return;    /* rótulo curto demais: falso positivo */
        var re = new RegExp(pad + '\\s*:', 'g');
        var m;
        while ((m = re.exec(n)) !== null) {
          achados.push({ pos: m.index, len: m[0].length, campo: r.campo, modo: r.modo, valor: r.valor });
        }
      });
    });
    achados.sort(function (a, b) { return a.pos - b.pos || b.len - a.len; });
    var saida = [], usado = -1;
    achados.forEach(function (a) {
      if (a.pos >= usado) { saida.push(a); usado = a.pos + a.len; }
    });
    return saida;
  }

  /* Divide um item de texto nos seus rótulos e valores. */
  function dividirItem(t) {
    var achados = acharRotulosNoTexto(t);
    if (!achados.length) return [{ rotulo: null, texto: t }];
    var partes = [];
    if (achados[0].pos > 0) partes.push({ rotulo: null, texto: t.slice(0, achados[0].pos) });
    achados.forEach(function (a, i) {
      var fim = (i + 1 < achados.length) ? achados[i + 1].pos : t.length;
      partes.push({ rotulo: a, texto: t.slice(a.pos + a.len, fim).trim() });
    });
    return partes;
  }

  /*
   * Interpreta os segmentos do PDF.
   * Devolve {campos, fixos, rotulos}: os campos com valor, os rótulos fixos
   * (VD, PAC CONTRATO) e o segmento onde cada rótulo posicional apareceu.
   */
  function interpretarSegmentos(segmentos) {
    var campos = {}, fixos = {}, rotulos = {};
    var atual = null;

    function fechar() {
      if (!atual) return;
      var v = norm(atual.partes.join(' '));
      if (v) campos[atual.campo] = campos[atual.campo] ? (campos[atual.campo] + ' ' + v) : v;
      atual = null;
    }

    segmentos.forEach(function (seg) {
      /* Um valor só continua na linha seguinte se a linha seguinte estiver
         na MESMA coluna (é assim que a DACE põe o CNPJ do transportador
         embaixo do rótulo, sem escorregar para o texto de outra coluna). */
      if (atual && Math.abs(seg.x0 - atual.x) > 70) fechar();

      seg.itens.forEach(function (it) {
        var t = norm(it.str);
        if (!t) return;
        dividirItem(t).forEach(function (parte) {
          var achado = null, resto = '';
          if (parte.rotulo) {
            achado = { campo: parte.rotulo.campo, modo: parte.rotulo.modo, valor: parte.rotulo.valor };
            resto = parte.texto;
          } else {
            var i = parte.texto.indexOf(':');
            if (i >= 0) {
              var r = acharRotulo(chave(parte.texto.slice(0, i)));
              if (r) {
                achado = { campo: r.campo, modo: r.modo, valor: r.valor };
                resto = norm(parte.texto.slice(i + 1));
              }
            }
            if (!achado) {
              var k = chave(parte.texto);
              if (k) {
                var r2 = acharRotulo(k);
                if (r2) achado = { campo: r2.campo, modo: r2.modo, valor: r2.valor };
              }
            }
          }
          if (achado) {
            fechar();
            seg.rotulos.push(achado.campo);
            rotulos[achado.campo] = seg;
            if (achado.modo === 'fixo') {
              fixos[achado.campo] = achado.valor;
            } else if (achado.modo === 'posicional') {
              /* título de bloco: não acumula valor */
            } else {
              atual = { campo: achado.campo, partes: resto ? [resto] : [], x: it.x };
            }
          } else if (atual) {
            atual.partes.push(parte.texto);
          }
        });
      });
    });
    fechar();

    return { campos: campos, fixos: fixos, rotulos: rotulos };
  }

  /* ── códigos ───────────────────────────────────────────────────────────── */

  /* Decodifica um canvas com o zxing. Devolve {texto, formato} ou null. */
  function decodificarCanvas(canvas, formatos) {
    if (!global.ZXing) return Promise.resolve(null);
    var ZXing = global.ZXing;
    return new Promise(function (resolve) {
      try {
        var ctx = canvas.getContext('2d');
        var dados = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        var lum = new Uint8ClampedArray(canvas.width * canvas.height);
        for (var i = 0, j = 0; i < lum.length; i++, j += 4) {
          lum[i] = (dados[j] * 19595 + dados[j + 1] * 38470 + dados[j + 2] * 7471 + 0x8000) >> 16;
        }
        var source = new ZXing.RGBLuminanceSource(lum, canvas.width, canvas.height);
        var bitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(source));
        var reader = new ZXing.MultiFormatReader();
        var hints = new Map();
        hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, formatos);
        hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
        reader.setHints(hints);
        var res;
        try {
          res = reader.decode(bitmap);
        } finally {
          reader.reset();
        }
        resolve({
          texto: res.getText ? res.getText() : res.text,
          formato: String(res.getBarcodeFormat ? res.getBarcodeFormat() : res.format)
        });
      } catch (e) {
        resolve(null);
      }
    });
  }

  /* Renderiza só um retângulo da página (em pontos, top-down) num canvas. */
  function renderRegiao(page, r, dpi) {
    var s = (dpi || DPI_CODIGO) / 72;
    var alturaPagina = page.view[3] - page.view[1];
    var yTopPdf = alturaPagina - r.y0;
    var yBotPdf = alturaPagina - r.y1;
    var larg = Math.max(1, (r.x1 - r.x0) * s);
    var alt = Math.max(1, (r.y1 - r.y0) * s);
    var viewport = {
      width: larg,
      height: alt,
      scale: s,
      rotation: 0,
      transform: [s, 0, 0, -s, -r.x0 * s, yTopPdf * s],
      viewBox: [r.x0, yBotPdf, r.x1, yTopPdf],
      offsetX: r.x0,
      offsetY: 0,
      dontFlip: false
    };
    var canvas = global.document.createElement('canvas');
    canvas.width = Math.ceil(larg);
    canvas.height = Math.ceil(alt);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return page.render({ canvasContext: ctx, viewport: viewport, intent: 'display' }).promise
      .then(function () { return canvas; });
  }

  /* Deixa o código só preto e branco (as barras saem nítidas na térmica). */
  function binarizar(canvas, limiar) {
    var ctx = canvas.getContext('2d');
    var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var d = img.data;
    var l = (limiar == null ? 128 : limiar);
    for (var i = 0; i < d.length; i += 4) {
      var v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
      var preto = v < l ? 0 : 255;
      d[i] = preto; d[i + 1] = preto; d[i + 2] = preto; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /*
   * Quantas vezes a linha muda de preto para branco. Um símbolo 2D muda
   * muitas vezes; um logotipo ou um círculo colorido, quase nunca. É o que
   * separa "código" de "imagem decorativa" quando o zxing não decodifica.
   */
  function densidadeDeBordas(canvas) {
    try {
      var ctx = canvas.getContext('2d');
      var d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      var w = canvas.width;
      var trans = 0, linhas = 0;
      for (var y = 0; y < canvas.height; y += 2) {
        var ant = -1, t = 0;
        for (var x = 0; x < w; x++) {
          var v = d[(y * w + x) * 4] < 128 ? 1 : 0;
          if (ant >= 0 && v !== ant) t++;
          ant = v;
        }
        if (t > 0) { trans += t; linhas++; }
      }
      return linhas ? trans / linhas : 0;
    } catch (e) {
      return 0;
    }
  }

  var FORMATOS_TODOS = null;
  function formatosZXing() {
    if (FORMATOS_TODOS) return FORMATOS_TODOS;
    var Z = global.ZXing;
    FORMATOS_TODOS = [
      Z.BarcodeFormat.QR_CODE,
      Z.BarcodeFormat.CODE_128,
      Z.BarcodeFormat.PDF_417,
      Z.BarcodeFormat.DATA_MATRIX,
      Z.BarcodeFormat.CODE_39,
      Z.BarcodeFormat.ITF,
      Z.BarcodeFormat.AZTEC,
      Z.BarcodeFormat.EAN_13,
      Z.BarcodeFormat.MAXICODE
    ];
    return FORMATOS_TODOS;
  }

  /* ── perfil do documento ───────────────────────────────────────────────── */

  /*
   * "postagem" = etiqueta dos Correios (com moldura, faixa preta e códigos).
   * Procura a moldura: o maior retângulo contornado da página.
   */
  function acharMoldura(mapa) {
    var melhor = null;
    mapa.contornos.forEach(function (c) {
      var area = c.largura * c.altura;
      if (area < 1000) return;                 /* pequeno demais para ser moldura */
      if (!melhor || area > melhor.largura * melhor.altura) melhor = c;
    });
    if (!melhor) return null;
    /* A folha costuma ter a mesma altura da etiqueta (Letter 792pt); a moldura
       da etiqueta é bem menor. */
    if (melhor.altura > mapa.altura * 0.92) return null;
    return melhor;
  }

  /* As faixas pretas (DESTINATÁRIO, ENTREGA NO VIZINHO) com o texto que
     está dentro delas. */
  function acharFaixas(mapa) {
    var faixas = mapa.preenchidos.filter(function (p) {
      return p.largura > 40 && p.altura > 3 && p.altura < 26 && p.n === 1;
    });
    faixas.sort(function (a, b) { return a.y0 - b.y0; });
    return faixas.map(function (f) {
      var txt = '';
      mapa.segmentos.forEach(function (l) {
        var cy = l.y, cx = (l.x0 + l.x1) / 2;
        if (cy >= f.y0 - 3 && cy <= f.y1 + 3 && cx >= f.x0 && cx <= f.x1) {
          txt += (txt ? ' ' : '') + l.texto;
        }
      });
      return { x0: f.x0, x1: f.x1, y0: f.y0, y1: f.y1, texto: norm(txt) };
    });
  }

  /* ── V10.23: a folha pode trazer MAIS DE UMA etiqueta ──────────────────── */

  /*
   * A folha do Correios não vem sempre com uma etiqueta só: há arquivo com
   * DUAS (ou mais) etiquetas na mesma folha. A versão anterior pegava a
   * MAIOR moldura da folha e jogava as outras fora.
   *
   * A folha é lida assim:
   *   1. MOLDURA: o contorno da etiqueta (retângulo). Só vale se tiver
   *      dentro de si uma faixa preta ou um código de barras — é isso que
   *      separa a etiqueta do painel DACE, de uma tabela e de um quadro.
   *      Molduras do mesmo tamanho são as várias etiquetas da folha.
   *   2. PAINEL DACE: o bloco que começa em "DACE RESUMIDA". Ele fica à
   *      direita da etiqueta e é dono da etiqueta que está à sua esquerda.
   *   3. Cada elemento da folha (linha de texto, imagem, barra, faixa) é
   *      guardado na etiqueta a que pertence — nada é copiado para a
   *      etiqueta vizinha.
   *   4. Cada etiqueta vira uma PÁGINA da etiqueta nova (100×150 mm).
   */

  function retangulo(r) {
    if (r.y0 !== undefined) return r;
    return { x0: r.x0, x1: r.x1, y0: r.y, y1: r.y };
  }

  function contidaEm(r, g) {
    return r.x0 >= g.x0 - 1 && r.x1 <= g.x1 + 1 && r.y0 >= g.y0 - 1 && r.y1 <= g.y1 + 1;
  }

  function sobrepoeVertical(a, b, folga) {
    var f = folga === undefined ? 0 : folga;
    return a.y0 < b.y1 + f && a.y1 > b.y0 - f;
  }

  /* Uma etiqueta tem faixa preta larga, código de barras ou imagem de
     código (o QR e os códigos de barras que o Correios entrega como
     imagem — é o caso das etiquetas "vetorizadas", em que o desenho
     inteiro vem pronto e não tem texto nenhum). */
  function temConteudoDeEtiqueta(mapa, m) {
    var temBarra = mapa.barras.some(function (b) { return contidaEm(b, m); });
    if (temBarra) return true;
    /* Uma imagem dentro do rótulo: o QR, o código de barras, o logo. */
    if (mapa.imagens && mapa.imagens.some(function (im) {
      return contidaEm(im, m) && (im.x1 - im.x0) > 4 && (im.y1 - im.y0) > 4;
    })) return true;
    return mapa.preenchidos.some(function (p) {
      return p.altura >= 3 && p.altura <= 30 &&
             p.largura >= m.largura * 0.25 && contidaEm(p, m);
    });
  }

  /* Retângulo com proporção de etiqueta (100×150 mm = 1,5; a real 1,31). */
  function proporcaoDeEtiqueta(c) {
    if (!c.altura || !c.largura) return false;
    var p = c.altura / c.largura;
    return p >= 1.05 && p <= 2.1;
  }

  function acharMolduras(mapa) {
    var cands = mapa.contornos.filter(function (c) {
      var area = c.largura * c.altura;
      if (area < 1000) return false;                     /* pequeno demais */
      if (c.altura > mapa.altura * 0.92 &&
          c.largura > (mapa.largura || 0) * 0.92) return false;   /* a folha */
      if (!proporcaoDeEtiqueta(c)) return false;         /* linha, quadro, tabela */
      return temConteudoDeEtiqueta(mapa, c);
    });
    if (!cands.length) return [];

    /* Agrupa por tamanho: etiquetas impressas juntas têm a mesma medida. */
    var grupos = [];
    cands.forEach(function (c) {
      var area = c.largura * c.altura;
      var g = null;
      for (var i = 0; i < grupos.length; i++) {
        if (area >= grupos[i].area * 0.6 && area <= grupos[i].area * 1.7) { g = grupos[i]; break; }
      }
      if (!g) { g = { area: area, itens: [] }; grupos.push(g); }
      g.itens.push(c);
      g.area = g.itens.reduce(function (soma, x) {
        return soma + x.largura * x.altura;
      }, 0) / g.itens.length;
    });
    grupos.sort(function (a, b) {
      return (b.itens.length - a.itens.length) || (b.area - a.area);
    });

    var molduras = grupos[0].itens.slice();
    molduras.sort(function (a, b) { return (a.y0 - b.y0) || (a.x0 - b.x0); });
    return molduras;
  }

  /*
   * Os painéis DACE: cada bloco começa num título "DACE RESUMIDA" e desce
   * até o próximo bloco (ou o fim da folha). O painel é dono da etiqueta
   * que está à sua ESQUERDA — é o QR fiscal que mora lá.
   *
   * Cada painel ganha uma FAIXA (x0..x1, y0..y1): o pedaço da folha que
   * pertence a ele. Sem isso, o painel de uma etiqueta invadiria a
   * etiqueta vizinha.
   */
  function acharPaineis(mapa, molduras) {
    var titulos = mapa.segmentos.filter(function (s) {
      return /DACE\s*RESUMIDA/i.test(s.texto || '');
    });
    if (!titulos.length) return [];
    titulos.sort(function (a, b) { return (a.y - b.y) || (a.x0 - b.x0); });

    return titulos.map(function (t) {
      /* O dono: a etiqueta mais próxima à esquerda, na mesma faixa. */
      var dono = null, dist = Infinity;
      molduras.forEach(function (m) {
        if (m.x1 > t.x0 + 2) return;                    /* a etiqueta tem de estar à esquerda */
        var cruza = sobrepoeVertical(m, { y0: t.y, y1: t.y + 14 }, 40);
        var d = (t.x0 - m.x1) + (cruza ? 0 : 5000);
        if (d < dist) { dist = d; dono = m; }
      });

      var p = {
        titulo: t,
        x0: t.x0 - 20,
        x1: mapa.largura || t.x1,
        y0: Math.min(t.y, dono ? dono.y0 : t.y) - 8,
        y1: mapa.altura,
        dono: dono
      };

      /* A borda direita: a próxima etiqueta (ou o próximo painel) que
         começa à direita do título. */
      molduras.forEach(function (m) {
        if (m.x0 > t.x0 && m.x0 - 4 < p.x1) p.x1 = m.x0 - 4;
      });
      titulos.forEach(function (t2) {
        if (t2 !== t && t2.x0 > t.x0 && t2.x0 - 4 < p.x1) p.x1 = t2.x0 - 4;
      });

      /* A borda de baixo: a próxima etiqueta que fica DEBAIXO (na mesma
         coluna) ou o próximo painel da mesma coluna. */
      var yFim = mapa.altura;
      if (dono) {
        molduras.forEach(function (m) {
          if (m === dono) return;
          if (m.x1 > t.x0 + 2) return;                  /* não está na coluna */
          if (m.y0 <= dono.y0) return;                  /* não está abaixo */
          if (m.y0 - 4 < yFim) yFim = m.y0 - 4;
        });
      }
      titulos.forEach(function (t2) {
        if (t2 === t) return;
        if (t2.x0 < t.x0 - 20) return;                  /* outra coluna */
        if (t2.y <= t.y + 10) return;                   /* não está abaixo */
        if (t2.y - 4 < yFim) yFim = t2.y - 4;
      });
      p.y1 = yFim;
      return p;
    });
  }

  /* Distância de um elemento até a etiqueta (0 = dentro dela). */
  function distanciaPara(m, r) {
    var dx = Math.max(0, m.x0 - r.x1, r.x0 - m.x1);
    var dy = Math.max(0, m.y0 - r.y1, r.y0 - m.y1);
    return dx + dy;
  }

  /*
   * Divide a folha em etiquetas. Cada parte é a moldura mais tudo o que
   * pertence a ela (o painel DACE incluso).
   */
  function separarEtiquetas(mapa) {
    var molduras = acharMolduras(mapa);
    if (!molduras.length) return [];
    var paineis = acharPaineis(mapa, molduras);

    /* O índice de cada moldura. (Um objeto comum não serve: a chave vira
       "[object Object]" e todas as etiquetas caem na mesma.) */
    var indiceDe = function (m) {
      if (!m) return -1;
      for (var i = 0; i < molduras.length; i++) if (molduras[i] === m) return i;
      return -1;
    };

    function donoDe(regiao) {
      var r = retangulo(regiao);
      var i, k;

      /* 1. Dentro de uma moldura: é da etiqueta. */
      for (i = 0; i < molduras.length; i++) {
        if (r.x0 >= molduras[i].x0 - 2 && r.x1 <= molduras[i].x1 + 2 &&
            r.y0 >= molduras[i].y0 - 2 && r.y1 <= molduras[i].y1 + 2) return i;
      }

      /* 2. Dentro da faixa de um painel DACE: é da etiqueta dona.
            Compara o INÍCIO do elemento (x0): o texto do painel pode
            transbordar a largura da folha e, mesmo assim, é dele. */
      for (k = 0; k < paineis.length; k++) {
        var p = paineis[k];
        if (!p.dono) continue;
        if (r.x0 < p.x0 || r.x0 > p.x1) continue;
        if (r.y0 < p.y0 || r.y0 > p.y1) continue;
        return indiceDe(p.dono);
      }

      /* 3. Fora de tudo: a etiqueta mais próxima. */
      var melhor = null, dist = Infinity;
      molduras.forEach(function (m) {
        var d = distanciaPara(m, r);
        if (d < dist) { dist = d; melhor = m; }
      });
      return melhor ? indiceDe(melhor) : 0;
    }

    var partes = molduras.map(function (m) {
      return { moldura: m, painel: null, mapa: null };
    });
    paineis.forEach(function (p) {
      var i = indiceDe(p.dono);
      if (i >= 0) partes[i].painel = p;
    });

    var porParte = partes.map(function () {
      return { segmentos: [], imagens: [], barras: [], preenchidos: [] };
    });

    mapa.segmentos.forEach(function (s) {
      var i = donoDe(s);
      if (i === null || i === undefined) return;
      porParte[i].segmentos.push(s);
    });
    mapa.imagens.forEach(function (im) {
      var i = donoDe(im);
      if (i === null || i === undefined) return;
      porParte[i].imagens.push(im);
    });
    mapa.barras.forEach(function (b) {
      var i = donoDe(b);
      if (i === null || i === undefined) return;
      porParte[i].barras.push(b);
    });
    mapa.preenchidos.forEach(function (p) {
      var i = donoDe(p);
      if (i === null || i === undefined) return;
      porParte[i].preenchidos.push(p);
    });

    partes.forEach(function (parte, i) {
      parte.mapa = {
        altura: mapa.altura,
        largura: mapa.largura,
        segmentos: porParte[i].segmentos,
        imagens: porParte[i].imagens,
        barras: porParte[i].barras,
        preenchidos: porParte[i].preenchidos,
        contornos: [parte.moldura]
      };
    });
    return partes;
  }

  /* ── extração completa ─────────────────────────────────────────────────── */

  /*
   * Parte que NÃO precisa de canvas: a estrutura de texto da etiqueta.
   * Fica separada para poder ser testada no Node (e para o motor não
   * depender de imagem para ler um campo).
   */
  function extrairEstrutura(mapa) {
    var moldura = acharMoldura(mapa);
    var faixas = acharFaixas(mapa);
    var interpret = interpretarSegmentos(mapa.segmentos);
    var campos = interpret.campos;
    var fixos = interpret.fixos;

    /* A chave de acesso da DACE é um número de 44 dígitos sozinho. */
    var chaveDce = '';
    mapa.segmentos.forEach(function (l) {
      var m = /\b(\d{44})\b/.exec(l.texto);
      if (m && !chaveDce) chaveDce = m[1];
    });

    /* Só o que está DENTRO da moldura é etiqueta de postagem. */
    function dentroDaMoldura(x, y) {
      if (!moldura) return true;
      return x >= moldura.x0 - 2 && x <= moldura.x1 + 2 &&
             y >= moldura.y0 - 2 && y <= moldura.y1 + 2;
    }

    /* Onde começam os blocos: a faixa "DESTINATÁRIO", o texto "REMETENTE:"
       e a faixa "ENTREGA NO VIZINHO". */
    function marcaDe(texto) {
      var i;
      for (i = 0; i < faixas.length; i++) {
        if (chave(faixas[i].texto).indexOf(chave(texto)) >= 0) {
          return { y: faixas[i].y0, yFim: faixas[i].y1, tipo: 'faixa' };
        }
      }
      for (i = 0; i < mapa.segmentos.length; i++) {
        if (chave(mapa.segmentos[i].texto) === chave(texto)) {
          return { y: mapa.segmentos[i].y, yFim: mapa.segmentos[i].y, tipo: 'texto' };
        }
      }
      return null;
    }

    var marcaDest = marcaDe('DESTINATARIO');
    var marcaRem = marcaDe('REMETENTE');
    var marcaEnt = marcaDe('ENTREGANOVIZINHO');

    /* Linhas de um bloco: entre duas marcas, dentro da moldura e fora de
       qualquer código. */
    function linhasDoBloco(de, ate) {
      var saida = [];
      mapa.segmentos.forEach(function (l) {
        if (de !== null && l.y < de) return;
        if (ate !== null && l.y > ate) return;
        if (!dentroDaMoldura(l.x0, l.y)) return;
        if (l.rotulos && l.rotulos.length) return;   /* é um rótulo, não conteúdo */
        var temCodigo = false;
        mapa.imagens.concat(mapa.barras).forEach(function (c) {
          if (l.x1 > c.x0 - 1 && l.x0 < c.x1 + 1 && l.y > c.y0 - 1 && l.y < c.y1 + 1) {
            temCodigo = true;
          }
        });
        if (!temCodigo && l.texto) {
          saida.push({ texto: l.texto, x: l.x0, y: l.y, larg: l.x1 - l.x0, tam: l.tam });
        }
      });
      return saida;
    }

    var destinoLinhas = marcaDest
      ? linhasDoBloco(marcaDest.yFim, marcaRem ? marcaRem.y : null) : [];
    var remetenteLinhas = marcaRem
      ? linhasDoBloco(marcaRem.y, marcaEnt ? marcaEnt.y0 : null) : [];

    return {
      moldura: moldura,
      faixas: faixas,
      interpret: interpret,
      campos: campos,
      fixos: fixos,
      chaveDce: chaveDce,
      marcas: { destinatario: marcaDest, remetente: marcaRem, entrega: marcaEnt },
      destinoLinhas: destinoLinhas,
      remetenteLinhas: remetenteLinhas
    };
  }

  /* Monta os dados de UMA etiqueta a partir da sua parte (moldura + faixa). */
  function montarDados(parte, candidatos) {
    var est = extrairEstrutura(parte.mapa);
    var moldura = parte.moldura;
    var campos = est.campos;
    var fixos = est.fixos;

    /* Os campos são um mapa PLANO: a chave é "dace.num", "postal.contrato"
       etc. (o mesmo nome que o rótulo usa). Ler como campos.dace.num
       devolvia undefined — e era o que zerava a etiqueta inteira. */
    function campo(nome) { return campos[nome] || ''; }
    function fixo(nome) { return fixos[nome] || ''; }

    var Z = global.ZXing;
    var codigos = [];
    var imagens = [];

    candidatos.forEach(function (c) {
      var r = c.regiao;
      var larg = r.x1 - r.x0, alt = r.y1 - r.y0;
      var d = c.decodificado;

      if (d && d.texto) {
        var tipo = 'barras1d';
        if (String(d.formato) === String(Z.BarcodeFormat.QR_CODE)) tipo = 'qr';
        else if (String(d.formato) === String(Z.BarcodeFormat.DATA_MATRIX)) tipo = 'datamatrix';
        else if (String(d.formato) === String(Z.BarcodeFormat.PDF_417)) tipo = 'pdf417';
        codigos.push({ tipo: tipo, valor: d.texto, formato: d.formato, regiao: r, canvas: c.canvas });
        return;
      }
      /* Não decodificou. Se a região tem muitas bordas, é um símbolo 2D
         (o dos Correios) e vai COPIADO. Senão, é imagem (logo). */
      if (c.densidade >= 6 && larg > 8 && alt > 8) {
        codigos.push({ tipo: 'matriz2d', valor: null, regiao: r, canvas: c.canvas });
      } else {
        imagens.push({ regiao: r, canvas: c.canvas, largura: larg, altura: alt });
      }
    });

    /* O símbolo 2D é o maior quadrado de alta densidade DENTRO da etiqueta. */
    function dentro(r) {
      if (!moldura) return true;
      return r.x0 >= moldura.x0 - 2 && r.x1 <= moldura.x1 + 2 &&
             r.y0 >= moldura.y0 - 2 && r.y1 <= moldura.y1 + 2;
    }
    var simbolo2d = null;
    codigos.forEach(function (cd) {
      if (cd.tipo !== 'matriz2d' || !dentro(cd.regiao)) return;
      if (!simbolo2d || area(cd.regiao) > area(simbolo2d.regiao)) simbolo2d = cd;
    });
    codigos = codigos.filter(function (cd) { return cd !== simbolo2d; });

    /* O QR é o único quadrado que decodifica (e fica na DACE). */
    var qr = null;
    codigos.forEach(function (cd) {
      if (cd.tipo === 'qr' && !qr) qr = cd;
    });

    /*
     * A CHAVE DE ACESSO também vem no CÓDIGO DE BARRAS da DACE (o
     * "CHAVE DE ACESSO D-E") e dentro do QR (a URL da chave). Quando a
     * etiqueta chega DESENHADA, não há texto nenhum — é do código que
     * a chave sai, e é ela que dá o valor fiscal da etiqueta.
     *
     * A chave são 44 dígitos CONSECUTIVOS: no QR eles estão dentro da
     * URL ("...qrcode?chDCe=<44 dígitos>&tpAmb=1"), então não dá para
     * contar os dígitos todos — é preciso achar a sequência.
     *
     * Este recurso é SÓ do modo retrato: numa etiqueta COM texto, a
     * chave vem do texto, e se ela não estiver lá é porque a folha não
     * tem DACE — não se pode inventar uma a partir do QR (aí a etiqueta
     * de postagem perderia a reserva de ficar sem chave).
     */
    var chaveDoCodigo = '';
    if (parte.retrato) {
      codigos.concat(simbolo2d ? [simbolo2d] : []).forEach(function (cd) {
        if (!cd || !cd.valor || chaveDoCodigo) return;
        var achado = /(\d{44})/.exec(String(cd.valor));
        if (achado) chaveDoCodigo = achado[1];
      });
    }

    /* Os códigos 1D: o de rastreio e o do CEP (8 dígitos). */
    var barras1d = codigos.filter(function (cd) { return cd.tipo === 'barras1d'; });
    var rastreio = null, cep = null;
    barras1d.forEach(function (cd) {
      var soDigitos = String(cd.valor).replace(/\D/g, '');
      if (soDigitos.length === 8 && /^\d{8}$/.test(soDigitos)) { if (!cep) cep = cd; return; }
      if (!rastreio) rastreio = cd;
    });

    /* Logo do cliente: a imagem mais perto do canto da etiqueta. */
    var dentroImgs = imagens.filter(function (im) { return dentro(im.regiao); });
    var logo = null, logoCorreios = null;
    if (dentroImgs.length) {
      var melhorDist = Infinity;
      dentroImgs.forEach(function (im) {
        var d2 = (im.regiao.x0 - (moldura ? moldura.x0 : 0)) +
                 (im.regiao.y0 - (moldura ? moldura.y0 : 0));
        if (d2 < melhorDist) { melhorDist = d2; logo = im; }
      });
      var largos = dentroImgs.filter(function (im) {
        return im !== logo && im.altura > 0 && im.largura / im.altura > 2.2;
      });
      largos.sort(function (a, b) { return (b.largura * b.altura) - (a.largura * a.altura); });
      if (largos.length) logoCorreios = largos[0];
    }

    return {
      moldura: moldura,
      dace: {
        num: campo('dace.num') || '',
        serie: campo('dace.serie') || '',
        emissao: campo('dace.emissao') || '',
        protocolo: campo('dace.protocolo') || '',
        modalidade: campo('dace.modalidade') || '',
        remetenteCnpj: campo('dace.remetenteCnpj') || '',
        remetenteNome: campo('dace.remetenteNome') || '',
        remetenteCidade: campo('dace.remetenteCidade') || '',
        remetenteEndereco: campo('dace.remetenteEndereco') || '',
        destinatarioCpf: campo('dace.destinatarioCpf') || '',
        destinatarioNome: campo('dace.destinatarioNome') || '',
        destinatarioCidade: campo('dace.destinatarioCidade') || '',
        destinatarioEndereco: campo('dace.destinatarioEndereco') || '',
        transportadoraCnpj: campo('dace.transportadoraCnpj') || '',
        transportadoraNome: campo('dace.transportadoraNome') || '',
        chave: est.chaveDce || chaveDoCodigo
      },
      postal: {
        nf: campo('postal.nf') || '',
        pedido: campo('postal.pedido') || '',
        contrato: campo('postal.contrato') || '',
        servico: fixo('postal.servico') || '',
        vd: fixo('postal.vd') || '',
        recebedor: campo('postal.recebedor') || '',
        assinatura: campo('postal.assinatura') || '',
        documento: campo('postal.documento') || '',
        obs: campo('postal.obs') || '',
        entrega: fixo('postal.entrega') || '',
        naoAutorizada: fixo('postal.naoAutorizada') || '',
        destinoLinhas: est.destinoLinhas,
        remetenteLinhas: est.remetenteLinhas
      },
      codigos: {
        simbolo2d: simbolo2d,
        qr: qr,
        rastreio: rastreio,
        cep: cep
      },
      imagens: { logo: logo, logoCorreios: logoCorreios },
      /* A etiqueta veio só desenhada: ela é reproduzida, não remontada. */
      retrato: parte.retrato || null
    };
  }

  /*
   * Extrai as etiquetas da folha. Uma folha pode ter MAIS DE UMA: cada uma
   * vira uma página da etiqueta nova (100×150 mm).
   */
  function extrairEtiquetas(page, pdfjs, opcoes) {
    opcoes = opcoes || {};
    return analisarPagina(page, pdfjs).then(function (mapa) {
      var partes = separarEtiquetas(mapa);

      /* Candidatos a código: barras e imagens de cada etiqueta (o QR fiscal
         fica no painel da DACE, ao lado da etiqueta). */
      var candidatos = [];
      partes.forEach(function (parte, i) {
        parte.mapa.barras.forEach(function (b) {
          candidatos.push({ origem: 'vetor', regiao: b, parte: i });
        });
        parte.mapa.imagens.forEach(function (im) {
          candidatos.push({ origem: 'imagem', regiao: im, parte: i });
        });
      });

      /* Classifica um a um (sequencial: o zxing é pesado e a ordem mantém o
         resultado estável). */
      function classificar(i) {
        if (i >= candidatos.length) return Promise.resolve();
        var c = candidatos[i];
        return renderRegiao(page, c.regiao, DPI_CODIGO).then(function (canvas) {
          return decodificarCanvas(canvas, formatosZXing()).then(function (res) {
            c.decodificado = res;
            c.canvas = canvas;
            c.densidade = densidadeDeBordas(canvas);
            return classificar(i + 1);
          });
        });
      }

      /*
       * A ETIQUETA RETRATO: a caixa da folha não tem uma linha de texto
       * (o desenho veio pronto, em vetor). Aí não há o que ler: a
       * etiqueta é reproduzida, do tamanho dela.
       */
      function renderRetratos() {
        var alvos = [];
        partes.forEach(function (parte, i) {
          if (!parte.moldura) return;
          if (parte.mapa.segmentos.length) return;            /* tem texto */
          if (!parte.mapa.imagens.length && !parte.mapa.barras.length) return;
          alvos.push(i);
        });
        if (!alvos.length) return Promise.resolve();
        var dpi = opcoes.dpi || 203;
        return alvos.reduce(function (p, i) {
          return p.then(function () {
            return renderRegiao(page, partes[i].moldura, dpi).then(function (canvas) {
              var r = partes[i].moldura;
              partes[i].retrato = {
                canvas: canvas,
                regiao: r,
                largMm: (r.x1 - r.x0) * PT_MM,
                altMm: (r.y1 - r.y0) * PT_MM
              };
            });
          });
        }, Promise.resolve());
      }

      return classificar(0).then(renderRetratos).then(function () {
        var dados = partes.map(function (parte, i) {
          var meus = candidatos.filter(function (c) { return c.parte === i; });
          return montarDados(parte, meus);
        });

        /*
         * A DACE AO LADO, RECONHECIDA PELA POSIÇÃO.
         *
         * Na folha normal dos Correios, o painel da DACE é texto (o
         * título "DACE RESUMIDA" é o que o acha). Mas há etiqueta que
         * chega com tudo desenhado — e aí a DACE é uma CAIXA ao lado da
         * caixa da postagem, na mesma altura. É essa caixa que é a DACE,
         * e ela vira a etiqueta seguinte (do tipo 'dace').
         */
        for (var i = 0; i < dados.length; i++) {
          for (var j = 0; j < dados.length; j++) {
            if (i === j || dados[j].tipoDace) continue;
            var a = partes[i].moldura, b = partes[j].moldura;
            if (!a || !b) continue;
            /* mesma faixa vertical, e a de j à direita da de i */
            if (Math.abs(a.y0 - b.y0) > 12 || Math.abs(a.y1 - b.y1) > 12) continue;
            if (b.x0 < a.x1 - 4) continue;
            if (b.x0 - a.x1 > 80) continue;
            /* e tem que ser a DACE mesmo: o QR ou a chave de acesso */
            if (!dados[j].dace.chave && !dados[j].codigos.qr) continue;
            dados[j].tipoDace = true;
            dados[j].donoDace = i;
            break;
          }
        }

        /* A DACE é do EMBARQUE: se uma etiqueta ficou sem DACE (folha com
           cópias e um painel só), ela herda da etiqueta que tem. */
        var comDace = dados.filter(function (d) { return d.dace.chave || d.dace.num; });
        if (comDace.length && comDace.length < dados.length) {
          var fonte = comDace[0];
          dados.forEach(function (d) {
            if (d.dace.chave || d.dace.num) return;
            d.dace = fonte.dace;
            if (!d.codigos.qr && fonte.codigos.qr) d.codigos.qr = fonte.codigos.qr;
          });
        }
        return dados;
      });
    });
  }

  /* Compatibilidade: a primeira etiqueta da folha. */
  function extrair(page, pdfjs) {
    return extrairEtiquetas(page, pdfjs).then(function (lista) {
      return lista[0] || null;
    });
  }

  function area(r) {
    return Math.abs((r.x1 - r.x0) * (r.y1 - r.y0));
  }

  /* ── montagem do modelo (o "molde" da etiqueta) ─────────────────────────── */

  function montarModelo(dados) {
    var d = dados.dace, p = dados.postal, c = dados.codigos;

    /*
     * A etiqueta RETRATO: veio só desenhada, então não há texto para
     * remontar. O modelo carrega a imagem da etiqueta — é ela que vai
     * para o PDF e para o ZPL, do tamanho que tinha no papel.
     */
    if (dados.retrato) {
      return {
        retrato: dados.retrato,
        dace: d,
        postal: p,
        codigos: c,
        destino: [],
        remetente: [],
        cabecalho: [],
        rastreioTexto: c && c.rastreio && c.rastreio.valor
          ? String(c.rastreio.valor).replace(/\s+/g, '') : '',
        entrega: '',
        naoAutorizada: ''
      };
    }

    /* O endereço do destinatário: as linhas do painel dos Correios são a
       verdade (têm nome, logradouro, bairro e CEP); a DACE confirma. */
    var destino = p.destinoLinhas.map(function (l) { return l.texto; });
    if (!destino.length && d.destinatarioNome) {
      destino = [d.destinatarioNome, d.destinatarioEndereco, d.destinatarioCidade]
        .filter(function (x) { return !!x; });
    }
    var remetente = p.remetenteLinhas.map(function (l) { return l.texto; });
    if (!remetente.length && d.remetenteNome) {
      remetente = [d.remetenteNome, d.remetenteEndereco, d.remetenteCidade]
        .filter(function (x) { return !!x; });
    }

    /* O rastreio vem do código de barras (fonte que não erra); o texto
       "AP 869 914 923 BR" é só a forma bonita dele. */
    var rastreioTexto = '';
    if (c.rastreio && c.rastreio.valor) {
      var v = String(c.rastreio.valor).replace(/\s+/g, '');
      /* O formato dos Correios é AP 869 914 923 BR (2 + 9 dígitos + 2). */
      var mr = /^([A-Za-z]{2})(\d{3})(\d{3})(\d{3})([A-Za-z]{2})$/.exec(v);
      rastreioTexto = mr
        ? (mr[1] + ' ' + mr[2] + ' ' + mr[3] + ' ' + mr[4] + ' ' + mr[5])
        : v;
    }

    var cabecalho = [];
    if (d.num || d.serie) {
      cabecalho.push('DACE Nº ' + (d.num || '—') + '   SÉRIE ' + (d.serie || '—'));
    }
    if (p.contrato) cabecalho.push('Contrato: ' + p.contrato);
    if (p.servico) cabecalho.push(p.servico);
    var nfPed = [];
    if (p.nf) nfPed.push('NF.: ' + p.nf);
    if (p.pedido) nfPed.push('Pedido: ' + p.pedido);
    if (nfPed.length) cabecalho.push(nfPed.join('   '));

    return {
      dace: d,
      postal: p,
      codigos: c,
      destino: destino,
      remetente: remetente,
      cabecalho: cabecalho,
      rastreioTexto: rastreioTexto,
      entrega: p.entrega,
      naoAutorizada: p.naoAutorizada
    };
  }

  /* ── renderização (jsPDF) ──────────────────────────────────────────────── */

  function gerarBarras(texto) {
    var canvas = global.document.createElement('canvas');
    global.JsBarcode(canvas, String(texto), {
      format: 'CODE128',
      width: 2,
      height: 70,
      displayValue: false,
      margin: 0,
      background: '#ffffff',
      lineColor: '#000000'
    });
    return canvas;
  }

  /*
   * Desenha o QR num canvas NOVO, a partir da matriz de módulos que a
   * biblioteca monta. Desenhar direto na matriz (em vez de pegar o canvas
   * que a biblioteca cria no DOM) tem duas vantagens: o desenho sai com as
   * dimensões exatas pedidas e não depende de a biblioteca escolher a
   * variante "canvas" — o qrcode.min.js usa tabela ou SVG quando o
   * navegador não expõe CanvasRenderingContext2D, e aí não haveria canvas
   * nenhum para o jsPDF.
   */
  function gerarQr(texto) {
    return montarQr(texto).canvas;
  }

  /*
   * Monta o QR e devolve o canvas E o número de módulos — o ZPL usa a
   * contagem para escolher a ampliação do código nativo da impressora.
   */
  function montarQr(texto) {
    var div = global.document.createElement('div');
    var qr = new global.QRCode(div, {
      text: String(texto), width: 600, height: 600,
      colorDark: '#000000', colorLight: '#ffffff'
    });

    var modulos = qr && qr._oQRCode;
    if (!modulos || typeof modulos.getModuleCount !== 'function') {
      /* Sem a matriz: usa o desenho que a biblioteca deixou no DOM. */
      var pronto = div.querySelector('canvas') || div.querySelector('img');
      if (!pronto) throw erro('Não foi possível gerar o QR Code.');
      return { canvas: pronto, modulos: 0 };
    }

    var n = modulos.getModuleCount();
    /* A ZONA DE SILÊNCIO (4 módulos brancos em volta) é obrigatória: sem
       ela o ZXing — e a impressora — não acham o código. O QR é desenhado
       com a margem já embutida no canvas, então quem usa o canvas (o PDF e
       o ZPL) sai com o Padrão certinho. */
    var margem = 4;
    var tam = 600;
    var passo = Math.max(1, Math.floor(tam / (n + margem * 2)));
    var lado = passo * (n + margem * 2);
    var canvas = global.document.createElement('canvas');
    canvas.width = lado;
    canvas.height = lado;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, lado, lado);
    ctx.fillStyle = '#000000';
    for (var i = 0; i < n; i++) {
      for (var j = 0; j < n; j++) {
        if (modulos.isDark(i, j)) {
          ctx.fillRect((j + margem) * passo, (i + margem) * passo, passo, passo);
        }
      }
    }
    return { canvas: canvas, modulos: n };
  }

  /*
   * Desenha a etiqueta. Devolve {doc, auditoria}.
   * A auditoria diz o que foi gerado (para a validação e para a tela).
   */
  /*
   * ══ A MEDIÇÃO DA ETIQUETA ══════════════════════════════════════════
   *
   * O PDF e o ZPL precisam ocupar a MESMA folha, com o conteúdo no
   * MESMO lugar: quem imprime na Zebra compara os dois, e uma etiqueta
   * que no PDF acaba em 130 mm e no ZPL em 110 mm é uma etiqueta
   * "pequena" — foi exatamente esse o defeito relatado na Zebra.
   *
   * Por isso a medição mora aqui, uma vez só, e os dois formatos usam
   * o resultado. Mudou a etiqueta, mudou nos dois.
   *
   *   opcoes.comChave    false quando a chave e o QR vão para a etiqueta
   *                      da DACE (aí sobra espaço e ele é aproveitado)
   *   opcoes.tamQr       tamanho do QR, em mm (o PDF e o ZPL têm o seu)
   *   opcoes.larguraDe   mede o texto (o PDF tem o jsPDF; o ZPL estima)
   */
  function medirPostagem(modelo, opcoes) {
    opcoes = opcoes || {};
    var comChave = opcoes.comChave !== false;
    var tamQr = opcoes.tamQr || 17.5;
    var destino = modelo.destino || [];
    var remetente = modelo.remetente || [];

    /* O corpo do texto: encolhe até caber na largura (o texto cortado
       pela térmica é texto perdido). */
    function ajustarCorpo(linhas, larg, tamMax, tamMin) {
      if (!linhas.length || !opcoes.larguraDe) return tamMax;
      var tam = tamMax;
      while (tam >= tamMin) {
        var cabe = true;
        for (var i = 0; i < linhas.length; i++) {
          if (opcoes.larguraDe(linhas[i], tam) > larg) { cabe = false; break; }
        }
        if (cabe) return tam;
        tam -= 0.25;
      }
      return tamMin;
    }
    var tamDestino = ajustarCorpo(destino, LARG_UTIL, 8.6, 5.8);
    var tamRemetente = ajustarCorpo(remetente, LARG_UTIL, 7.6, 5.6);

    var ALT_FAIXA = 4.6;
    var LEAD = 3.6;
    var hCabecalho = Math.max(14.5, (modelo.cabecalho || []).length * 3.2 + 3.0);
    var hSimbolo = 24.0;
    var hDestino = ALT_FAIXA + 0.9 + destino.length * LEAD + (modelo.codigos.cep ? 8.6 : 0) + 1.0;
    var hRemetente = ALT_FAIXA + 0.9 + remetente.length * LEAD + 1.0;
    var hFaixas = 0;
    if (modelo.entrega) hFaixas += ALT_FAIXA;
    if (modelo.naoAutorizada) hFaixas += 4.6;
    if (hFaixas) hFaixas += 1.2;   /* respiro antes do QR */

    /* Recebedor / Assinatura / Documento: um por linha. */
    var linhasAss = [];
    if (modelo.postal.recebedor) linhasAss.push(['Recebedor: ', modelo.postal.recebedor]);
    if (modelo.postal.assinatura) linhasAss.push(['Assinatura: ', modelo.postal.assinatura]);
    if (modelo.postal.documento) linhasAss.push(['Documento: ', modelo.postal.documento]);
    var hAssinatura = linhasAss.length ? (1.4 + linhasAss.length * 2.9) : 0;

    /* A chave e o QR podem ficar numa etiqueta SEPARADA (a DACE). */
    var hChave = (comChave && modelo.dace.chave) ? (tamQr + 2.0) : 0;

    var disponivel = H_MM - 2 * MARG;
    var total = hCabecalho + hSimbolo + hDestino + hRemetente + hFaixas + hChave + hAssinatura;

    /* ── ajuste: primeiro encolhe o texto, depois encolhe os símbolos ── */
    if (total > disponivel) {
      var sobra = total - disponivel;
      var flexiveis = (destino.length + remetente.length) * LEAD;
      if (flexiveis > 0) {
        var reducao = Math.min(sobra, flexiveis * 0.45);
        var fator = 1 - (reducao / flexiveis);
        LEAD = LEAD * fator;
        hDestino = ALT_FAIXA + 0.9 + destino.length * LEAD + (modelo.codigos.cep ? 8.6 : 0) + 1.0;
        hRemetente = ALT_FAIXA + 0.9 + remetente.length * LEAD + 1.0;
        total = hCabecalho + hSimbolo + hDestino + hRemetente + hFaixas + hChave + hAssinatura;
      }
    }
    if (total > disponivel) {
      var excesso = total - disponivel;
      var encolhivel = hSimbolo + hChave * 0.55;
      var k = Math.max(0.55, 1 - excesso / encolhivel);
      hSimbolo = hSimbolo * k;
      hChave = hChave * (1 - (1 - k) * 0.55);
      total = hCabecalho + hSimbolo + hDestino + hRemetente + hFaixas + hChave + hAssinatura;
    }

    /*
     * Sem a chave (ela foi para a etiqueta da DACE) sobra espaço no fim
     * da etiqueta. Um buraco no rodapé parece defeito — e o espaço
     * existe, então ele é aproveitado: o símbolo 2D cresce, as barras
     * crescem com ele e o texto ganha corpo.
     */
    if (!comChave && total < disponivel - 2) {
      var sobra2 = disponivel - total;
      /* O símbolo 2D cresce até 12 mm a mais (nele é que o olho vai). */
      var extraSimbolo = Math.min(12, sobra2 * 0.55);
      hSimbolo += extraSimbolo;
      sobra2 -= extraSimbolo;
      /* O que sobra vai para o espaçamento das linhas do endereço: o texto
         fica com mais respiro, sem esticar a etiqueta. */
      if (sobra2 > 1 && (destino.length + remetente.length) > 0) {
        var linhasTxt = destino.length + remetente.length;
        var extraLead = Math.min(1.6, sobra2 / linhasTxt);
        LEAD += extraLead;
        hDestino = ALT_FAIXA + 0.9 + destino.length * LEAD + (modelo.codigos.cep ? 8.6 : 0) + 1.0;
        hRemetente = ALT_FAIXA + 0.9 + remetente.length * LEAD + 1.0;
      }
      total = hCabecalho + hSimbolo + hDestino + hRemetente + hFaixas + hChave + hAssinatura;
    }

    return {
      ALT_FAIXA: ALT_FAIXA, LEAD: LEAD, comChave: comChave, tamQr: tamQr,
      destino: destino, remetente: remetente, linhasAss: linhasAss,
      tamDestino: tamDestino, tamRemetente: tamRemetente,
      hCabecalho: hCabecalho, hSimbolo: hSimbolo, hDestino: hDestino,
      hRemetente: hRemetente, hFaixas: hFaixas, hChave: hChave,
      hAssinatura: hAssinatura, disponivel: disponivel, total: total
    };
  }

  /*
   * ══ O CABEÇALHO DO ZPL ════════════════════════════════════════════
   *
   * A ZD220 é 203 dpi e fala ZPL II — a linguagem NATIVA dela. É o ZPL
   * que garante a etiqueta do tamanho certo e no ângulo certo: ele diz
   * exatamente onde cada coisa é desenhada, em PONTOS, sem que ninguém
   * precise adivinhar a escala (o que acontecia com o PDF, aberto no
   * Zebra Designer: a etiqueta saía pequena e deitada).
   *
   * Por isso cada comando que muda o resultado está aqui, explícito:
   *
   *   ^CI28  UTF-8 (os acentos do endereço)
   *   ^PW    largura de impressão, em pontos
   *   ^LL    comprimento da etiqueta, em pontos
   *   ^LH0,0 a origem (0,0) da etiqueta é o canto superior esquerdo
   *   ^LS0   sem deslocamento
   *   ^PO    orientação: ^PON normal, ^POI invertida (180°)
   *   ^PQ1   uma cópia
   *   ^PR    velocidade (4 ips = 102 mm/s, o padrão da ZD220)
   *   ^MD    escurecimento
   *   ^CF0   fonte padrão escalável
   *
   * A mídia NÃO é forçada: a impressora usa o sensor de furo (ou de
   * marca preta) que ela já tem. O antigo "^M N" não é um comando do
   * ZPL II — a impressora simplesmente o ignorava.
   */
  function cabecalhoZpl(L, dots, opcoes) {
    opcoes = opcoes || {};
    L.push('^XA');
    L.push('^CI28');
    L.push('^PW' + dots(W_MM));
    L.push('^LL' + dots(H_MM));
    L.push('^LH0,0');
    L.push('^LS0');
    L.push(opcoes.inverter ? '^POI' : '^PON');
    L.push('^PQ1');
    L.push('^PR' + (opcoes.velocidade || 4));
    L.push('^MD' + (opcoes.escuridao || 10));
    L.push('^CF0,30');
    if (opcoes.midia === 'continua') L.push('^MN');
    else if (opcoes.midia === 'marca') L.push('^MM');
  }

  /*
   * O TAMANHO DO RETRATO NA FOLHA: a etiqueta entra no tamanho que ela
   * tinha no papel (99 mm de largura, no caso das etiquetas do
   * transportador). Se não couber na folha de 100 mm, ela é encolhida
   * mantendo a proporção — o que nunca deve acontecer, porque a
   * proportion original é a do papel.
   */
  function tamanhoRetrato(modelo) {
    var r = modelo.retrato;
    var larg = r.largMm, alt = r.altMm;
    var maxLarg = W_MM - 2 * MARG_RETRATO;
    var maxAlt = H_MM - 2 * MARG_RETRATO;
    if (larg > maxLarg) { alt = alt * maxLarg / larg; larg = maxLarg; }
    if (alt > maxAlt) { larg = larg * maxAlt / alt; alt = maxAlt; }
    return { larg: larg, alt: alt };
  }

  /* Desenha a etiqueta reproduzida (o caso "veio desenhada"). */
  function desenharRetrato(doc, modelo, indice) {
    if (indice > 0) doc.addPage([W_MM, H_MM], 'portrait');
    var t = tamanhoRetrato(modelo);
    doc.addImage(modelo.retrato.canvas.toDataURL('image/png'), 'PNG',
                 MARG_RETRATO, MARG_RETRATO, t.larg, t.alt);
    return {
      auditoria: {
        blocos: [{ tipo: 'retrato', largura: t.larg, altura: t.alt }],
        gerados: [],
        alturaUsada: t.alt,
        alturaDisponivel: H_MM - 2 * MARG,
        cabe: true,
        retrato: true
      }
    };
  }

  function desenhar(doc, modelo, opcoes, indice) {
    /* A etiqueta veio desenhada: ela é reproduzida, não remontada. */
    if (modelo && modelo.retrato) return desenharRetrato(doc, modelo, indice);
    /* `opcoes.gerarBarras` e `opcoes.gerarQr` existem para o teste rodar no
       Node (lá não há canvas): o motor de produção usa os de verdade.
       `indice` é a página: 0 é a primeira (o jsPDF já tem uma), as outras
       entram com addPage — uma folha com DUAS etiquetas vira um PDF de
       DUAS páginas, cada uma com 100×150 mm. */
    opcoes = opcoes || {};
    if (indice > 0) doc.addPage([W_MM, H_MM], 'portrait');
    var mkBarras = opcoes.gerarBarras || gerarBarras;
    var mkQr = opcoes.gerarQr || gerarQr;
    var W = W_MM, H = H_MM, M = MARG;
    var util = LARG_UTIL;
    doc.setProperties({
      title: 'Etiqueta de postagem 100x150mm ZD220',
      creator: 'Vooalto — Etiqueta de Postagem'
    });

    /* O jsPDF já conta o Y DE CIMA PARA BAIXO (o zero é a borda de cima da
       página). O desenho da etiqueta também é de cima para baixo — então Y
       é a identidade. ( inverter aqui saía com a etiqueta de cabeça para
       baixo: o cabeçalho embaixo e o destinatário em cima. ) */
    function Y(mmTop) { return mmTop; }
    /* O `text` do jsPDF escreve na LINHA DE BASE: o Y dado é onde a letra
       APOIA, não onde a linha começa. Sem esta correção a primeira linha de
       cada bloco subia por cima da faixa preta (o nome do destinatário
       ficava metade dentro da faixa "DESTINATÁRIO"). */
    function txt(x, mmTop, s, tam, estilo, align) {
      doc.setFont('helvetica', estilo || 'normal');
      doc.setFontSize(tam);
      doc.setTextColor(0, 0, 0);
      /* 1 pt = 0,3528 mm; a caixa alta do helvetica é ~0,72 do corpo. */
      var subida = tam * PT_MM * 0.72;
      doc.text(String(s == null ? '' : s), x, Y(mmTop) + subida, { align: align || 'left' });
    }
    function caixa(x, mmTop, larg, alt) {
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.3);
      doc.rect(x, Y(mmTop), larg, alt);
    }
    function faixa(x, mmTop, larg, alt, texto, tam) {
      doc.setFillColor(0, 0, 0);
      doc.rect(x, Y(mmTop), larg, alt, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(tam || 7);
      doc.text(String(texto), x + 1.2, Y(mmTop) + alt - 1.5);
      doc.setTextColor(0, 0, 0);
    }
    function img(canvas, x, mmTop, larg, alt) {
      doc.addImage(canvas.toDataURL('image/png'), 'PNG', x, Y(mmTop), larg, alt);
    }
    /* O `getTextWidth` do jsPDF já devolve a largura NA UNIDADE DO DOC
       (aqui, milímetros). Multiplicar de novo por PT_MM inflava a medida
       em ~2,8x: o corpo do texto encolhia sem necessidade e a linha de
       assinatura era cortada antes da hora. */
    function larguraDe(s, tam, estilo) {
      doc.setFont('helvetica', estilo || 'normal');
      doc.setFontSize(tam);
      return doc.getTextWidth(String(s == null ? '' : s));
    }

    /*
     * As alturas dos blocos: vêm da MEDIÇÃO COMPARTILHADA, a mesma que
     * o ZPL usa. É o que garante que a etiqueta da Zebra saia igual à
     * do PDF — no mesmo lugar e ocupando a mesma altura.
     */
    var med = medirPostagem(modelo, {
      comChave: opcoes.comChave !== false,
      tamQr: 17.5,
      larguraDe: larguraDe
    });
    var destino = med.destino;
    var remetente = med.remetente;
    var tamDestino = med.tamDestino;
    var tamRemetente = med.tamRemetente;
    var ALT_FAIXA = med.ALT_FAIXA;
    var LEAD = med.LEAD;
    var hCabecalho = med.hCabecalho;
    var hSimbolo = med.hSimbolo;
    var hCodigos = hSimbolo;
    var hDestino = med.hDestino;
    var hRemetente = med.hRemetente;
    var hFaixas = med.hFaixas;
    var comChave = med.comChave;
    var hChave = med.hChave;
    var linhasAss = med.linhasAss;
    var hAssinatura = med.hAssinatura;
    var disponivel = med.disponivel;
    var total = med.total;

    /* ── desenho, de cima para baixo ── */
    var y = M;
    var auditoria = { blocos: [], gerados: [] };

    /* 1 · cabeçalho: logo à esquerda, dados à direita */
    var logo = modelo.imagens && modelo.imagens.logo;
    var logoAlt = 13.0, logoLarg = 13.0;
    if (logo) {
      var rr = logo.regiao;
      var prop = (rr.x1 - rr.x0) / (rr.y1 - rr.y0);
      if (prop >= 1) logoLarg = Math.min(26, logoAlt * prop);
      else logoAlt = Math.min(logoAlt, logoLarg / prop);
      img(logo.canvas, M, y, logoLarg, logoAlt);
    }
    var tx = M + logoLarg + 2.6;
    var ty = y + 0.4;
    modelo.cabecalho.forEach(function (linha) {
      txt(tx, ty, linha, 7.2, linha.indexOf('DACE') === 0 ? 'bold' : 'normal');
      ty += 3.2;
    });
    y += hCabecalho;

    /* 2 · códigos: símbolo 2D à esquerda, rastreio + Code 128 à direita */
    if (modelo.codigos.simbolo2d && modelo.codigos.simbolo2d.canvas) {
      var s2 = modelo.codigos.simbolo2d;
      img(s2.canvas, M, y, hSimbolo, hSimbolo);
    }
    var cx = M + hSimbolo + 3.0;
    var cw = W - M - cx;
    if (modelo.rastreioTexto) {
      txt(cx, y + 1.0, modelo.rastreioTexto, 9.5, 'bold');
    }
    if (modelo.postal.vd) {
      txt(W - M, y + 1.0, modelo.postal.vd, 8.5, 'bold', 'right');
    }
    if (modelo.codigos.rastreio && modelo.codigos.rastreio.valor) {
      var bc = mkBarras(modelo.codigos.rastreio.valor);
      /* A barra cresce com o símbolo: a etiqueta fica equilibrada. */
      var altBarras = 9.0 + Math.max(0, (hSimbolo - 24.0) * 0.35);
      var propBarras = bc.width / bc.height;
      var largBarras = altBarras * propBarras;
      if (largBarras > cw) {
        largBarras = cw;
        altBarras = largBarras / propBarras;
      }
      img(bc, cx, y + 3.4, largBarras, altBarras);
      auditoria.gerados.push({ tipo: 'code128', valor: modelo.codigos.rastreio.valor });
    }
    y += hCodigos;

    /* 3 · destinatário */
    if (destino.length) {
      faixa(M, y, util, ALT_FAIXA, 'DESTINATÁRIO', 7.4);
      var lc = modelo.imagens && modelo.imagens.logoCorreios;
      if (lc) {
        var rr2 = lc.regiao;
        var largLc = 16.0;
        var altLc = largLc * (rr2.y1 - rr2.y0) / (rr2.x1 - rr2.x0);
        if (altLc > ALT_FAIXA - 0.6) {
          altLc = ALT_FAIXA - 0.6;
          largLc = altLc * (rr2.x1 - rr2.x0) / (rr2.y1 - rr2.y0);
        }
        img(lc.canvas, W - M - largLc, y + (ALT_FAIXA - altLc) / 2, largLc, altLc);
      }
      var dy = y + ALT_FAIXA + 1.0;
      destino.forEach(function (linha) {
        txt(M, dy, linha, tamDestino, 'normal');
        dy += LEAD;
      });
      if (modelo.codigos.cep && modelo.codigos.cep.valor) {
        var bc2 = mkBarras(modelo.codigos.cep.valor);
        var propCep = bc2.width / bc2.height;
        var altCep = 7.4 + Math.max(0, (hSimbolo - 24.0) * 0.18);
        var largCep = altCep * propCep;
        if (largCep > util * 0.55) { largCep = util * 0.55; altCep = largCep / propCep; }
        img(bc2, M, dy - 0.3, largCep, altCep);
        auditoria.gerados.push({ tipo: 'code128', valor: modelo.codigos.cep.valor });
        if (modelo.postal.obs) {
          txt(M + largCep + 2.0, dy + 3.4, 'Obs: ' + modelo.postal.obs, 6.2);
        }
      }
      y += hDestino;
    }

    /* 4 · remetente */
    if (remetente.length) {
      faixa(M, y, util, ALT_FAIXA, 'REMETENTE:', 7.4);
      var ry = y + ALT_FAIXA + 1.0;
      remetente.forEach(function (linha) {
        txt(M, ry, linha, tamRemetente, 'normal');
        ry += LEAD;
      });
      y += hRemetente;
    }

    /* 5 · faixas de entrega */
    if (modelo.entrega || modelo.naoAutorizada) {
      var fy = y;
      if (modelo.entrega) {
        faixa(M, fy, util, ALT_FAIXA, modelo.entrega, 7.0);
        fy += ALT_FAIXA;
      }
      if (modelo.naoAutorizada) {
        caixa(M, fy, util, 4.4);
        txt(M + 1.2, fy + 0.9, modelo.naoAutorizada, 7.0);
        fy += 4.4;
      }
      y += hFaixas;
    }

    /* 6 · chave de acesso + QR */
    if (comChave && modelo.dace.chave) {
      var tamQ = Math.min(med.tamQr, hChave - 2.0);
      var valorQr = (modelo.codigos.qr && modelo.codigos.qr.valor)
        ? modelo.codigos.qr.valor : ('chDCe=' + modelo.dace.chave);
      var q = mkQr(valorQr);
      img(q, M, y, tamQ, tamQ);
      auditoria.gerados.push({ tipo: 'qr', valor: valorQr });
      var kx = M + tamQ + 3.0;
      txt(kx, y + 1.2, 'Chave de Acesso DC-e', 6.8, 'bold');
      var chave = modelo.dace.chave;
      var metade = Math.ceil(chave.length / 2);
      txt(kx, y + 5.0, chave.slice(0, metade), 7.2, 'normal');
      txt(kx, y + 8.6, chave.slice(metade), 7.2, 'normal');
      if (modelo.dace.emissao) txt(kx, y + 12.6, 'Emissão: ' + modelo.dace.emissao, 6.2);
      if (modelo.dace.protocolo) txt(kx, y + 15.4, 'Protocolo: ' + modelo.dace.protocolo, 6.2);
      y += hChave;
    }

    /* 7 · assinaturas */
    if (linhasAss.length) {
      var ay = y + 1.4;
      linhasAss.forEach(function (par) {
        var texto = par[0] + par[1];
        /* Corta no limite da etiqueta: texto que vaza da borda é cortado
           pela impressora térmica e some. */
        while (texto.length > 3 && larguraDe(texto, 5.8) > util) {
          texto = texto.slice(0, -1);
        }
        txt(M, ay, texto, 5.8);
        ay += 2.9;
      });
      y += hAssinatura;
    }

    auditoria.alturaUsada = y - M;
    auditoria.alturaDisponivel = disponivel;
    auditoria.cabe = (y - M) <= disponivel + 0.6;

    return { doc: doc, auditoria: auditoria };
  }

  /*
   * A etiqueta da DACE — a segunda etiqueta do pacote.
   *
   * Ela tem o que o Correios chama de DACE: o QR, a chave de acesso, o
   * remetente, o destinatário, a transportadora, a modalidade e o
   * protocolo de autorização.
   *
   * O conteúdo é desenhado em DUAS passadas: a primeira mede o quanto
   * o texto ocupa, a segunda desenha tudo com o tamanho que cabe na
   * folha. Sem isso a etiqueta ficava com metade de baixo vazia (o
   * que parece defeito) ou o texto saía pequeno demais.
   */
  function desenharDace(doc, modelo, opcoes, indice) {
    /* A DACE veio desenhada (a caixa ao lado): ela é reproduzida. */
    if (modelo && modelo.retrato) return desenharRetrato(doc, modelo, indice);
    opcoes = opcoes || {};
    if (indice > 0) doc.addPage([W_MM, H_MM], 'portrait');
    var mkQr = opcoes.gerarQr || gerarQr;
    var W = W_MM, H = H_MM, M = MARG;
    var util = LARG_UTIL;

    function Y(mmTop) { return mmTop; }
    function txt(x, mmTop, s, tam, estilo, align) {
      doc.setFont('helvetica', estilo || 'normal');
      doc.setFontSize(tam);
      doc.setTextColor(0, 0, 0);
      var subida = tam * PT_MM * 0.72;
      doc.text(String(s == null ? '' : s), x, Y(mmTop) + subida, { align: align || 'left' });
    }
    function faixa(x, mmTop, larg, alt, texto, tam) {
      doc.setFillColor(0, 0, 0);
      doc.rect(x, Y(mmTop), larg, alt, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(tam || 7);
      doc.text(String(texto), x + 1.2, Y(mmTop) + alt - 1.5);
      doc.setTextColor(0, 0, 0);
    }
    function img(canvas, x, mmTop, larg, alt) {
      doc.addImage(canvas.toDataURL('image/png'), 'PNG', x, Y(mmTop), larg, alt);
    }
    function larguraDe(s, tam, estilo) {
      doc.setFont('helvetica', estilo || 'normal');
      doc.setFontSize(tam);
      return doc.getTextWidth(String(s == null ? '' : s));
    }
    /* Quebra o texto em linhas que cabem na largura. */
    function quebrar(s, larg, tam) {
      var palavras = String(s == null ? '' : s).split(/\s+/);
      var linhas = [], atual = '';
      palavras.forEach(function (p) {
        var tentativa = atual ? atual + ' ' + p : p;
        if (larguraDe(tentativa, tam) <= larg || !atual) {
          atual = tentativa;
        } else {
          linhas.push(atual);
          atual = p;
        }
      });
      if (atual) linhas.push(atual);
      return linhas;
    }

    var d = modelo.dace || {};
    var auditoria = { blocos: [], gerados: [] };
    var ALT_FAIXA = 4.6;
    var disponivel = H - 2 * M;

    /*
     * Uma passada de montagem. `escala` aumenta o QR e o texto para a
     * etiqueta ocupar a folha inteira; a primeira passada usa escala 1
     * (só para medir) e a segunda usa a escala certaina.
     */
    function montar(escala, desenhar) {
      var LEAD = 2.9 * escala;
      var tamTexto = 6.6 * escala;
      var tamFaixa = 7.0 * escala;
      var tamCab = 7.2 * escala;
      var tamChave = 7.4 * escala;
      var y = M;
      var altFaixa = ALT_FAIXA * escala;

      /* ── o cabeçalho: número, série e a emissão ── */
      var linhasCab = [];
      if (d.num || d.serie) {
        linhasCab.push('DACE Nº ' + (d.num || '—') + '   SÉRIE ' + (d.serie || '—'));
      }
      if (d.emissao) linhasCab.push('Emissão: ' + d.emissao);
      var hCabecalho = Math.max(9.5 * escala, linhasCab.length * 3.2 * escala + 2.6 * escala);
      if (desenhar) {
        linhasCab.forEach(function (l, i) {
          txt(M, y + 0.4 * escala + i * 3.2 * escala, l, tamCab, i === 0 ? 'bold' : 'normal');
        });
      }
      y += hCabecalho;

      /* ── a chave de acesso com o QR ── */
      var chave = d.chave || '';
      var valorQr = (modelo.codigos.qr && modelo.codigos.qr.valor)
        ? modelo.codigos.qr.valor : ('chDCe=' + chave);
      var tamQ = 26.0 * escala;
      var hChave = tamQ + 2.0 * escala;
      if (desenhar) {
        var q = mkQr(valorQr);
        img(q, M, y, tamQ, tamQ);
        auditoria.gerados.push({ tipo: 'qr', valor: valorQr });
      }
      var kx = M + tamQ + 3.0 * escala;
      if (desenhar) {
        txt(kx, y + 1.0 * escala, 'Chave de Acesso DC-e', tamFaixa, 'bold');
      }
      /* A chave em blocos de 11 dígitos (é assim que ela é lida). */
      var digitos = chave.match(/.{1,11}/g) || [];
      var dyChave = y + 4.2 * escala;
      digitos.forEach(function (bloco) {
        if (desenhar) txt(kx, dyChave, bloco, tamChave);
        dyChave += 3.4 * escala;
      });
      y += hChave;

      /* ── os dados: remetente, destinatário, transportador ── */
      function bloco(titulo, itens) {
        var linhas = [];
        itens.forEach(function (it) {
          if (!it[1]) return;
          quebrar(it[0] + ': ' + it[1], util, tamTexto).forEach(function (l) { linhas.push(l); });
        });
        if (!linhas.length) return 0;
        var alt = altFaixa + 0.8 * escala + linhas.length * LEAD + 0.8 * escala;
        if (desenhar) {
          faixa(M, y, util, altFaixa, titulo, tamFaixa);
          var ly = y + altFaixa + 0.9 * escala;
          linhas.forEach(function (l) {
            txt(M, ly, l, tamTexto);
            ly += LEAD;
          });
        }
        y += alt;
        return alt;
      }

      var hRem = bloco('REMETENTE (USUÁRIO EMITENTE)', [
        ['CNPJ', d.remetenteCnpj],
        ['Nome', d.remetenteNome],
        ['Cidade/UF', d.remetenteCidade],
        ['Endereço', d.remetenteEndereco]
      ]);
      var hDest = bloco('DESTINATÁRIO', [
        ['CPF/CNPJ', d.destinatarioCpf],
        ['Nome', d.destinatarioNome],
        ['Cidade/UF', d.destinatarioCidade],
        ['Endereço', d.destinatarioEndereco]
      ]);
      var hTransp = bloco('TRANSPORTADORA', [
        ['CNPJ', d.transportadoraCnpj],
        ['Nome', d.transportadoraNome]
      ]);

      /* ── modalidade do transporte ── */
      var hMod = 0;
      if (d.modalidade) {
        var mod = quebrar(d.modalidade, util, tamTexto);
        if (desenhar) {
          faixa(M, y, util, altFaixa, 'MODALIDADE DO TRANSPORTE', tamFaixa);
          var my = y + altFaixa + 0.9 * escala;
          mod.forEach(function (l) { txt(M, my, l, tamTexto); my += LEAD; });
        }
        hMod = altFaixa + 0.9 * escala + mod.length * LEAD + 0.8 * escala;
        y += hMod;
      }

      /* ── protocolo ── */
      var hProt = 0;
      if (d.protocolo) {
        if (desenhar) {
          txt(M, y + 0.6 * escala, 'Protocolo de autorização: ' + d.protocolo, tamTexto);
        }
        hProt = 4.0 * escala;
        y += hProt;
      }

      return {
        fim: y - M,
        blocos: [
          { tipo: 'cabecalho', altura: hCabecalho },
          { tipo: 'chave', altura: hChave },
          { tipo: 'remetente', altura: hRem },
          { tipo: 'destinatario', altura: hDest },
          { tipo: 'transportadora', altura: hTransp },
          { tipo: 'modalidade', altura: hMod },
          { tipo: 'protocolo', altura: hProt }
        ]
      };
    }

    /* A primeira passada só mede; a segunda desenha no tamanho certo. */
    var medida = montar(1, false);
    /* A etiqueta cresce no máximo 45%: acima disso o texto fica grande
       demais e a etiqueta perde o ar de documento. */
    var escala = Math.min(1.45, disponivel / Math.max(1, medida.fim));
    if (escala < 1) escala = 1;
    var feito = montar(escala, true);

    auditoria.alturaUsada = feito.fim;
    auditoria.alturaDisponivel = disponivel;
    auditoria.cabe = (feito.fim) <= disponivel + 0.6;
    auditoria.blocos = feito.blocos;

    return { doc: doc, auditoria: auditoria };
  }

  /* ── validação (segunda barreira) ──────────────────────────────────────── */

  /*
   * Regerou os códigos? Então decodifica de novo e compara com o original.
   * Divergiu? O arquivo não sai — etiqueta errada é etiqueta devolvida.
   */
  function validarGeracao(modelo, auditoria, opcoes) {
    opcoes = opcoes || {};
    var mkBarras = opcoes.gerarBarras || gerarBarras;
    var mkQr = opcoes.gerarQr || gerarQr;
    var Z = global.ZXing;
    var erros = [];

    function verificar(canvas, esperado, formatos) {
      return decodificarCanvas(canvas, formatos).then(function (res) {
        if (!res || !res.texto) {
          erros.push('código gerado não decodificou (' + esperado + ')');
          return;
        }
        if (String(res.texto) !== String(esperado)) {
          erros.push('código gerado divergiu do original: "' + res.texto + '" ≠ "' + esperado + '"');
        }
      });
    }

    var tarefas = [];
    auditoria.gerados.forEach(function (g) {
      if (g.tipo === 'qr') {
        tarefas.push(verificar(mkQr(g.valor), g.valor, [Z.BarcodeFormat.QR_CODE]));
      } else if (g.tipo === 'code128') {
        tarefas.push(verificar(mkBarras(g.valor), g.valor, [Z.BarcodeFormat.CODE_128]));
      }
    });

    return Promise.all(tarefas).then(function () {
      /* A chave de acesso, quando existe, tem 44 dígitos. */
      if (modelo.dace.chave && !/^\d{44}$/.test(modelo.dace.chave)) {
        erros.push('chave de acesso com tamanho inválido: ' + modelo.dace.chave.length + ' dígitos');
      }
      if (!auditoria.cabe) {
        erros.push('o conteúdo passou da altura da etiqueta (' +
          auditoria.alturaUsada.toFixed(1) + ' mm de ' +
          auditoria.alturaDisponivel.toFixed(1) + ' mm)');
      }
      return erros;
    });
  }

  /* ── ZPL (para quem imprime direto na ZD220 pela rede) ────────────────── */

  /*
   * Converte um canvas (o símbolo 2D copiado da etiqueta dos Correios ou o
   * QR da chave) num campo gráfico ^GFA: 1 bit por ponto, 8 pontos por byte,
   * o bit mais significativo primeiro, 1 = preto.
   */
  function graficoZpl(canvas, largDots, alturaDots) {
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    if (!w || !h) return null;
    var d;
    try { d = ctx.getImageData(0, 0, w, h).data; } catch (e) { return null; }
    var larg = Math.max(8, Math.round(largDots));
    var alt = Math.max(1, Math.round(alturaDots || largDots));
    var porLinha = Math.ceil(larg / 8);
    var bytes = [];
    for (var y = 0; y < alt; y++) {
      var sy = Math.min(h - 1, Math.floor(y * h / alt));
      for (var bx = 0; bx < porLinha; bx++) {
        var b = 0;
        for (var bit = 0; bit < 8; bit++) {
          var px = bx * 8 + bit;
          if (px >= larg) break;
          var sx = Math.min(w - 1, Math.floor(px * w / larg));
          var i = (sy * w + sx) * 4;
          var lum = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
          if (lum < 128) b |= (0x80 >> bit);
        }
        bytes.push(b);
      }
    }
    var hex = '';
    for (var k = 0; k < bytes.length; k++) {
      hex += ('0' + bytes[k].toString(16).toUpperCase()).slice(-2);
    }
    return { hex: hex, total: bytes.length, porLinha: porLinha, alt: alt };
  }

  /*
   * ZPL para imprimir direto na ZD220 pela rede. O desenho segue a MESMA
   * ordem do PDF (cabeçalho, símbolo 2D + rastreio, destinatário, CEP,
   * remetente, entrega, chave + QR, assinaturas) — antes os códigos saíam
   * uns por cima dos outros e o símbolo 2D não ia na etiqueta.
   */
  function gerarZpl(modelo, opcoes) {
    opcoes = opcoes || {};
    /* A ZD220 é 203 dpi. Quem tiver outra Zebra (300 dpi) troca aqui e a
       etiqueta continua do tamanho certo — em pontos, não em milímetros. */
    var DPI = opcoes.dpi || 203;
    function dots(mm) { return Math.round(mm * DPI / 25.4); }
    var L = [];
    cabecalhoZpl(L, dots, opcoes);

    /* A etiqueta veio desenhada: vai como um campo gráfico, do mesmo
       tamanho e no mesmo lugar. */
    if (modelo && modelo.retrato) {
      var t = tamanhoRetrato(modelo);
      var g = graficoZpl(modelo.retrato.canvas, dots(t.larg), dots(t.alt));
      if (g) {
        L.push('^FO' + dots(MARG_RETRATO) + ',' + dots(MARG_RETRATO) +
               '^GFA,' + g.total + ',' + g.total + ',' + g.porLinha + ',' + g.hex + '^FS');
      }
      L.push('^XZ');
      return L.join('\n');
    }

    var M = MARG;
    var util = LARG_UTIL;

    /*
     * As alturas vêm da MEDIÇÃO COMPARTILHADA — as mesmas do PDF. É o
     * que garante que a etiqueta impressa na Zebra seja do mesmo
     * tamanho e no mesmo lugar que a do PDF (a diferença de altura era
     * o que fazia a etiqueta sair "pequena").
     */
    var med = medirPostagem(modelo, {
      comChave: opcoes.comChave !== false,
      tamQr: 17.5
    });
    var ALT_FAIXA = med.ALT_FAIXA;
    var hCabecalho = med.hCabecalho;
    var hSimbolo = med.hSimbolo;
    var destino = med.destino;
    var remetente = med.remetente;
    var LEAD = med.LEAD;
    var hDestino = med.hDestino;
    var hRemetente = med.hRemetente;
    var hFaixas = med.hFaixas;
    var comChave = med.comChave;
    var hChave = med.hChave;
    var linhasAss = med.linhasAss;
    var hAssinatura = med.hAssinatura;

    /* Corpo do texto: altura da fonte em pontos da impressora. */
    var TAM = { cab: 7.2, corpo: 8.0, pequeno: 6.2, min: 5.6 };

    /*
     * Texto. O negrito é feito imprimindo duas vezes com 1 ponto de
     * deslocamento (a fonte A0 da ZPL não tem versão negrito).
     */
    /*
     * O texto na ZPL.
     *
     * A largura do texto é ESTIMADA (a Helvetica tem largura média de
     * ~0,5 da altura). Quando a linha é comprida demais para a etiqueta,
     * a fonte encolhe — na térmica, texto cortado é texto perdido.
     */
    function texto(s, xMm, yMm, tam, negrito, invertido, largMaxMm) {
      var t = String(s == null ? '' : s);
      if (largMaxMm) {
        var largEst = t.length * tam * 0.5 * 25.4 / 72;
        if (largEst > largMaxMm) {
          tam = tam * (largMaxMm / largEst);
          if (tam < 4.2) tam = 4.2;
        }
      }
      var alt = Math.round(tam * DPI / 72);        /* pontos → pontos da impressora */
      var x = dots(xMm);
      function campo(xx) {
        L.push('^FO' + xx + ',' + dots(yMm) +
               (invertido ? '^FR' : '') +
               '^A0N,' + alt + ',' + alt + '^FD' + t + '^FS');
      }
      campo(x);
      if (negrito) campo(x + 1);
    }

    /* Faixa preta com o texto BRANCO dentro (^FR inverte o campo). */
    function faixa(xMm, yMm, largMm, altMm, s, tam) {
      L.push('^FO' + dots(xMm) + ',' + dots(yMm) +
             '^GB' + dots(largMm) + ',' + dots(altMm) + ',' + dots(altMm) + '^FS');
      texto(s, xMm + 1.2, yMm + 1.0, tam, true, true);
    }

    /* Code 128: a largura do módulo é calculada para caber no espaço. */
    function code128(valor, xMm, yMm, largMm, modMin) {
      var modulos = 11 * String(valor).length + 35;   /* start + dados + check + stop */
      var cabem = Math.floor(dots(largMm) / modulos);
      var mod = Math.max(modMin, Math.min(6, cabem));
      L.push('^FO' + dots(xMm) + ',' + dots(yMm) +
             '^BY' + mod + ',,N,N,N^BCN,100,Y,N,N^FD' + String(valor) + '^FS');
      return (modulos * mod) / DPI * 25.4;           /* largura usada, em mm */
    }

    var y = M;

    /* 1 · cabeçalho */
    modelo.cabecalho.forEach(function (s, i) {
      texto(s, M, y + i * 3.2, TAM.cab, s.indexOf('DACE') === 0);
    });
    y += hCabecalho;

    /* 2 · símbolo 2D (à esquerda) + rastreio (à direita) */
    var s2 = modelo.codigos.simbolo2d;
    if (s2 && s2.canvas) {
      var prop = 1;
      if (s2.regiao) {
        prop = (s2.regiao.y1 - s2.regiao.y0) / (s2.regiao.x1 - s2.regiao.x0);
      }
      var g = graficoZpl(s2.canvas, dots(hSimbolo), dots(hSimbolo * prop));
      if (g) {
        L.push('^FO' + dots(M) + ',' + dots(y) +
               '^GFA,' + g.total + ',' + g.total + ',' + g.porLinha + ',' + g.hex + '^FS');
      }
    }
    var cx = M + hSimbolo + 3.0;
    if (modelo.rastreioTexto) {
      texto(modelo.rastreioTexto, cx, y + 1.0, 9.5, true);
    }
    if (modelo.postal.vd) {
      texto(modelo.postal.vd, W_MM - M - 6.0, y + 1.0, 8.5, true);
    }
    if (modelo.codigos.rastreio && modelo.codigos.rastreio.valor) {
      code128(modelo.codigos.rastreio.valor, cx, y + 5.0, W_MM - M - cx, 3);
    }
    y += hSimbolo;

    /* 3 · destinatário */
    if (destino.length) {
      faixa(M, y, util, ALT_FAIXA, 'DESTINATÁRIO', TAM.corpo);
      var dy = y + ALT_FAIXA + 1.0;
      destino.forEach(function (s) {
        texto(s, M, dy, med.tamDestino, false, false, util);
        dy += LEAD;
      });
      if (modelo.codigos.cep && modelo.codigos.cep.valor) {
        var largCep = code128(modelo.codigos.cep.valor, M, dy - 0.3, util * 0.55, 2);
        if (modelo.postal.obs) {
          texto('Obs: ' + modelo.postal.obs, M + largCep + 2.0, dy + 3.4, TAM.pequeno);
        }
      }
      y += hDestino;
    }

    /* 4 · remetente */
    if (remetente.length) {
      faixa(M, y, util, ALT_FAIXA, 'REMETENTE:', TAM.corpo);
      var ry = y + ALT_FAIXA + 1.0;
      remetente.forEach(function (s) {
        texto(s, M, ry, med.tamRemetente, false, false, util);
        ry += LEAD;
      });
      y += hRemetente;
    }

    /* 5 · faixas de entrega */
    if (modelo.entrega || modelo.naoAutorizada) {
      var fy = y;
      if (modelo.entrega) {
        faixa(M, fy, util, ALT_FAIXA, modelo.entrega, 7.0);
        fy += ALT_FAIXA;
      }
      if (modelo.naoAutorizada) {
        L.push('^FO' + dots(M) + ',' + dots(fy) +
               '^GB' + dots(util) + ',' + dots(4.4) + ',1^FS');
        texto(modelo.naoAutorizada, M + 1.2, fy + 0.9, 7.0);
        fy += 4.4;
      }
      y += hFaixas;
    }

    /* 6 · chave de acesso + QR */
    if (comChave && modelo.dace.chave) {
      var tamQ = Math.min(22.0, hChave - 2.0);
      var valorQr = (modelo.codigos.qr && modelo.codigos.qr.valor)
        ? modelo.codigos.qr.valor : ('chDCe=' + modelo.dace.chave);
      /* O QR é regerado (como no PDF). Na ZD220 sai como código nativo
         (^BQN) quando a ampliação cabe no espaço; senão vai como bitmap
         (^GFA), que sai do mesmo jeito. */
      var qrInfo = null;
      try {
        if (opcoes.gerarQr) {
          var cQr = opcoes.gerarQr(valorQr);
          qrInfo = cQr ? { canvas: cQr, modulos: 0 } : null;
        } else {
          qrInfo = montarQr(valorQr);
        }
      } catch (e) { qrInfo = null; }
      if (!qrInfo && modelo.codigos.qr && modelo.codigos.qr.canvas) {
        qrInfo = { canvas: modelo.codigos.qr.canvas, modulos: 0 };
      }
      var qrNativo = false;
      if (qrInfo && qrInfo.modulos) {
        var mag = Math.floor(dots(tamQ) / qrInfo.modulos);
        if (mag >= 2) {
          L.push('^FO' + dots(M) + ',' + dots(y) + '^BQN,2,' + mag +
                 '^FDLA,' + valorQr + '^FS');
          qrNativo = true;
        }
      }
      if (!qrNativo && qrInfo) {
        var gq = graficoZpl(qrInfo.canvas, dots(tamQ), dots(tamQ));
        if (gq) {
          L.push('^FO' + dots(M) + ',' + dots(y) +
                 '^GFA,' + gq.total + ',' + gq.total + ',' + gq.porLinha + ',' + gq.hex + '^FS');
        }
      }
      var kx = M + tamQ + 3.0;
      texto('Chave de Acesso DC-e', kx, y + 1.2, 6.8, true);
      var chave = modelo.dace.chave;
      var metade = Math.ceil(chave.length / 2);
      /* A chave inteira numa linha só quando cabe (o ZPL é lido por gente
         também: ter os 44 dígitos seguidos ajuda). */
      var espChave = W_MM - M - kx;
      var largChave = chave.length * 7.2 * 0.556 * 25.4 / 72;
      var dyChave;
      if (largChave <= espChave) {
        texto(chave, kx, y + 5.0, 7.2);
        dyChave = y + 9.0;
      } else {
        texto(chave.slice(0, metade), kx, y + 5.0, 7.2);
        texto(chave.slice(metade), kx, y + 8.6, 7.2);
        dyChave = y + 12.6;
      }
      if (modelo.dace.emissao) texto('Emissão: ' + modelo.dace.emissao, kx, dyChave, TAM.pequeno);
      if (modelo.dace.protocolo) texto('Protocolo: ' + modelo.dace.protocolo, kx, dyChave + 2.8, TAM.pequeno);
      y += hChave;
    }

    /* 7 · assinaturas */
    if (linhasAss.length) {
      var ay = y + 1.4;
      linhasAss.forEach(function (par) {
        var t = par[0] + par[1];
        /* Corta no limite da etiqueta: texto que vaza da borda some.
           Aqui não há jsPDF para medir, então usa a largura média da
           Helvetica (0,5 da altura da fonte). */
        while (t.length > 3 && t.length * 5.8 * 0.5 * 25.4 / 72 > util) {
          t = t.slice(0, -1);
        }
        texto(t, M, ay, TAM.min);
        ay += 2.9;
      });
      y += hAssinatura;
    }

    L.push('^XZ');
    return L.join('\n');
  }

  /*
   * Rasteriza as páginas do PDF gerado na medida EXATA da etiqueta.
   *
   * A impressão NÃO usa o visualizador de PDF do navegador: aquele ignora
   * o tamanho da página e centraliza o conteúdo, e a etiqueta sai
   * escalada e deslocada. Aqui cada página vira uma imagem de
   * 100×150 mm que a folha de estilo de impressão põe no lugar certo.
   */
  function renderizarParaImpressao(dadosEntrada, dpi) {
    return carregarPdfJs().then(function (pdfjs) {
      var u8 = dadosEntrada instanceof Uint8Array ? dadosEntrada : new Uint8Array(dadosEntrada);
      /*
       * As fontes aqui são DIFERENTES das da leitura do PDF do Correios.
       *
       * Na leitura só interessam os CÓDIGOS (que são vetores), então o
       * pdf.js pode desenhar sem fonte nenhuma. Na impressão interessa o
       * TEXTO — e o texto deste PDF usa as fontes padrão do PDF
       * (Helvetica), que não vêm embutidas no arquivo.
       *
       * Com useSystemFonts:false e disableFontFace:true o pdf.js não
       * achava essas fontes: a imagem saía com as barras, o QR e as
       * faixas pretas, mas SEM uma única letra. Aqui o pdf.js usa as
       * fontes do sistema (é o padrão dele no navegador) e o texto sai.
       */
      return pdfjs.getDocument({
        data: u8, isEvalSupported: false, useSystemFonts: true, disableFontFace: false
      }).promise.then(function (pdf) {
        var saida = [];
        function uma(i) {
          if (i > pdf.numPages) return Promise.resolve(saida);
          return pdf.getPage(i).then(function (page) {
            var viewport = page.getViewport({ scale: (dpi || 300) / 72 });
            var canvas = global.document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            var ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            return page.render({
              canvasContext: ctx, viewport: viewport, intent: 'display'
            }).promise.then(function () {
              saida.push({
                png: canvas.toDataURL('image/png'),
                larguraPx: canvas.width,
                alturaPx: canvas.height
              });
              return uma(i + 1);
            });
          });
        }
        return uma(1);
      });
    });
  }

  /*
   * O ZPL da etiqueta da DACE — a segunda etiqueta do pacote.
   *
   * Mesma estrutura da etiqueta de postagem: cabeçalho, a chave com o QR
   * (que sai como ^BQN, código nativo da ZD220) e os dados do remetente,
   * do destinatário e do transportador.
   */
  function gerarZplDace(modelo, opcoes) {
    opcoes = opcoes || {};
    var DPI = opcoes.dpi || 203;
    function dots(mm) { return Math.round(mm * DPI / 25.4); }
    var L = [];
    cabecalhoZpl(L, dots, opcoes);

    /* A DACE veio desenhada: vai como um campo gráfico. */
    if (modelo && modelo.retrato) {
      var t = tamanhoRetrato(modelo);
      var g = graficoZpl(modelo.retrato.canvas, dots(t.larg), dots(t.alt));
      if (g) {
        L.push('^FO' + dots(MARG_RETRATO) + ',' + dots(MARG_RETRATO) +
               '^GFA,' + g.total + ',' + g.total + ',' + g.porLinha + ',' + g.hex + '^FS');
      }
      L.push('^XZ');
      return L.join('\n');
    }

    var M = MARG;
    var util = LARG_UTIL;
    var d = modelo.dace || {};

    function texto(s, xMm, yMm, tam, negrito, invertido, largMaxMm) {
      var t = String(s == null ? '' : s);
      if (largMaxMm) {
        var largEst = t.length * tam * 0.5 * 25.4 / 72;
        if (largEst > largMaxMm) {
          tam = tam * (largMaxMm / largEst);
          if (tam < 4.2) tam = 4.2;
        }
      }
      var alt = Math.round(tam * DPI / 72);
      var x = dots(xMm);
      function campo(xx) {
        L.push('^FO' + xx + ',' + dots(yMm) +
               (invertido ? '^FR' : '') +
               '^A0N,' + alt + ',' + alt + '^FD' + t + '^FS');
      }
      campo(x);
      if (negrito) campo(x + 1);
    }
    function faixa(xMm, yMm, largMm, altMm, s, tam) {
      L.push('^FO' + dots(xMm) + ',' + dots(yMm) +
             '^GB' + dots(largMm) + ',' + dots(altMm) + ',' + dots(altMm) + '^FS');
      texto(s, xMm + 1.2, yMm + 1.0, tam, true, true);
    }

    var ALT_FAIXA = 4.6;
    var disponivel = H_MM - 2 * M;

    /*
     * Uma passada de montagem. `escala` aumenta o QR e o texto para a
     * etiqueta ocupar a folha inteira — a mesma ideia do PDF, para as
     * duas saídas saírem do mesmo tamanho.
     */
    function montar(escala, desenhar) {
      var LEAD = 2.9 * escala;
      var TAM = { cab: 7.2 * escala, corpo: 6.6 * escala };
      var altFaixa = ALT_FAIXA * escala;
      var y = M;

      /* ── cabeçalho ── */
      var linhasCab = [];
      if (d.num || d.serie) {
        linhasCab.push('DACE Nº ' + (d.num || '—') + '   SÉRIE ' + (d.serie || '—'));
      }
      if (d.emissao) linhasCab.push('Emissão: ' + d.emissao);
      if (desenhar) {
        linhasCab.forEach(function (l, i) {
          texto(l, M, y + 0.4 * escala + i * 3.2 * escala, TAM.cab, i === 0);
        });
      }
      y += Math.max(9.5 * escala, linhasCab.length * 3.2 * escala + 2.6 * escala);

      /* ── chave de acesso + QR (nativo, quando cabe) ── */
      var chave = d.chave || '';
      var valorQr = (modelo.codigos.qr && modelo.codigos.qr.valor)
        ? modelo.codigos.qr.valor : ('chDCe=' + chave);
      var tamQ = 26.0 * escala;
      var qrInfo = null;
      try {
        if (opcoes.gerarQr) {
          var cQr = opcoes.gerarQr(valorQr);
          qrInfo = cQr ? { canvas: cQr, modulos: 0 } : null;
        } else {
          qrInfo = montarQr(valorQr);
        }
      } catch (e) { qrInfo = null; }
      if (!qrInfo && modelo.codigos.qr && modelo.codigos.qr.canvas) {
        qrInfo = { canvas: modelo.codigos.qr.canvas, modulos: 0 };
      }
      if (desenhar) {
        var qrNativo = false;
        if (qrInfo && qrInfo.modulos) {
          var mag = Math.floor(dots(tamQ) / qrInfo.modulos);
          if (mag >= 2) {
            L.push('^FO' + dots(M) + ',' + dots(y) + '^BQN,2,' + mag + '^FDLA,' + valorQr + '^FS');
            qrNativo = true;
          }
        }
        if (!qrNativo && qrInfo) {
          var gq = graficoZpl(qrInfo.canvas, dots(tamQ), dots(tamQ));
          if (gq) {
            L.push('^FO' + dots(M) + ',' + dots(y) +
                   '^GFA,' + gq.total + ',' + gq.total + ',' + gq.porLinha + ',' + gq.hex + '^FS');
          }
        }
        var kx = M + tamQ + 3.0 * escala;
        texto('Chave de Acesso DC-e', kx, y + 1.0 * escala, 7.0 * escala, true);
        var digitos = chave.match(/.{1,11}/g) || [];
        var dyChave = y + 4.2 * escala;
        digitos.forEach(function (bloco) {
          texto(bloco, kx, dyChave, 7.4 * escala);
          dyChave += 3.4 * escala;
        });
      }
      y += tamQ + 2.0 * escala;

      /* ── blocos de dados ── */
      function bloco(titulo, itens) {
        var linhas = [];
        itens.forEach(function (it) {
          if (!it[1]) return;
          linhas.push(it[0] + ': ' + it[1]);
        });
        if (!linhas.length) return 0;
        var alt = altFaixa + 0.9 * escala + linhas.length * LEAD + 0.8 * escala;
        if (desenhar) {
          faixa(M, y, util, altFaixa, titulo, 7.0 * escala);
          var ly = y + altFaixa + 0.9 * escala;
          linhas.forEach(function (l) {
            texto(l, M, ly, TAM.corpo, false, false, util);
            ly += LEAD;
          });
        }
        y += alt;
        return alt;
      }
      bloco('REMETENTE (USUÁRIO EMITENTE)', [
        ['CNPJ', d.remetenteCnpj],
        ['Nome', d.remetenteNome],
        ['Cidade/UF', d.remetenteCidade],
        ['Endereço', d.remetenteEndereco]
      ]);
      bloco('DESTINATÁRIO', [
        ['CPF/CNPJ', d.destinatarioCpf],
        ['Nome', d.destinatarioNome],
        ['Cidade/UF', d.destinatarioCidade],
        ['Endereço', d.destinatarioEndereco]
      ]);
      bloco('TRANSPORTADORA', [
        ['CNPJ', d.transportadoraCnpj],
        ['Nome', d.transportadoraNome]
      ]);
      if (d.modalidade) {
        if (desenhar) {
          faixa(M, y, util, altFaixa, 'MODALIDADE DO TRANSPORTE', 7.0 * escala);
          texto(d.modalidade, M, y + altFaixa + 0.9 * escala, TAM.corpo, false, false, util);
        }
        y += altFaixa + 0.9 * escala + LEAD + 0.8 * escala;
      }
      if (d.protocolo) {
        if (desenhar) {
          texto('Protocolo de autorização: ' + d.protocolo, M, y + 0.6 * escala,
                TAM.corpo, false, false, util);
        }
        y += 4.0 * escala;
      }
      return y - M;
    }

    /* A primeira passada só mede; a segunda desenha no tamanho certo. */
    var medida = montar(1, false);
    var escala = Math.min(1.45, disponivel / Math.max(1, medida));
    if (escala < 1) escala = 1;
    montar(escala, true);

    L.push('^XZ');
    return L.join('\n');
  }

  /* ── API principal ─────────────────────────────────────────────────────── */

  /*
   * Converte o PDF do Correios na etiqueta (ou nas etiquetas) da ZD220.
   *
   * `opcoes.daceSeparada` pede DUAS etiquetas por etiqueta do PDF: uma
   * com o endereço (a de postagem) e outra com a DACE. É o que se imprime
   * no pacote: as duas vão coladas nele, em folhas separadas.
   */
  function converter(dadosEntrada, opcoes) {
    opcoes = opcoes || {};
    var daceSeparada = opcoes.daceSeparada === true;
    return carregarPdfJs().then(function (pdfjs) {
      var u8 = dadosEntrada instanceof Uint8Array ? dadosEntrada : new Uint8Array(dadosEntrada);
      return pdfjs.getDocument({
        data: u8, isEvalSupported: false, useSystemFonts: false, disableFontFace: true
      }).promise.then(function (pdf) {
        if (!pdf.numPages) throw erro('PDF vazio.');

        /* TODAS as páginas do PDF são lidas: um arquivo com várias folhas
           (e uma folha com várias etiquetas) vira um PDF com uma página
           por etiqueta. */
        function pegarPagina(i, acumuladas) {
          if (i > pdf.numPages) return Promise.resolve(acumuladas);
          return pdf.getPage(i).then(function (page) {
            return extrairEtiquetas(page, pdfjs, {
              dpi: (opcoes.zpl || {}).dpi || 203
            }).then(function (lista) {
              lista.forEach(function (d) { d.pagina = i; });
              return pegarPagina(i + 1, acumuladas.concat(lista));
            });
          });
        }

        return pegarPagina(1, []).then(function (lista) {
          if (!lista.length || !lista[0].moldura) {
            throw erro('Este PDF não tem o formato de etiqueta de postagem (não achei a moldura da etiqueta). Para uma DACE solta, use a aba 🏷️ DACE.');
          }
          var jsPDF = global.jspdf && global.jspdf.jsPDF;
          if (!jsPDF) throw erro('Biblioteca de PDF (jsPDF) não carregou.');
          var doc = new jsPDF({ unit: 'mm', format: [W_MM, H_MM], orientation: 'portrait' });
          var modelos = [], auditorias = [], zpls = [];

          /*
           * Uma página por etiqueta, na ordem em que aparecem na folha.
           *
           * A ordem NÃO pode depender da ordem em que as validações
           * terminam: cada promessa devolve o SEU resultado e o Promise.all
           * junta na ordem da lista. (Empurrar para um array compartilhado
           * dentro do .then misturaria as etiquetas.)
           */
          /*
           * Uma página por etiqueta. Com `daceSeparada`, cada etiqueta do
           * PDF vira DUAS páginas: a de postagem (sem a chave/QR, que
           * ficam na etiqueta da DACE) e a da DACE.
           *
           * O índice da página (`i`) é o que faz o jsPDF criar a página
           * certa — por isso ele conta as páginas de verdade, e não as
           * etiquetas do PDF de entrada.
           */
          var paginas = [];
          lista.forEach(function (dados) {
            /* A DACE que veio desenhada ao lado (caixa separada): ela é
               uma etiqueta por si — sempre, nos dois modos. */
            if (dados.tipoDace) {
              paginas.push({ dados: dados, tipo: 'dace', temDaceSeparada: false });
              return;
            }
            if (!dados.codigos.simbolo2d && !dados.codigos.rastreio &&
                !dados.retrato) return;
            /* A chave da DACE só sai da etiqueta de postagem se houver uma
               etiqueta da DACE para receber ela. Sem chave no PDF, a
               postagem continua com a chave dela (nada se perde). */
            var temDaceSeparada = daceSeparada && !!dados.dace.chave && !dados.retrato;
            paginas.push({ dados: dados, tipo: 'postagem', temDaceSeparada: temDaceSeparada });
            if (temDaceSeparada) {
              paginas.push({ dados: dados, tipo: 'dace' });
            }
          });

          var promessas = paginas.map(function (p, i) {
            var modelo = montarModelo(p.dados);
            var eDace = p.tipo === 'dace';
            /* A postagem fica SEM a chave só quando a DACE leva a chave. */
            var comChave = !p.temDaceSeparada;
            var r = eDace
              ? desenharDace(doc, modelo, {}, i)
              : desenhar(doc, modelo, { comChave: comChave }, i);
            return validarGeracao(modelo, r.auditoria, {}).then(function (erros) {
              if (erros.length) throw erro('A etiqueta gerada não passou na validação: ' + erros.join('; '));
              return {
                modelo: modelo,
                tipo: p.tipo,
                auditoria: r.auditoria,
                zpl: eDace
                  ? gerarZplDace(modelo, opcoes.zpl || {})
                  : gerarZpl(modelo, { comChave: comChave, dpi: (opcoes.zpl || {}).dpi, inverter: (opcoes.zpl || {}).inverter, velocidade: (opcoes.zpl || {}).velocidade, escuridao: (opcoes.zpl || {}).escuridao, midia: (opcoes.zpl || {}).midia })
              };
            });
          });

          return Promise.all(promessas).then(function (resultados) {
            var validos = resultados.filter(function (r) { return !!r; });
            if (!validos.length) throw erro('Não achei nenhum código de barras nesta etiqueta.');
            var modelos = validos.map(function (r) { return r.modelo; });
            var auditorias = validos.map(function (r) { return r.auditoria; });
            var zpls = validos.map(function (r) { return r.zpl; });
            var tipos = validos.map(function (r) { return r.tipo; });
            var blob = doc.output('blob');
            return {
              blob: blob,
              /* Os bytes do PDF: a impressão usa para gerar a imagem da
                 etiqueta no tamanho exato (100×150 mm), sem depender do
                 visualizador de PDF do navegador. */
              bytes: doc.output('arraybuffer'),
              /* A primeira etiqueta é a que a tela mostra em detalhe. */
              modelo: modelos[0],
              modelos: modelos,
              auditoria: auditorias[0],
              auditorias: auditorias,
              zpl: zpls.join('\n'),
              zpls: zpls,
              /* O tipo de cada página: 'postagem' ou 'dace'. */
              tipos: tipos,
              daceSeparada: daceSeparada,
              /* Quantas etiquetas do PDF de entrada foram lidas (o número
                 de PÁGINAS é o dobro quando a DACE vai separada). */
              total: lista.filter(function (d) {
                /* A etiqueta desenhada (retrato) conta mesmo sem código
                   lido: o que vale é quantas etiquetas entraram. A DACE
                   desenhada ao lado NÃO conta — ela é parte da etiqueta. */
                if (d.tipoDace) return false;
                return !!(d.codigos.simbolo2d || d.codigos.rastreio || d.retrato);
              }).length,
              totalPaginas: validos.length
            };
          });
        });
      });
    });
  }

  /* ── API principal ─────────────────────────────────────────────────────── */


  global.EtiquetaEngine = {
    converter: converter,
    /* Rasteriza o PDF gerado, página a página, na medida da etiqueta —
       é o que a impressão usa para sair no tamanho certo. */
    renderizarParaImpressao: renderizarParaImpressao,
    /* expostos para teste (Node) */
    _interno: {
      analisarPagina: analisarPagina,
      agruparSegmentos: agruparSegmentos,
      interpretarSegmentos: interpretarSegmentos,
      acharRotulo: acharRotulo,
      acharMoldura: acharMoldura,
      acharMolduras: acharMolduras,
      separarEtiquetas: separarEtiquetas,
      acharPaineis: acharPaineis,
      acharFaixas: acharFaixas,
      chave: chave,
      semAcento: semAcento,
      montarModelo: montarModelo,
      desenhar: desenhar,
      gerarZpl: gerarZpl,
      extrair: extrair,
      extrairEtiquetas: extrairEtiquetas,
      renderizarParaImpressao: renderizarParaImpressao,
      extrairEstrutura: extrairEstrutura,
      desenharDace: desenharDace,
      gerarZplDace: gerarZplDace,
      W_MM: W_MM, H_MM: H_MM, MARG: MARG
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.EtiquetaEngine;
  }
})(typeof window !== 'undefined' ? window : this);
