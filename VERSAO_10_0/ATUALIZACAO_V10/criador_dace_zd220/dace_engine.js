/*
 * dace_engine.js — motor do sistema DACE → etiqueta ZD220 (100×150 mm).
 * Roda 100% no navegador, sem depender de Python ou do servidor, igual aos
 * outros sistemas do app. Porta fiel do dace_engine.py: extrai a DACE, decodifica
 * o código de barras 1D e o QR-CODE, valida e renderiza o PDF da etiqueta.
 *
 * Regra de segurança (não voltar pra trás): em qualquer falha de validação,
 * aborta e NÃO entrega o arquivo. O que é gerado é re-decodificado como segunda
 * barreira: se o barras/QR da saída divergir do original, o arquivo não sai.
 *
 * Dependências (carregadas pelo index.html):
 *   - pdfjs (assets/pdf/pdf.min.js + pdf.worker.min.js)  → leitura da DACE
 *   - @zxing/library (assets/dace/zxing.min.js)           → decodificação
 *   - jsPDF (assets/dace/jspdf.umd.min.js)                → renderização do PDF
 *   - JsBarcode (assets/dace/JsBarcode.all.min.js)        → Código 128 nítido
 *   - qrcodejs (assets/dace/qrcode.min.js)                → QR-CODE nítido
 */
