#!/usr/bin/env node
/**
 * Teste V10 — Ficha Rápida (criador_ficha_rapida/index.html)
 *
 * A ficha rápida tem duas promessas, e as duas são verificáveis sem navegador:
 *
 *   1. PORTÁTIL — é UM arquivo. Colado em qualquer pasta, ou aberto direto com
 *      duplo clique (file://), ele funciona. Nada de ../assets/, nenhuma fonte
 *      baixada, nenhuma biblioteca. Só o que está dentro do arquivo.
 *   2. PADRÃO — o visual é o da Ficha Técnica, de propósito: mesmos tokens
 *      (--v10-*, --sb-*, --az/--ro/--bd), mesmas classes estruturais (.sec,
 *      .dc-cell, .gt, .gi), mesma grade PP…7G, mesmo menu lateral (.sb-*). Isso
 *      é comparado AQUI, contra os arquivos reais do sistema — fugir do padrão
 *      passa a falhar em teste, não a depender de alguém reparar.
 *
 * O resto cobre o comportamento: a conta da grade, o encaixe da arte (a mesma
 * função para tela e PNG), o armazenamento numa única chave localStorage com o
 * prefixo vooalto_ (é o que faz ela entrar no backup e no zerar_dados sem
 * mexer em nenhum outro módulo), o tema só na interface, a impressão e o PNG
 * desenhado à mão — que eu checo em BYTES de download, porque "tem <canvas>"
 * não prova que o PNG sai.
 *
 * jsdom não tem canvas real: eu forjo getContext/toDataURL (o repo já usa
 * @napi-rs/canvas em tools/_canvas_jsdom.js; aqui basta o contexto falso — o
 * objetivo é provar que o desenho roda inteiro e produz imagem).
 *
 * Rodar: node tests/test_ficha_rapida_v10.js   (sem dependências externas)
 */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const RAIZ = path.resolve(__dirname, '..');
const CAMINHO = path.join(RAIZ, 'ATUALIZACAO_V10/criador_ficha_rapida/index.html');
const CAMINHO_FICHA = path.join(RAIZ, 'ATUALIZACAO_V10/criador_ficha_tecnica/index.html');
const CAMINHO_TEMA = path.join(RAIZ, 'ATUALIZACAO_V10/assets/tema-v10.css');
if (!fs.existsSync(CAMINHO)) { console.error('módulo não encontrado:', CAMINHO); process.exit(1); }
const html = fs.readFileSync(CAMINHO, 'utf8');
const htmlFicha = fs.readFileSync(CAMINHO_FICHA, 'utf8');
const cssTema = fs.readFileSync(CAMINHO_TEMA, 'utf8');

/* O arquivo embute a logo e a Poppins em base64, e esses blobs contêm
   sequências que se parecem com código (`mkeG`, `cep`, `/*`). Toda sonda de
   IDENTIFICADOR roda sobre texto limpo: base64 → placeholder, comentários
   HTML/CSS/JS → espaço. O texto cru fica para o que é byte de verdade
   (portabilidade). */
function limpa(txt) {
  var semBlob = txt.replace(/data:[a-z0-9+/.\-]+;base64,[a-z0-9+/=]+/gi, 'DATA_URI');
  var semHtml = semBlob.replace(/<!--[\s\S]*?-->/g, ' ');
  return semHtml
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, function (m) { return m.replace(/\/\*[\s\S]*?\*\//g, ' '); })
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, function (m) { return m.replace(/\/\*[\s\S]*?\*\//g, ' '); });
}
const codigo = limpa(html);
/* Vista sem a CSS: varredura de ESCOPO pergunta o que o módulo MOSTRA e FAZ
   (markup + script). Dentro da CSS, "border-color" e "caret-color" são
   propriedades, não campos de produto — incluir a CSS geraria falso positivo. */
const logica = limpa(html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' '));
/* O CSS sem comentários, mas com os data: intactos — para medir url(...). */
const cssBruto = (html.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || []).join('\n').replace(/\/\*[\s\S]*?\*\//g, ' ');

let ok = 0, fail = 0;
function verifica(cond, nome, extra) {
  if (cond) { ok++; console.log('  ✓ ' + nome); }
  else { fail++; console.log('  [FAIL] ' + nome + (extra ? '  -> ' + String(extra).slice(0, 160) : '')); }
}
function grupo(t) { console.log('\n── ' + t); }
function espera(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function carrega(url, montarAntes) {
  const erros = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', function (e) { erros.push(String((e.detail && e.detail.message) || e.message)); });
  const dom = new JSDOM(html, {
    url: url || 'http://localhost:4800/',
    runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.__erros = erros;
      w.addEventListener('error', function (e) { erros.push(String(e.message)); });
      try { w.localStorage.setItem('vooalto_tema', 'claro'); } catch (e) {}
      if (montarAntes) montarAntes(w);
    }
  });
  return dom;
}
/* O módulo se inicializa no DOMContentLoaded, que o jsdom dispara depois do
   construtor. Sem esperar, todo teste de DOM veria uma folha vazia. */
async function abre(url, antes) {
  const dom = carrega(url, antes);
  await espera(20);
  verifica(dom.window.__erros.length === 0, 'abrir a ficha rápida não gera erro de página', dom.window.__erros.join(' | '));
  return dom;
}
function fire(el, tipo) { el.dispatchEvent(new (el.ownerDocument.defaultView.Event)(tipo, { bubbles: true, cancelable: true })); }
function clique(el) {
  const w = el.ownerDocument.defaultView;
  el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true, view: w }));
}
function forgeCanvas(w, opts) {
  opts = opts || {};
  w.HTMLCanvasElement.prototype.getContext = function (tipo) {
    if (String(tipo).indexOf('2d') !== 0) return null;
    const calls = w.__calls = w.__calls || [];
    return {
      canvas: this, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left',
      textBaseline: '', globalAlpha: 1, imageSmoothingQuality: '', shadowColor: '', shadowBlur: 0,
      setTransform: function () { calls.push('setTransform'); },
      fillRect: function () { calls.push('fillRect'); }, strokeRect: function () { calls.push('strokeRect'); },
      clearRect: function () { calls.push('clearRect'); },
      beginPath: function () {}, closePath: function () {}, moveTo: function () {}, lineTo: function () {},
      quadraticCurveTo: function () {}, arc: function () { calls.push('arc'); }, rect: function () {},
      fill: function () { calls.push('fill'); }, stroke: function () { calls.push('stroke'); }, clip: function () { calls.push('clip'); },
      save: function () {}, restore: function () {}, translate: function () {}, rotate: function () {}, scale: function () {},
      fillText: function (t) { calls.push('fillText'); }, strokeText: function () {},
      measureText: function (t) { return { width: String(t == null ? '' : t).length * 6 }; },
      drawImage: function () { calls.push('drawImage'); },
      createLinearGradient: function () { return { addColorStop: function () {} }; },
      setLineDash: function () {}
    };
  };
  w.HTMLCanvasElement.prototype.toDataURL = function (tipo) {
    return 'data:' + (tipo || 'image/png') + ';base64,QUZFQVRPT0xPRA==';
  };
  /* Dois caminhos de gravação: o navegador moderno devolve Blob; sem Blob o
     módulo cai em data URL. O jsdom não tem canvas de verdade, então eu forjo
     cada um para exercised os dois ramos. */
  if (opts.blob) {
    w.HTMLCanvasElement.prototype.toBlob = function (cb, tipo) {
      const self = this;
      setTimeout(function () { cb(new w.Blob(['PNG-FORJADO'], { type: tipo || 'image/png' })); }, 0);
    };
    w.URL.createObjectURL = function () { return 'blob:ficha-rapida-forjada'; };
    w.URL.revokeObjectURL = function () {};
  } else {
    Object.defineProperty(w.HTMLCanvasElement.prototype, 'toBlob', { value: undefined, writable: true, configurable: true });
  }
}
/* jsdom não baixa imagem nenhuma: sem isto, onload nunca dispara e o PNG
   (que espera logo + arte) não sai nunca. */
function imageQueCarrega(w, natW, natH) {
  /* Tem de ser no protótipo: o construtor Image() do jsdom devolve um elemento
     cujo prototype é HTMLImageElement.prototype, então uma subclass com
     "set src" simplesmente nunca é chamada. */
  const desc = Object.getOwnPropertyDescriptor(w.HTMLImageElement.prototype, 'src');
  Object.defineProperty(w.HTMLImageElement.prototype, 'src', {
    configurable: true,
    get: function () { return desc.get.call(this); },
    set: function (v) {
      desc.set.call(this, v);
      Object.defineProperty(this, 'naturalWidth', { value: natW, configurable: true });
      Object.defineProperty(this, 'naturalHeight', { value: natH, configurable: true });
      const self = this;
      setTimeout(function () { if (typeof self.onload === 'function') self.onload(); }, 0);
    }
  });
}
function baixaDownloads(w) {
  w.__baixas = [];
  Object.defineProperty(w.HTMLAnchorElement.prototype, 'click', {
    value: function () { w.__baixas.push({ href: this.href, download: this.download }); },
    configurable: true, writable: true
  });
}
function qtd(vazio) { const q = {}; ['PP', 'P', 'M', 'G', 'GG', '3G', '4G', '5G', '6G', '7G'].forEach(function (t) { q[t] = 0; }); return Object.assign(q, vazio || {}); }

(async function principal() {

/* ══════════════════════════ 1. PORTABILIDADE ══════════════════════════ */
grupo('portabilidade — um arquivo que se basta');
verifica(!/\bsrc\s*=\s*["']?\.\.\//i.test(html), 'nenhum src="../"');
verifica(!/<link[^>]+href=["']\.\.\//i.test(html), 'nenhum <link> para fora da pasta');
verifica(!/<script[^>]+src=/i.test(codigo), 'nenhum <script src> externo');
verifica(!/<iframe/i.test(html), 'nenhum iframe interno (quem carrega este arquivo é o shell)');
verifica(!/url\((?!['"]?(data:|#)|none)/i.test(cssBruto),
  'todo url(…) do CSS é data: — nada aponta para arquivo de fora',
  cssBruto.match(/url\((?!['"]?(data:|#)|none)[^)]{0,40}/gi));
verifica(!/@import/i.test(cssBruto), 'nenhum @import');
verifica(!/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|unpkg\.com/i.test(html), 'nenhuma fonte ou CDN remota');
verifica(!/https?:\/\//i.test(codigo.replace(/w3\.org/g, '')), 'nenhuma URL de servidor no código',
  codigo.match(/https?:\/\/[^"'\s)]{0,40}/gi));
verifica(/@page\{size:A4;margin:0\}/.test(html), '@page A4 sem margem (como nos outros módulos)');
verifica(/width:794px;height:1123px/.test(codigo), 'a folha é A4: 794×1123 (a medida da Ficha Técnica)');
verifica(/width:210mm!important;height:296mm!important/.test(html), 'na impressão vira papel A4 real');
verifica(/#sidebar[^{]*\{[^}]*display:none!important/.test(html.match(/@media print\{[\s\S]*?\n\}/)[0]) ||
  /#sidebar,\.toast,\.drop[^}]*display:none!important/.test(html), 'o menu lateral não sai no papel');
verifica(!/id="folha"/.test(html) || /class="folha"/.test(html), 'a folha usa a classe .folha do sistema');

grupo('padrão — comparado com a Ficha Técnica e com o tema do sistema');
[
  ['.header', 'a fileira do topo'], ['.hdr-titulo', 'o título da folha'],
  ['.info-lbl', 'o rótulo pequeno do cabeçalho'], ['.info-box', 'a caixa de dado do cabeçalho'],
  ['.sec', 'a seção com borda'], ['.sec-h', 'a barra da seção'], ['.sec-dot', 'o ponto rosa'],
  ['.sec-title', 'o título da seção'], ['.sec-body', 'o corpo da seção'],
  ['.dc-cell', 'a célula de dado'], ['.dc-lbl', 'o rótulo do campo'], ['.dc-inp', 'o campo editável'],
  ['.grade-wrap', 'o invólucro da grade'], ['.grade-tables', 'a mesa da grade'],
  ['.gt', 'a tabela da grade'], ['.gi', 'a célula de quantidade'],
  ['.sb-logo', 'o topo do menu'], ['.sb-logo-icon', 'o quadrado do logo'],
  ['.sb-section-title', 'o título de bloco do menu'], ['.sb-section-desc', 'a descrição do bloco'],
  ['.sb-btn', 'o botão do menu'], ['.sb-btn-label', 'o rótulo do botão'],
  ['.sb-pair', 'o par de botões'], ['.sb-export-row', 'a fileira de saídas'],
  ['.sb-divider', 'o filete do menu'], ['.sb-field', 'a linha de dado do menu'],
  ['.sb-field-label', 'o rótulo da linha de dado'], ['.sb-busca', 'o campo de texto do menu'],
  ['.sb-hint', 'a nota pequena do menu'], ['.sb-footer', 'o pé do menu'],
  ['.sb-footer-btn', 'o botão do pé'], ['.sb-save', 'o botão de guardar'],
  ['.rodape', 'o pé da folha'], ['.rod-marca', 'a marca no pé da folha'],
  ['.rod-linha', 'o fio rosa do pé'], ['.rod-num', 'o resumo no pé da folha']
].forEach(function (par) {
  const cls = par[0].replace(/\./g, '\\.') + '[\\s,{:.]';
  const aqui = new RegExp(cls).test(codigo), la = new RegExp(cls).test(limpa(htmlFicha));
  verifica(la && aqui, 'a classe ' + par[0] + ' (' + par[1] + ') existe na rápida e na Ficha');
});
['--az:#1E2937', '--ro:#D4187A', '--bd:#D1D5DB', '--bg:#F9FAFB', '--tx:#1a1a2e'].forEach(function (v) {
  verifica(codigo.indexOf(v) >= 0 && htmlFicha.indexOf(v) >= 0, 'token da folha igual ao da Ficha: ' + v);
});
['--v10-surface:#ffffff', '--v10-surface-2:#f5f6fb', '--v10-line:rgba(23,23,42,.12)',
 '--v10-t1:#17172a', '--v10-pink:#D4187A', '--v10-shadow:0 18px 50px rgba(20,24,50,.18)',
 '--v10-bg-2:#e3e7f6'].forEach(function (v) {
  verifica(codigo.indexOf(v) >= 0 && cssTema.indexOf(v) >= 0, 'token igual ao assets/tema-v10.css: ' + v);
});
verifica(/html\[data-theme="escuro"\][\s\S]{0,700}?--v10-surface:#0a0d13/.test(codigo),
  'no escuro a interface usa a mesma superfície do sistema');
verifica(/--sb-bg:var\(--v10-surface\)/.test(codigo), 'usa os aliases --sb-* do menu lateral da Ficha');
verifica(/class="dc-inp" id="fCliente" contenteditable="true"/.test(html),
  'o nome do cliente é um .dc-inp contenteditable, como os campos da Ficha');
verifica(/\.gi\.v\{background:var\(--az\);color:#fff/.test(codigo), 'quantidade preenchida vira chip escuro, como na Ficha');
verifica(/TAMANHOS = \['PP', 'P', 'M', 'G', 'GG', '3G', '4G', '5G', '6G', '7G'\]/.test(codigo),
  'são as 10 colunas de tamanho da Ficha Técnica');
verifica(/LINHAS_PADRAO = \['Masculino', 'Baby look fem.', 'Infantil'\]/.test(codigo),
  'são as 3 linhas padrão da Ficha Técnica');
verifica(/@font-face\{font-family:'Poppins';font-style:normal;font-weight:700[^}]*url\(data:font\/woff2;base64,/.test(html),
  'a Poppins do sistema vem embutida em base64 (mesmo arquivo de assets/fonts)');
verifica(/font-family:'Poppins'/.test(codigo), 'a tipografia pedida é Poppins');
verifica(/--v10-paper:#ffffff/.test(codigo) &&
  !/html\[data-theme="escuro"\][\s\S]{0,1200}?--v10-paper:#(?!ffffff)/.test(codigo),
  '--v10-paper é branco e o tema escuro não o redefine');
verifica(/\.folha\{[\s\S]{0,240}?background:var\(--v10-paper\);color:var\(--tx\);color-scheme:light/.test(codigo),
  '.folha usa papel e tinta de papel, com color-scheme:light');
verifica(!/\[data-theme=[^\]]*\][^{]*\.[sfdh]/.test(codigo) ||
  !/\[data-theme=[^\]]*\][^{]*(?:\.folha|\.sec|\.dc-|\.gt|\.gi|\.header)\b/.test(codigo),
  'nenhuma regra de tema alcança o interior da folha');

/* ══════════════════════════ 2. CIDADÃO DO V10 ═════════════════════════ */
grupo('cidadão do V10 — chave, tema e backup');
verifica(/vooalto_ficha_rapida_v1/.test(html), 'usa uma chave com o prefixo vooalto_');
verifica(/var KEY = 'vooalto_ficha_rapida_v1'/.test(codigo) && /lsSet\(KEY/.test(codigo) && /lsGet\(KEY/.test(codigo),
  'uma KEY única, usada tanto no guardar quanto no reler');
verifica((html.match(/vooalto_[a-z0-9_]+/g) || []).filter(function (v, i, a) { return a.indexOf(v) === i; })
  .filter(function (k) { return k !== 'vooalto_ficha_rapida_v1' && k !== 'vooalto_tema' && k !== 'vooalto_theme_v5' && !/^vooalto-(?:theme|carregar|backup|switch|abrir)/.test(k); }).length === 0,
  'não inventou nenhuma outra chave de armazenamento',
  (codigo.match(/vooalto_[a-z0-9_]+/g) || []).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(','));
verifica(/type:\s*'vooalto-theme'/.test(codigo), 'muda o tema do sistema pelo postMessage oficial');
verifica(/'vooalto-theme'/.test(codigo) && /'vooalto-backup-restaurado'/.test(codigo), 'escuta tema e backup restaurado');
verifica(/window\.parent\s*!==\s*window/.test(codigo), 'não posta mensagem para si mesmo (abre sozinho)');
verifica(!/criador_orcamento|criador_recibo|criador_contrato|criador_ficha_tecnica\/index|va3_|va4_|mke[A-Z]/.test(logica),
  'não toca no storage nem no código de outro módulo');
verifica(!/<h1|<h2/i.test(html), 'sem cabeçalho de página — não briga com o topo do shell');
verifica(/data-modulo="ficha_rapida"/.test(html), 'o body declara o próprio data-modulo');

/* ══════════════════════════ 3. PRIMEIRO ABRIR ═════════════════════════ */
grupo('primeiro abrir — folha limpa, sistema no lugar');
{
  const dom = await abre();
  const w = dom.window, d = w.document, q = function (s) { return d.querySelector(s); };
  verifica(!!w.VooaltoFichaRapida, 'expõe window.VooaltoFichaRapida');
  verifica(q('body').getAttribute('data-modulo') === 'ficha_rapida', 'body marcado como ficha_rapida');
  verifica(q('#fCliente').textContent === '' && q('#arteImg').style.display === 'none', 'abre com folha vazia, sem arte');
  verifica(q('#arteVazio').style.display !== 'none', 'a área da arte explica o que fazer quando está vazia');
  verifica(q('#trTot .td-tot').textContent === '', 'sem peças, o total fica em branco (não mostra 0 na folha)');
  verifica(q('#nTotal').textContent === '0', 'o menu mostra 0');
  verifica(/Sem alterações/.test(q('#pesSalvo').textContent), 'começa dizendo que não há nada por guardar');
  verifica(q('#fData').textContent.indexOf('/') > 0, 'data no padrão pt-BR: ' + q('#fData').textContent);
  const sel = q('#iTheme');
  verifica(sel && [...sel.options].map(function (o) { return o.value; }).join(',') === 'claro,escuro',
    'as opções de tema são exatamente Claro e Escuro');
  verifica(d.documentElement.getAttribute('data-theme') === 'claro', 'herdou o tema claro guardado');
  verifica(!q('[data-tema-ficha]'), 'não depende de classe de tema do shell');
  dom.window.close();
}

/* ══════════════════════════ 4. A CONTA DA GRADE ════════════════════════ */
grupo('grade — a soma tem de bater');
{
  const dom = await abre();
  const w = dom.window, d = w.document, q = function (s) { return d.querySelector(s); };
  const todas = function (s) { return [...d.querySelectorAll(s)]; };
  verifica(todas('#tbBody tr').length === 3, 'abre com as 3 linhas da Ficha Técnica');
  verifica(todas('.gt thead th').length === 14, 'cabeçalho: Tamanho + 10 tamanhos + "=" + Total + remover',
    todas('.gt thead th').length);
  verifica(todas('.gt thead th').map(function (t) { return t.textContent.trim(); }).slice(1, 11).join(',') === 'PP,P,M,G,GG,3G,4G,5G,6G,7G',
    'as 10 colunas são exatamente as da Ficha Técnica');
  verifica(todas('.gi').length === 30, 'são 30 células de quantidade (3 × 10)');
  verifica(q('.gt thead th.th-lbl').textContent === 'Tamanho', 'a primeira coluna se chama Tamanho, como na Ficha');
  verifica(q('#trTot .th-lbl').textContent === 'Total', 'a linha de total existe');
  verifica(!!q('#bAddLinha') && !!q('#bAddLinha2'), 'dá para adicionar linha pelo menu e pela folha');

  function linha(i, valores) {
    const campos = todas('#tbBody tr:nth-child(' + (i + 1) + ') .gi');
    w.VooaltoFichaRapida.TAMANHOS.forEach(function (t, k) {
      const campo = campos[k];
      campo.value = String(valores[t] == null ? '' : valores[t]);
      fire(campo, 'input');
    });
  }
  const porLinha = function (i) { return parseInt(q('#tbBody tr:nth-child(' + (i + 1) + ') .td-tot').textContent, 10) || 0; };
  const geral = function () { return parseInt(q('#trTot .td-tot').textContent, 10) || 0; };

  linha(0, { PP: 12, M: 8, '3G': 5 });
  linha(1, { P: 3, GG: 2 });
  linha(2, {});
  verifica(porLinha(0) === 25, 'linha 1 soma 12+8+5 = 25', porLinha(0));
  verifica(porLinha(1) === 5, 'linha 2 soma 3+2 = 5', porLinha(1));
  verifica(porLinha(2) === 0, 'linha vazia soma 0', porLinha(2));
  verifica(geral() === 30, 'o total geral é a soma das linhas', geral());
  const porTamanho = todas('#trTot td').slice(1, 11).map(function (td) { return parseInt(td.textContent, 10) || 0; });
  verifica(porTamanho.join(',') === '12,3,8,0,2,5,0,0,0,0', 'cada tamanho tem seu total na linha de total', porTamanho.join(','));
  verifica(q('#nTotal').textContent === '30', 'o menu mostra o total', q('#nTotal').textContent);
  verifica(q('#fSum').textContent === '30', 'o selo do cabeçalho mostra o total');
  verifica(q('#fGradeInfo').textContent === '30 peças', 'a barra da seção escreve "30 peças"', q('#fGradeInfo').textContent);
  verifica(todas('.gi.v').length === 5, 'as 5 células preenchidas viraram chip escuro', todas('.gi.v').length);
  verifica(q('#rodNum').textContent === '3 linhas · 30 peças', 'o rodapé resume a folha: ' + q('#rodNum').textContent);

  const campoM = q('#tbBody tr:nth-child(1) .gi');
  todas('#tbBody .gi').forEach(function (c) { c.value = ''; fire(c, 'input'); });
  q('#tbBody tr:nth-child(1) .gi').value = '1'; fire(q('#tbBody tr:nth-child(1) .gi'), 'input');
  verifica(q('#fGradeInfo').textContent === '1 peça', '1 usa o singular', q('#fGradeInfo').textContent);

  campoM.value = '-4'; fire(campoM, 'input');
  verifica(geral() === 0, 'negativo vira 0 e não contamina a conta', geral());
  campoM.value = 'abc'; fire(campoM, 'input');
  verifica(geral() === 0, 'letra não entra na soma', geral());
  verifica(todas('.gi').every(function (c) { return c.getAttribute('maxlength') === '4' && c.getAttribute('inputmode') === 'numeric'; }),
    'as células limitam o número a 4 dígitos e abrem teclado numérico no celular');

  const rotulo = q('#tbBody .lbl-row');
  rotulo.value = 'Feminino'; fire(rotulo, 'input');
  verifica(w.VooaltoFichaRapida.estado().grade[0].rotulo === 'Feminino', 'o nome da linha é editável');
  verifica(q('#tbBody .gi').getAttribute('aria-label').indexOf('Feminino') === 0,
    'o rótulo entra no aria-label das células', q('#tbBody .gi').getAttribute('aria-label'));

  clique(q('#bAddLinha'));
  verifica(todas('#tbBody tr').length === 4, 'nova linha adicionada');
  const botaoRemove = q('#tbBody tr:nth-child(4) [data-rm]');
  verifica(!!botaoRemove, 'cada linha tem botão de remover');
  clique(botaoRemove);
  verifica(todas('#tbBody tr').length === 3, 'linha removida, a conta continua de pé');
  verifica(q('#bRemover').disabled === true, 'sem arte, os controles de arte ficam desabilitados');
  dom.window.close();
}

/* ══════════════════════════ 5. GUARDA ═════════════════════════════════ */
grupo('armazenamento — uma chave, autosave, sem servidor');
{
  const url = 'http://localhost:4800/';
  const dom = await abre(url);
  const w = dom.window, d = w.document;
  const chave = function () { return w.localStorage.getItem('vooalto_ficha_rapida_v1'); };
  verifica(!chave(), 'não cria chave vazia antes de qualquer dado');

  d.querySelector('#iCliente').value = 'Marcos Ribeiro';
  fire(d.querySelector('#iCliente'), 'input');
  const campos = [...d.querySelectorAll('#tbBody tr:nth-child(1) .gi')];
  campos[0].value = '10'; fire(campos[0], 'input');
  const c2 = d.querySelector('#tbBody tr:nth-child(2) .gi');
  c2.value = '5'; fire(c2, 'input');
  verifica(w.VooaltoFichaRapida.totalPecas() === 15, 'a conta da sessão fecha em 15', w.VooaltoFichaRapida.totalPecas());
  verifica(/Alterado/.test(d.querySelector('#pesSalvo').textContent), 'enquanto não grava, o menu avisa que alterou');
  verifica(!chave(), 'o autosave é debounced: não grava a cada tecla');
  await espera(700);
  const gravado = chave();
  const salvo = JSON.parse(gravado || '{}');
  verifica(salvo.cliente === 'Marcos Ribeiro', 'guardou o cliente', salvo.cliente);
  verifica(salvo.grade.length === 3 && salvo.grade[0].qtd.PP === 10 && salvo.grade[1].qtd.PP === 5,
    'guardou a grade com os tamanhos certos');
  verifica(/^PP,P,M,G,GG,3G,4G,5G,6G,7G$/.test(Object.keys(salvo.grade[0].qtd).join(',')),
    'a grade guardada usa os 10 tamanhos da Ficha', Object.keys(salvo.grade[0].qtd).join(','));
  verifica(/^\d{4}-\d{2}-\d{2}T/.test(salvo.atualizadoEm || ''), 'guarda timestamp ISO');
  verifica(!/\s/.test('vooalto_ficha_rapida_v1'), 'a chave não tem espaço no nome');
  verifica(Object.keys(w.localStorage).sort().join(',') === 'vooalto_ficha_rapida_v1,vooalto_tema',
    'são exatamente 2 chaves gravadas (a ficha + o tema, que já é do sistema)', Object.keys(w.localStorage).join(','));
  d.querySelector('#bSalvar').click();
  await espera(10);
  verifica(/Guardado/.test(d.querySelector('#pesSalvo').textContent), 'o menu diz Guardado: ' + d.querySelector('#pesSalvo').textContent);
  verifica(/peça/.test(d.querySelector('#fGradeInfo').textContent), 'a folha mostra "15 peças": ' + d.querySelector('#fGradeInfo').textContent);
  dom.window.close();

  /* reabrir com o que foi guardado */
  const dom2 = new JSDOM(html, {
    url: url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(pw) { pw.localStorage.setItem('vooalto_tema', 'claro'); pw.localStorage.setItem('vooalto_ficha_rapida_v1', gravado); }
  });
  await espera(20);
  {
    const w2 = dom2.window, d2 = dom2.window.document;
    verifica(w2.VooaltoFichaRapida.ler() === true, 'reabrir encontra o rascunho guardado');
    w2.VooaltoFichaRapida.render();
    verifica((parseInt(d2.querySelector('#trTot .td-tot').textContent, 10) || 0) === 15, 'reabrir recupera as quantidades');
    verifica(d2.querySelector('#fCliente').textContent === 'Marcos Ribeiro', 'reabrir recupera o nome na folha');
    verifica(d2.querySelector('#iCliente').value === 'Marcos Ribeiro', 'reabrir reabastece o campo do menu');
  }
  dom2.window.close();

  /* cota: se o storage recusar a imagem, o texto ainda guarda */
  const dom3 = new JSDOM(html, {
    url: url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(pw) {
      pw.localStorage.setItem('vooalto_tema', 'claro');
      /* jsdom usa Proxy no Storage: atribuir setItem na instância vira uma
         CHAVE chamada "setItem". Tem de ser no prototype do realm daquela janela. */
      const real = pw.Storage.prototype.setItem;
      pw.Storage.prototype.setItem = function (k, v) {
        if (k === 'vooalto_ficha_rapida_v1' && /imagemDataUrl":"data:image\/(png|jpeg|webp);base64,.{200,}/.test(v)) {
          const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
        }
        return real.call(this, k, v);
      };
    }
  });
  await espera(20);
  {
    const w3 = dom3.window, d3 = dom3.window.document;
    const est = w3.VooaltoFichaRapida.estado();
    est.cliente = 'Cota Cheia';
    est.imagemDataUrl = 'data:image/png;base64,' + 'A'.repeat(4000);
    est.imgConfig = { fit: 'contain', zoom: 100, x: 0, y: 0, nw: 300, nh: 200 };
    verifica(w3.VooaltoFichaRapida.salvar() === true, 'mesmo sem espaço para a arte, guardar dá certo');
    const re = JSON.parse(dom3.window.localStorage.getItem('vooalto_ficha_rapida_v1') || '{}');
    verifica(re.cliente === 'Cota Cheia' && !re.imagemDataUrl, 'o texto sobrevive; a arte não entra no storage');
    verifica(/não coube/.test(d3.querySelector('#toast').textContent), 'a cota é avisada em voz alta: ' + d3.querySelector('#toast').textContent);
  }
  dom3.window.close();
}

/* ══════════════════════════ 6. DADO VELHO ═══════════════════════════ */
grupo('normalizar — dado incompleto, velho ou corrompido não quebra a folha');
{
  const dom = await abre();
  const n = dom.window.VooaltoFichaRapida.normalizar;
  const cheias = function (e) { return e.grade.reduce(function (t, l) { return t + Object.keys(l.qtd || {}).length; }, 0); };
  verifica(n(undefined).grade.length === 3, 'undefined vira as 3 linhas padrão');
  verifica(n(null).cliente === '' && n(null).grade.length === 3, 'null likewise');
  verifica(n({}).grade.length === 3, '{} likewise');
  verifica(n('texto').grade.length === 3 && n([]).grade.length === 3, 'string e array likewise');
  verifica(n({ grade: null }).grade.length === 3 && n({ grade: [] }).grade.length === 3, 'grade vazia volta às 3 linhas');
  verifica(n({ grade: [{}, {}, {}] }).grade.length === 3, 'linhas sem conteúdo não estouram');
  const estranho = n({ grade: [{ rotulo: 'X', qtd: { P: 5, NAO_EXISTE: 9 } }] });
  verifica(/^PP,P,M,G,GG,3G,4G,5G,6G,7G$/.test(Object.keys(estranho.grade[0].qtd).join(',')),
    'chave de tamanho desconhecida é descartada', Object.keys(estranho.grade[0].qtd).join(','));
  verifica(estranho.grade[0].qtd.P === 5, 'valor conhecido sobrevive');
  verifica(n({ grade: Array(40).fill({ qtd: { P: 1 } }) }).grade.length <= 12, '40 linhas são cortadas no teto de 12');
  verifica(n({ grade: [{ qtd: { PP: '12' } }] }).grade[0].qtd.PP === 12, 'número-string entra como número');
  verifica(n({ grade: [{ qtd: { PP: -5 } }] }).grade[0].qtd.PP === 0, 'negativo vira 0');
  verifica(n({ grade: [{ qtd: { PP: 1.9 } }] }).grade[0].qtd.PP === 1, 'decimal é truncado (peça não tem meia)');
  verifica(n({ grade: [{ qtd: { PP: 'abc' } }] }).grade[0].qtd.PP === 0, 'letra vira 0');
  /* o formato antigo, com 6 tamanhos, ainda é lido */
  const velho = n({ grade: [{ rotulo: 'Camiseta', qtd: { P: 4, M: 6, GG: 2 } }] });
  verifica(velho.grade[0].qtd.P === 4 && velho.grade[0].qtd.GG === 2 && velho.grade[0].qtd['7G'] === 0,
    'grade antiga de 6 tamanhos continua somando nas colunas novas');
  verifica(n({ imgConfig: { fit: 'stretch' } }).imgConfig.fit === 'contain', 'fit inválido volta para contain');
  verifica(n({ imgConfig: { zoom: 9999 } }).imgConfig.zoom === 300, 'zoom fora do intervalo é limitado');
  verifica(n({ imgConfig: { x: 'zzz' } }).imgConfig.x === 0, 'x inválido é 0');
  const longe = n({ imgConfig: { x: -1e6, y: 1e6 } });
  verifica(longe.imgConfig.x >= -100 && longe.imgConfig.y <= 100, 'fora dos limites: a imagem não desaparece da folha');
  verifica(n({ imagemDataUrl: 'javascript:alert(1)' }).imagemDataUrl === '', 'imagem que não é data:image é recusada');
  verifica(n({ cliente: 'x'.repeat(900) }).cliente.length <= 300, 'cliente gigante é cortado');
  verifica(n({ cliente: 123 }).cliente === '', 'cliente que não é string some');
  verifica(cheias(n({ grade: [{ rotulo: 'Baby', qtd: { PP: 1 } }] })) === 10, 'cada linha fica com os 10 tamanhos');
  verifica(n({}).atualizadoEm === '' && typeof n({}).imgConfig === 'object', 'campos faltantes ganham padrão');
  dom.window.close();
}

/* ══════════════════════════ 7. ENCAIXE DA ARTE ═══════════════════════ */
grupo('a imagem presa à área da arte');
{
  const dom = await abre();
  const w = dom.window, d = w.document;
  const dims = w.VooaltoFichaRapida.dimsArte;
  const cfg = function (o) { return Object.assign({ fit: 'contain', zoom: 100, x: 0, y: 0 }, o || {}); };
  verifica(w.VooaltoFichaRapida.KEY === 'vooalto_ficha_rapida_v1', 'a KEY exposta é a única chave');
  verifica(/desenharSec/.test(codigo) && /desenharGrade/.test(codigo) && /drawImage/.test(codigo),
    'o PNG desenha as seções e a grade à mão (sem html2canvas)');
  verifica(/geometriaFolha/.test(codigo), 'a planta da folha vive num único lugar (CSS e PNG iguais)');
  verifica(/desenharRodape/.test(codigo), 'tem renderizador do rodapé');
  verifica(/roundRect/.test(codigo), 'o PNG desenha os chips da grade arredondados, como na tela');

  const c1 = dims(2000, 1000, 500, 400, cfg({ fit: 'contain' }));
  verifica(Math.abs(c1.w / c1.h - 2) < 0.01, 'contain preserva a proporção', (c1.w / c1.h).toFixed(3));
  verifica(c1.w <= 500.01 && c1.h <= 400.01, 'contain cabe inteiro no retângulo', Math.round(c1.w) + '×' + Math.round(c1.h));
  const c2 = dims(2000, 1000, 500, 400, cfg({ fit: 'cover' }));
  verifica(c2.w >= 500 && c2.h >= 400, 'cover preenche o retângulo', Math.round(c2.w) + '×' + Math.round(c2.h));
  verifica(Math.abs(c2.w / c2.h - 2) < 0.01, 'cover também preserva a proporção');
  const c3 = dims(100, 100, 500, 400, cfg({ fit: 'contain' }));
  verifica(c3.w > 100 && c3.h <= 400.01 && c3.w <= 500.01,
    'contain amplia imagem pequena até a caixa, sem cortá-la', Math.round(c3.w) + '×' + Math.round(c3.h));
  verifica(Math.abs(dims(500, 400, 500, 400, cfg({ zoom: 150 })).w - 750) < 0.5, 'zoom 150% amplia 1,5×');
  verifica(Math.abs(dims(500, 400, 500, 400, cfg({ zoom: 50 })).w - 250) < 0.5, 'zoom 50% reduz à metade');
  const base = dims(1000, 800, 500, 400, cfg({ fit: 'contain' }));
  const mov = dims(1000, 800, 500, 400, cfg({ fit: 'contain', x: 20, y: -10 }));
  verifica(Math.abs((mov.x - base.x) - 100) < 0.5, 'x é porcentagem da largura do retângulo', Math.round(mov.x - base.x));
  verifica(Math.abs((mov.y - base.y) + 40) < 0.5, 'y é porcentagem da altura', Math.round(mov.y - base.y));
  const c0 = dims(0, 0, 500, 400, cfg({ fit: 'contain' }));
  verifica(isFinite(c0.w) && isFinite(c0.h) && c0.w > 0, 'sem dimensão não divide por zero', Math.round(c0.w) + '×' + Math.round(c0.h));
  verifica(/x\.clip\(\)|ctx\.clip\(\)/.test(codigo) && /\.rect\(box\.x/.test(codigo), 'o PNG recorta no retângulo: nada vaza para fora');

  verifica(!!d.querySelector('#arte'), 'a área da arte é uma seção da folha');
  const fa = d.querySelector('#fArte');
  verifica(!!fa && fa.getAttribute('accept') === 'image/*', 'o seletor de arquivo aceita só imagem');
  verifica(/dragenter/.test(codigo) && /'drop'/.test(codigo) && /addEventListener\('paste'/.test(codigo),
    'entra imagem por botão, arrastar-e-soltar e Ctrl+V');
  verifica(/otimizar/.test(codigo) && /LIMITE_LADO = 1400/.test(codigo), 'a imagem é reduzida antes de guardar');
  const img = d.querySelector('#arteImg');
  img.setAttribute('src', 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==');
  Object.defineProperty(img, 'naturalWidth', { value: 2000, configurable: true });
  Object.defineProperty(img, 'naturalHeight', { value: 1000, configurable: true });
  w.VooaltoFichaRapida.estado().imagemDataUrl = img.getAttribute('src');
  w.VooaltoFichaRapida.estado().imgConfig = { fit: 'contain', zoom: 100, x: 0, y: 0, nw: 2000, nh: 1000 };
  w.VooaltoFichaRapida.render();
  const est = d.querySelector('#arteImg').style;
  verifica(/px$/.test(est.width || ''), 'a imagem é posicionada em pixels calculados, não object-fit', est.width);
  verifica(est.width && Math.abs(parseFloat(est.height) / parseFloat(est.width) - 0.5) < 0.01,
    'o desenho na tela mantém a proporção 2:1', est.width + ' × ' + est.height);
  const caixa = d.querySelector('#arte').offsetWidth || 0;
  verifica(parseFloat(est.height) <= 1000 && (caixa === 0 || parseFloat(est.width) <= caixa + 1),
    'a arte cabe dentro do retângulo na tela', est.width + ' vs caixa ' + caixa);
  verifica(d.querySelector('#arteVazio').style.display === 'none', 'some o aviso de folha sem arte');
  verifica(/conter/.test(d.querySelector('#fArteInfo').textContent),
    'a barra da seção informa o encaixe: ' + d.querySelector('#fArteInfo').textContent);
  w.VooaltoFichaRapida.estado().imgConfig.fit = 'cover';
  w.VooaltoFichaRapida.render();
  verifica(d.querySelector('#bCover').getAttribute('aria-pressed') === 'true', 'o botão de encaixe reflete o estado');
  dom.window.close();
}

/* ══════════════════════════ 8. TEMA E BACKUP ═════════════════════════ */
grupo('tema só na interface — a folha é sempre papel');
{
  const url = 'http://localhost:4800/';
  const dom = new JSDOM(html, {
    url: url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) { w.localStorage.setItem('vooalto_tema', 'escuro'); }
  });
  await espera(20);
  const w = dom.window, d = dom.window.document;
  verifica(d.documentElement.getAttribute('data-theme') === 'escuro', 'herdou o tema escuro do sistema');
  verifica(/--v10-surface:#0a0d13/.test(codigo) && /\.folha\{[\s\S]{0,240}?background:var\(--v10-paper\)/.test(codigo),
    'no escuro a folha continua branca: o papel não tem tema');
  verifica(d.querySelector('#iTheme').value === 'escuro', 'o seletor acompanha o tema herdado');
  verifica(d.querySelector('#iTheme').options.length === 2, 'só duas opções de tema (a regra do V10)');
  d.querySelector('#iCliente').value = 'Ana Lima';
  fire(d.querySelector('#iCliente'), 'input');
  await espera(700);
  w.localStorage.setItem('vooalto_ficha_rapida_v1', JSON.stringify({ cliente: 'De Outro Backup', grade: [{ rotulo: 'Masculino', qtd: { M: 4 } }] }));
  w.postMessage({ type: 'vooalto-backup-restaurado' }, url);
  await espera(30);
  verifica(d.querySelector('#fCliente').textContent === 'De Outro Backup', 'backup restaurado relê a ficha', d.querySelector('#fCliente').textContent);
  verifica((parseInt(d.querySelector('#trTot .td-tot').textContent, 10) || 0) === 4, 'a grade restaurada entra na conta');
  verifica(/restaurado/.test(d.querySelector('#toast').textContent), 'o menu avisa que veio do backup');
  d.querySelector('#iTheme').value = 'claro';
  fire(d.querySelector('#iTheme'), 'change');
  verifica(d.documentElement.getAttribute('data-theme') === 'claro', 'trocar o seletor reaplica o tema');
  verifica(w.localStorage.getItem('vooalto_tema') === 'claro', 'a troca grava vooalto_tema (a chave canônica do sistema)');
  /* tema vindo do shell */
  w.postMessage({ type: 'vooalto-theme', theme: 'escuro' }, url);
  await espera(20);
  verifica(d.documentElement.getAttribute('data-theme') === 'escuro', 'obedece vooalto-theme mandado pelo shell');
  w.postMessage({ type: 'vooalto-theme', theme: 'oxford' }, url);
  await espera(20);
  verifica(d.documentElement.getAttribute('data-theme') === 'escuro', 'tema antigo do V7 vira escuro');
  dom.window.close();
}

/* ══════════════════════════ 9. SAÍDA ═════════════════════════════════ */
grupo('saída — imprimir/PDF pelo navegador e PNG nativo');
verifica(/window\.print\(\)/.test(codigo), 'imprime pelo diálogo nativo do navegador');
verifica(!/openpdfmake|createPdf|pdfmake/.test(logica), 'não traz biblioteca de PDF (o PDF é o diálogo do navegador)');
{
  const dom = await abre('http://localhost:4800/', function (w) { forgeCanvas(w, { blob: true }); imageQueCarrega(w, 2000, 1000); baixaDownloads(w); });
  const w = dom.window, d = dom.window.document;
  d.querySelector('#iCliente').value = 'Studio Pilates Ana';
  fire(d.querySelector('#iCliente'), 'input');
  const campos = [...d.querySelectorAll('#tbBody tr:nth-child(1) .gi')];
  campos[0].value = '20'; fire(campos[0], 'input');
  const c3 = d.querySelector('#tbBody tr:nth-child(3) .gi');
  c3.value = '8'; fire(c3, 'input');
  const est = w.VooaltoFichaRapida.estado();
  est.imagemDataUrl = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
  est.imgConfig = { fit: 'cover', zoom: 120, x: 5, y: -3, nw: 2000, nh: 1000 };
  w.VooaltoFichaRapida.render();
  await espera(30);
  d.querySelector('#bPng').click();
  await espera(60);
  const pngs = (w.__baixas || []).filter(function (b) { return /^(blob:|data:image\/png)/.test(b.href || ''); });
  verifica(pngs.length === 1, 'o PNG sai pelo caminho moderno (canvas.toBlob → blob:)', (w.__baixas || []).map(function (b) { return (b.href || '').slice(0, 26); }).join(' | '));
  verifica(/^ficha-rapida-studio-pilates-ana\.png$/.test((pngs[0] || {}).download || ''),
    'o nome do arquivo vem do cliente, sem acento nem espaço', (pngs[0] || {}).download);
  const calls = w.__calls || [];
  verifica(calls.indexOf('setTransform') >= 0, 'o canvas é escalado 2× antes de desenhar');
  verifica(calls.filter(function (c) { return c === 'fillRect'; }).length >= 12, 'o PNG pinta o papel, as seções e os chips da grade', calls.filter(function (c) { return c === 'fillRect'; }).length);
  verifica(calls.indexOf('drawImage') >= 2, 'o PNG desenha a logo e a arte', calls.filter(function (c) { return c === 'drawImage'; }).length);
  verifica(calls.indexOf('clip') >= 1, 'o PNG recorta a arte no retângulo');
  verifica(calls.filter(function (c) { return c === 'fillText'; }).length >= 30, 'o PNG escreve cabeçalho, grade e rodapé', calls.filter(function (c) { return c === 'fillText'; }).length);
  verifica(calls.indexOf('arc') >= 1, 'o PNG desenha o ponto rosa das seções');
  dom.window.close();
}

/* ══════════════════════════ 10. FILE:// ══════════════════════════════ */
grupo('abrir com duplo clique — file:// tem de funcionar inteiro');
{
  const dom = await abre('file:///C:/Users/ana/Downloads/ficha-rapida/index.html',
    function (w) { forgeCanvas(w); imageQueCarrega(w, 1200, 900); baixaDownloads(w); });   /* sem toBlob: cai em data URL */
  const w = dom.window, d = dom.window.document;
  verifica(!!w.VooaltoFichaRapida, 'o módulo sobe sem servidor');
  const cel = d.querySelector('#tbBody tr:nth-child(1) .gi');
  cel.value = '7'; fire(cel, 'input');
  const cel3 = d.querySelector('#tbBody tr:nth-child(3) .gi');
  cel3.value = '8'; fire(cel3, 'input');
  verifica(w.VooaltoFichaRapida.totalPecas() === 15, 'continua contando sem servidor', w.VooaltoFichaRapida.totalPecas());
  d.querySelector('#bPng').click();
  await espera(50);
  verifica((w.__baixas || []).some(function (b) { return /^data:image\/png/.test(b.href || ''); }),
    'sem toBlob o módulo cai no data URL e o PNG sai mesmo assim, sem servidor');
  /* Em file:// a origin é nula e o jsdom não entrega localStorage nenhum — é o
     pior caso possível para o módulo: ele tem de continuar contando, desenhando
     e AVISAR que não guardou, em vez de fingir que guardou. */
  const deu = w.VooaltoFichaRapida.salvar();
  verifica(deu === false, 'sem storage o guardar devolve false (não mente)', deu);
  verifica(w.__erros.length === 0, 'e nada quebra por falta de storage', w.__erros.join(' | '));
  verifica(/sem armazenamento/.test(d.querySelector('#pesSalvo').textContent),
    'o menu admite que não há onde guardar: ' + d.querySelector('#pesSalvo').textContent);
  verifica(/não deixou guardar/.test(d.querySelector('#toast').textContent),
    'e diz o que fazer: ' + d.querySelector('#toast').textContent);
  verifica(!/fetch\(|XMLHttpRequest|WebSocket/.test(logica), 'não faz nenhuma chamada de rede');
  dom.window.close();
}

/* ══════════════════════════ 11. ESCOPO NEGATIVO ══════════════════════ */
grupo('escopo — nada do que NÃO foi pedido voltou pela janela');
/* A especificação é mínima de propósito. Cada linha abaixo é um campo, painel
   ou comportamento de OUTRO módulo que a ficha rápida tem de continuar sem. */
[
  ['tecido', /tecido\b|malha\s*pima|algod[oõ]o|composi[cç][aã]o|gramatura/i],
  ['cor da peça', /(^|[^a-z])cor\b/i],
  ['paleta de cores', /paleta|swatch|corHex|escolherCor|colorPicker/i],
  ['gabarito de medidas', /gabarito|tabela\s+de\s+medidas|tabelaMed|medidasTitulo/i],
  ['observações', /observac|campoLivre|anotac|descricaoLivre/i],
  ['prazo e previsão', /prazo|venciment|entrega|aprovac|dtAprov|dtEntreg|agenda|previs/i],
  ['numeração na nuvem', /nuvem|reservar_numero|numeracao|numeroNuvem|\bva4_/i],
  ['assinatura', /assinatur|rubrica/i],
  ['separador de estoque', /separador|etiqueta|estoque/i],
  ['aviso de costura', /aviso de|franja|costura preta/i],
  ['CEP', /\bcep\b|viacep|endere[cç]o\b|bairro|telefone|whatsapp/i],
  ['OCR e importação de PDF', /\bocr\b|recognize|tesseract|pdfjs|importaPDF|importaRecibo/i],
  ['biblioteca de exportação', /html2canvas|pdfmake|jspdf|domtocanvas/i],
  ['serviço de nuvem', /supabase|firebase|\bfetch\s*\(|XMLHttpRequest|WebSocket|\baxios\b/i],
  ['camadas e desenho', /camadas|layer|gabarito|vetor|svgEditor/i]
].forEach(function (par) {
  const hits = (logica.match(par[1]) || []).slice(0, 3);
  verifica(hits.length === 0, 'não tem ' + par[0], hits.join(', '));
});
{
  const dom = await abre();
  const ids = [...dom.window.document.querySelectorAll(
    'input[type=text],input[type=search],input[type=email],input[type=tel],input[type=url],input[type=number],input[type=password],textarea,select,[contenteditable="true"]'
  )].map(function (n) { return n.id; }).filter(Boolean).sort();
  verifica(ids.join(',') === 'fCliente,iCliente,iTheme',
    'campos com dado: só o cliente (na folha e no menu) e o tema', ids.join(','));
  verifica(!dom.window.document.querySelector('#fTecido,#fCor,#fObservacao,#fPrazo,#fMedidas,#fAssinatura,#fEndereco'),
    'nenhum id de campo de outro módulo apareceu');
  verifica(dom.window.document.querySelectorAll('.sec').length === 3,
    'a folha tem exatamente 3 seções: cliente, arte, grade', dom.window.document.querySelectorAll('.sec').length);
  dom.window.close();
}

console.log('\n' + (fail === 0 ? '✅' : '❌') + ' ' + ok + ' verificações OK, ' + fail + ' falhas');
process.exit(fail ? 1 : 0);

})().catch(function (e) { console.error('ERRO NO TESTE:', (e && e.stack) || e); process.exit(1); });