(function (global) {
  'use strict';

  var W_MM = 100.0, H_MM = 150.0, MARG = 4.5;

  // ---------------------------------------------------------------------------
  // helpers
  // ---------------------------------------------------------------------------
  function norm(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function erro(msg) {
    var e = new Error(msg);
    e.dace = true;
    return e;
  }

  // Carrega o pdfjs (reutiliza o mesmo padrão do recibo).
  var pdfjsCarregando = null;
  function carregarPdfJs() {
    if (global.pdfjsLib) return Promise.resolve(global.pdfjsLib);
    if (pdfjsCarregando) return pdfjsCarregando;
    pdfjsCarregando = new Promise(function (resolve, reject) {
      var sc = global.document.createElement('script');
      sc.src = '../assets/pdf/pdf.min.js';
      sc.onload = function () {
        var lib = global.pdfjsLib;
        if (!lib) { pdfjsCarregando = null; reject(erro('pdfjs não carregou.')); return; }
        try { lib.GlobalWorkerOptions.workerSrc = new URL('../assets/pdf/pdf.worker.min.js', global.location.href).href; } catch (e) {}
        resolve(lib);
      };
      sc.onerror = function () { pdfjsCarregando = null; reject(erro('Não foi possível carregar o leitor de PDF (pdfjs).')); };
      global.document.head.appendChild(sc);
    });
    return pdfjsCarregando;
  }

  // ---------------------------------------------------------------------------
  // leitura da DACE: texto + renderização da página para decodificar códigos
  // ---------------------------------------------------------------------------
  function lerPdf(pdfjs, dados) {
    return pdfjs.getDocument({
      data: dados,
      isEvalSupported: false,
      useSystemFonts: false,
      disableFontFace: true
    }).promise.then(function (pdf) {
      if (!pdf.numPages) throw erro('PDF vazio');
      return pdf.numPages;
    });
  }

  function textoDaPagina(pdfjs, pdf, n) {
    return pdf.getPage(n).then(function (page) {
      return page.getTextContent().then(function (tc) {
        return tc.items.map(function (it) { return it.str; }).join('\n');
      });
    });
  }

  // Renderiza a página em um canvas para decodificar o barras 1D e o QR.
  function paginaParaCanvas(page, scale) {
    var viewport = page.getViewport({ scale: scale });
    var canvas = global.document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    var ctx = canvas.getContext('2d');
    return page.render({ canvasContext: ctx, viewport: viewport }).promise
      .then(function () { return canvas; });
  }

  // Monta hints de decodificação restritos a um formato.
  function hintsDe(ZXing, formatos) {
    var hints = new Map();
    hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, formatos);
    hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
    return hints;
  }

  // Decodifica um canvas via data URL com formatos restritos.
  // Retorna { texto: texto|null, formato: string } — o formato é o do
  // código efetivamente decodificado (getBarcodeFormat), não do hint.
  function decodificarCanvasRestrito(canvas, formatos) {
    return new Promise(function (resolve) {
      var ZXing = global.ZXing;
      var dataUrl = canvas.toDataURL('image/png');
      var reader = new ZXing.BrowserMultiFormatReader(hintsDe(ZXing, formatos), 100);
      reader.decodeFromImageUrl(dataUrl).then(function (res) {
        var texto = res.getText ? res.getText() : res.text;
        var fmt = res.getBarcodeFormat ? res.getBarcodeFormat() : res.format;
        resolve({ texto: texto || null, formato: fmt });
      }).catch(function () { resolve({ texto: null, formato: '' }); });
    });
  }

  // Decodifica todos os códigos visíveis no canvas: o barras 1D (Code 128)
  // e o QR. Faz duas passas (formatos restritos) e classifica cada resultado
  // pelo seu formato real, garantindo capturar ambos mesmo que os hints não
  // filtrem estritamente. Retorna { bc: texto|null, qr: texto|null }.
  function decodificarCanvas(canvas) {
    var ZXing = global.ZXing;
    return Promise.all([
      decodificarCanvasRestrito(canvas, [ZXing.BarcodeFormat.CODE_128]),
      decodificarCanvasRestrito(canvas, [ZXing.BarcodeFormat.QR_CODE])
    ]).then(function (res) {
      var bc = null, qr = null;
      var QR_F = String(ZXing.BarcodeFormat.QR_CODE);
      [res[0], res[1]].forEach(function (r) {
        if (!r.texto) return;
        if (String(r.formato) === QR_F) qr = r.texto;
        else bc = r.texto;
      });
      return { bc: bc, qr: qr };
    });
  }

  // Decodifica de uma imagem (canvas/blob) tentando múltiplos formatos.
  // Retorna { texto } ou null.
  function decodificarImagem(canvas) {
    return new Promise(function (resolve) {
      var ZXing = global.ZXing;
      decodificarCanvasRestrito(canvas, [ZXing.BarcodeFormat.CODE_128, ZXing.BarcodeFormat.QR_CODE])
        .then(function (r) { resolve(r.texto ? { texto: r.texto, formato: r.formato } : null); });
    });
  }

  // ---------------------------------------------------------------------------
  // parsing dos campos (porta do parse_campos Python)
  // ---------------------------------------------------------------------------
  var LABELS_ID = ['CNPJ', 'CPF', 'NOME', 'CIDADE-UF', 'ENDEREÇO', 'CEP', 'BAIRRO', 'COMPLEMENTO'];

  function capturarLabel(bloco, labels) {
    var ocorrencias = [];
    labels.forEach(function (lab) {
      var idx = 0;
      var re = new RegExp(lab.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      var m;
      while ((m = re.exec(bloco)) !== null) {
        ocorrencias.push({ s: m.index, e: m.index + m[0].length, lab: lab });
      }
    });
    ocorrencias.sort(function (a, b) { return a.s - b.s; });
    var dados = {};
    for (var i = 0; i < ocorrencias.length; i++) {
      var fim = i + 1 < ocorrencias.length ? ocorrencias[i + 1].s : bloco.length;
      var valor = norm(bloco.slice(ocorrencias[i].e, fim));
      valor = valor.replace(/^[:\s]+/, '');
      if (valor && !dados[ocorrencias[i].lab]) dados[ocorrencias[i].lab] = valor;
    }
    return dados;
  }

  function parseCampos(texto, bcTexto, qrTexto) {
    var limpa = texto || '';
    var f = {};

    var m;
    m = /Nº\s*:\s*(\d+)/.exec(limpa);
    f.num = m ? m[1] : '';
    m = /SÉRIE\s*:\s*(\d+)/i.exec(limpa);
    f.serie = m ? m[1] : '';

    // chDCe: prefere o código de barras; confirma no texto
    m = /(\d{4}\s){10}\d{4}/.exec(limpa);
    f.chdce_texto = m ? m[0].replace(/\s/g, '') : '';
    f.chdce = (bcTexto || '').trim() || f.chdce_texto;

    m = /Data emissão\s*:\s*([0-9][\d\s:/-]+)/.exec(limpa);
    f.emissao = m ? norm(m[1]) : '';
    m = /Modalidade de Transporte\s*:\s*(.+?)(?:\s{2,}|$)/.exec(limpa);
    f.modalidade = m ? norm(m[1]) : '';
    m = /Protocolo de autorização\s*:\s*(\d+)/.exec(limpa);
    f.protocolo = m ? m[1] : '';

    function seg(nome) {
      var idx = limpa.indexOf(nome);
      return idx >= 0 ? limpa.slice(idx) : '';
    }

    var remetente = seg('IDENTIFICAÇÃO DO REMETENTE');
    var destinatario = seg('IDENTIFICAÇÃO DO DESTINATÁRIO');
    remetente = remetente.split('IDENTIFICAÇÃO DO DESTINATÁRIO')[0];
    destinatario = destinatario.split('TRANSPORTADORA')[0];

    f.remetente = capturarLabel(remetente, LABELS_ID);
    f.destinatario = capturarLabel(destinatario, LABELS_ID);

    var transp = seg('TRANSPORTADORA').split('IDENTIFICAÇÃO DOS BENS')[0];
    var transp_d = {};
    m = /(\d{14})/.exec(transp);
    if (m) transp_d.CNPJ = m[1];
    m = /NOME[^:]*:\s*(.+)/.exec(transp);
    if (m) transp_d.NOME = norm(m[1]);
    f.transportadora = transp_d;

    // bens
    var bens_sec = seg('IDENTIFICAÇÃO DOS BENS').split('DADOS ADICIONAIS')[0];
    var bens = [];
    var linhas = limpa.split(/\r?\n/);
    var reBens = /^(\d+)\s+(.+?)\s+(\d+)\s+(\d+[.,]\d+)\s*$/;
    for (var i = 0; i < linhas.length; i++) {
      var mm = reBens.exec(linhas[i].trim());
      if (mm) bens.push({ item: mm[1], desc: mm[2], qtde: mm[3], valor: mm[4] });
    }
    f.bens = bens;

    m = /VALOR TOTAL[^0-9]*([\d.,]+)/.exec(limpa);
    f.total = m ? m[1] : '';

    var obidx = limpa.indexOf('OBSERVAÇÕES');
    f.observacoes = obidx >= 0 ? limpa.slice(obidx + 'OBSERVAÇÕES'.length).trim() : '';

    f.qr_url = qrTexto || '';
    return f;
  }

  // ---------------------------------------------------------------------------
  // validação obrigatória (porta do validar Python)
  // ---------------------------------------------------------------------------
  function validar(f, bcTexto, qrTexto) {
    var erros = [], avisos = [];
    function req(cond, msg) { if (!cond) erros.push(msg); }

    req(f.num, 'Nº da DACE ausente');
    req(f.serie, 'SÉRIE ausente');
    req(f.chdce, 'chave chDCe ausente (barra/QR/texto)');
    req(f.emissao, 'data de emissão ausente');
    req(f.protocolo, 'protocolo de autorização ausente');

    req(f.remetente.CNPJ, 'CNPJ do remetente ausente');
    req(f.remetente.NOME, 'NOME do remetente ausente');
    req(f.destinatario.CPF, 'CPF do destinatário ausente');
    req(f.destinatario.NOME, 'NOME do destinatário ausente');
    req(f.transportadora.CNPJ, 'CNPJ da transportadora ausente');

    req(f.bens.length > 0, 'tabela de bens vazia/ausente');
    req(f.total, 'VALOR TOTAL ausente');

    req(bcTexto, 'código de barras 1D não decodificou');
    req(qrTexto, 'QR-CODE não decodificou');

    var ch_barra = (bcTexto || '').trim();
    var ch_qr = '';
    var m = /chDCe=([0-9]+)/.exec(qrTexto || '');
    if (m) ch_qr = m[1];
    if (ch_barra && f.chdce_texto && ch_barra !== f.chdce_texto) {
      avisos.push('chDCe do barras ≠ chDCe do texto');
    }
    if (ch_qr && ch_barra && ch_qr !== ch_barra) {
      erros.push('chDCe do QR ≠ chDCe do código de barras (dados divergentes)');
    }
    return { erros: erros, avisos: avisos };
  }

  // ---------------------------------------------------------------------------
  // geração nítida dos códigos (a partir dos dados decodificados)
  // ---------------------------------------------------------------------------
  function gerarBarras(texto, dpi) {
    dpi = dpi || 300;
    var canvas = global.document.createElement('canvas');
    // largura variável: JsBarcode preenche o canvas; estimamos largura.
    global.JsBarcode(canvas, texto, {
      format: 'CODE128',
      width: 1.6,
      height: 90,
      displayValue: false,
      margin: 18,
      background: '#ffffff',
      lineColor: '#000000'
    });
    // JsBarcode já dimensiona o canvas (largura calculada + margin).
    return { canvas: canvas, dpi: dpi };
  }

  function gerarQr(texto, box) {
    box = box || 20;
    var div = global.document.createElement('div');
    new global.QRCode(div, { text: texto, width: 600, height: 600, colorDark: '#000000', colorLight: '#ffffff' });
    var canvas = div.querySelector('canvas') || div.querySelector('img');
    return { canvas: canvas };
  }

  // ---------------------------------------------------------------------------
  // renderização da etiqueta (porta do renderizar Python)
  // ---------------------------------------------------------------------------
  function renderizar(f, bcImg, qrImg, jsPDF) {
    var doc = new jsPDF({ unit: 'mm', format: [W_MM, H_MM], orientation: 'portrait' });
    doc.setProperties({ title: 'DACE - Etiqueta 100x150mm ZD220', creator: 'Vooalto DACE' });
    var PH = H_MM;
    var ytop = MARG + 1.5;

    function Y(mt) { return PH - mt; }
    function txt(x, mt, s, font, size, align) {
      font = font || 'helvetica'; size = size || 6.5;
      var amap = { l: 'left', c: 'center', r: 'right', j: 'justify' };
      align = amap[align] || align || 'left';
      doc.setFont(font, size);
      doc.setTextColor(0, 0, 0);
      doc.text(String(s == null ? '' : s), x, Y(mt), { align: align });
    }
    function wrapped(x, mt, s, font, size, lead, wmm) {
      font = font || 'helvetica'; size = size || 6.0; lead = lead || 2.2;
      wmm = (wmm == null) ? (W_MM - 2 * MARG) : wmm;
      doc.setFont(font, size);
      var yy = mt;
      var linhas = doc.splitTextToSize(String(s || ''), wmm);
      for (var i = 0; i < linhas.length; i++) {
        doc.text(linhas[i], x, Y(yy));
        yy += lead;
      }
      return yy;
    }
    function rule(mt, x0, x1, w) {
      x0 = (x0 == null) ? MARG : x0; x1 = (x1 == null) ? (W_MM - MARG) : x1; w = w || 0.5;
      doc.setLineWidth(w);
      doc.line(x0, Y(mt), x1, Y(mt));
    }

    // título
    txt(W_MM / 2, ytop, 'DACE  —  DECLARAÇÃO AUXILIAR DE CONTEÚDO ELETRÔNICA', 'helvetica', 8.5, 'center');
    ytop += 3.4; rule(ytop, null, null, 0.7); ytop += 2.0;

    // cabeçalho: Nº + SÉRIE
    doc.setFont('helvetica', 6.5); doc.setTextColor(0, 0, 0);
    doc.text('Nº:', MARG * 1, Y(ytop));
    doc.text(f.num || '', (MARG + 9) * 1, Y(ytop));
    txt(W_MM / 2, ytop, 'SÉRIE: ' + (f.serie || ''), 'helvetica', 6.5, 'center');
    ytop += 2.5;

    // chDCe em texto
    doc.setFont('courier', 6.2); doc.setTextColor(0, 0, 0);
    doc.text(f.chdce || '', (W_MM / 2) * 1, Y(ytop), { align: 'center' });
    ytop += 2.2;

    // código de barras 1D
    if (f.chdce) {
      var b = gerarBarras(f.chdce);
      var bw = b.canvas.width, bh = b.canvas.height;
      var nat_w = bw / b.dpi * 25.4;
      var nat_h = bh / b.dpi * 25.4;
      if (nat_w > (W_MM - 2 * MARG)) {
        var scale = (W_MM - 2 * MARG) / nat_w;
        nat_w *= scale; nat_h *= scale;
      }
      var bx = (W_MM - nat_w) / 2.0;
      doc.addImage(b.canvas.toDataURL('image/png'), 'PNG', bx, Y(ytop + nat_h), nat_w, nat_h);
      ytop += nat_h + 1.0;
      txt(W_MM / 2, ytop, 'CHDCE', 'helvetica', 5.2, 'center');
      ytop += 1.8;
    }

    // data / modalidade / protocolo
    txt(MARG, ytop, 'Data emissão: ' + (f.emissao || ''));
    txt(W_MM - MARG, ytop, 'Modalidade: ' + (f.modalidade || ''), 'helvetica', 6.5, 'right');
    ytop += 2.3;
    txt(MARG, ytop, 'Protocolo: ' + (f.protocolo || ''));
    ytop += 2.6; rule(ytop, null, null, 0.4); ytop += 1.8;

    // blocos de identificação
    function bloco(titulo, d) {
      txt(MARG, ytop, titulo, 'helvetica', 6.8); ytop += 2.2;
      LABELS_ID.forEach(function (lab) {
        var v = d[lab];
        if (v === undefined || v === null || v === '') return;
        ytop = wrapped(MARG, ytop, lab + ': ' + v, 'helvetica', 6.0, 2.3, W_MM - 2 * MARG);
      });
      ytop += 0.8;
    }
    bloco('REMETENTE (USUÁRIO EMITENTE)', f.remetente);
    bloco('DESTINATÁRIO', f.destinatario);
    bloco('TRANSPORTADORA', f.transportadora);
    rule(ytop, null, null, 0.4); ytop += 1.8;

    // tabela de bens
    txt(MARG, ytop, 'BENS / MERCADORIAS', 'helvetica', 6.8); ytop += 2.4;
    var col_item = 7.0, col_desc = 56.0, col_qtd = 9.0, col_val = 13.0;
    var x_i = MARG, x_d = x_i + col_item, x_q = x_d + col_desc, x_v = x_q + col_qtd;
    doc.setFont('helvetica', 6.2); doc.setTextColor(0, 0, 0);
    doc.text('ITEM', x_i * 1, Y(ytop));
    doc.text('DESCRIÇÃO', x_d * 1, Y(ytop));
    doc.text('QTDE', (x_q + col_qtd) * 1, Y(ytop), { align: 'right' });
    doc.text('VALOR R$', (x_v + col_val) * 1, Y(ytop), { align: 'right' });
    ytop += 2.3; rule(ytop, null, null, 0.4); ytop += 0.6;
    f.bens.forEach(function (b) {
      doc.setFont('helvetica', 6.2); doc.setTextColor(0, 0, 0);
      doc.text(b.item, x_i * 1, Y(ytop));
      doc.text(b.desc, x_d * 1, Y(ytop));
      doc.text(b.qtde, (x_q + col_qtd) * 1, Y(ytop), { align: 'right' });
      doc.text(b.valor, (x_v + col_val) * 1, Y(ytop), { align: 'right' });
      ytop += 2.5;
    });
    doc.setFont('helvetica', 6.4); doc.setTextColor(0, 0, 0);
    doc.text('VALOR TOTAL', (MARG + 4) * 1, Y(ytop));
    doc.text(f.total || '', (x_v + col_val) * 1, Y(ytop), { align: 'right' });
    ytop += 2.8; rule(ytop, null, null, 0.4); ytop += 2.0;

    // dados adicionais: QR + observações
    txt(MARG, ytop, 'DADOS ADICIONAIS', 'helvetica', 6.8); ytop += 2.2;
    var obx = MARG + 34.0;
    var qr_size = 30.0;
    if (f.qr_url) {
      var qr = gerarQr(f.qr_url);
      doc.addImage(qr.canvas.toDataURL('image/png'), 'PNG', MARG * 1, Y(ytop + qr_size), qr_size, qr_size);
      txt(MARG + qr_size / 2, ytop + qr_size + 1.0, 'QR-CODE', 'helvetica', 6.0, 'center');
      txt(obx, ytop, 'OBSERVAÇÕES', 'helvetica', 6.0);
      wrapped(obx, ytop + 2.4, f.observacoes || '', 'helvetica', 5.0, 1.8, W_MM - MARG - obx);
      ytop += qr_size + 3.0;
    } else {
      wrapped(MARG, ytop + 2.4, f.observacoes || '', 'helvetica', 5.0, 1.8, W_MM - 2 * MARG);
      ytop += 20;
    }

    return { doc: doc, bCanvas: f.chdce ? gerarBarras(f.chdce).canvas : null, qrCanvas: f.qr_url ? gerarQr(f.qr_url).canvas : null };
  }

  // ---------------------------------------------------------------------------
  // validação da SAÍDA: re-decodifica o que foi gerado (segunda barreira)
  // ---------------------------------------------------------------------------
  function validarSaida(bcCanvas, qrCanvas, bcTexto, qrTexto) {
    return Promise.all([
      bcCanvas ? decodificarImagem(bcCanvas).then(function (r) { return r; }) : Promise.resolve(null),
      qrCanvas ? decodificarImagem(qrCanvas).then(function (r) { return r; }) : Promise.resolve(null)
    ]).then(function (res) {
      var bcOut = res[0], qrOut = res[1];
      var erros = [];
      if (!bcOut) erros.push('código de barras da saída não decodificou');
      else if (bcOut.texto && bcTexto && bcOut.texto !== bcTexto) erros.push('código de barras da saída divergiu do original');
      if (!qrOut) erros.push('QR-CODE da saída não decodificou');
      else if (qrOut.texto && qrTexto && qrOut.texto !== qrTexto) erros.push('QR da saída divergiu do original');
      return erros;
    });
  }

  // ---------------------------------------------------------------------------
  // API principal
  // ---------------------------------------------------------------------------
  function converter(dadosEntrada) {
    // dadosEntrada: ArrayBuffer da DACE
    return carregarPdfJs().then(function (pdfjs) {
      var u8 = dadosEntrada instanceof Uint8Array ? dadosEntrada : new Uint8Array(dadosEntrada);
      return lerPdf(pdfjs, u8);
    }).then(function (numPages) {
      // texto + renderização da página 1
      return new Promise(function (resolve) {
        var pdfjs = global.pdfjsLib;
        pdfjs.getDocument({ data: (dadosEntrada instanceof Uint8Array ? dadosEntrada : new Uint8Array(dadosEntrada)) }).promise
          .then(function (pdf) {
            return Promise.all([
              pdf.getPage(1),
              textoDaPagina(pdfjs, pdf, 1)
            ]).then(function (r) {
              var page = r[0], texto = r[1];
              return paginaParaCanvas(page, 4).then(function (canvas) {
                resolve({ texto: texto, canvas: canvas });
              });
            });
          });
      });
    }).then(function (r) {
      // decodificar códigos do canvas renderizado (barra + QR)
      return decodificarCanvas(r.canvas).then(function (codes) {
        return { texto: r.texto, bc: codes.bc, qr: codes.qr };
      });
    }).then(function (r) {
      var f = parseCampos(r.texto, r.bc, r.qr);
      var v = validar(f, r.bc, r.qr);
      if (v.erros.length) throw erro('DACE inválida: ' + v.erros.join('; '));
      var jsPDF = global.jspdf && global.jspdf.jsPDF;
      if (!jsPDF) throw erro('Biblioteca de PDF (jsPDF) não carregou.');
      var rendered = renderizar(f, null, null, jsPDF);
      // segunda barreira: re-decodificar o que foi gerado
      return validarSaida(rendered.bCanvas, rendered.qrCanvas, r.bc, r.qr).then(function (errosSaida) {
        if (errosSaida.length) throw erro('Falha na validação da etiqueta: ' + errosSaida.join('; '));
        var blob = rendered.doc.output('blob');
        return { blob: blob, avisos: v.avisos, chdce: f.chdce };
      });
    });
  }

  global.DaceEngine = { converter: converter };

  // Exportação para teste (Node) — não afeta o navegador.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      parseCampos: parseCampos, validar: validar, norm: norm, capturarLabel: capturarLabel,
      renderizar: renderizar, gerarBarras: gerarBarras, gerarQr: gerarQr, validarSaida: validarSaida
    };
  }
})(typeof window !== 'undefined' ? window : this);
