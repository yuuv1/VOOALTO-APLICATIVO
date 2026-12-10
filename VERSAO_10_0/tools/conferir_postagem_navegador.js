/* ══ V10.22 — conferência do módulo de Postagem no "navegador" ═══════════════
 *
 * Este script carrega a TELA REAL do módulo (criador_etiqueta_postagem/
 * index.html) dentro de um jsdom com:
 *   - o mesmo pdf.js que o navegador carrega (assets/pdf/pdf.min.js);
 *   - canvas de verdade (@napi-rs/canvas), para o ZXing conseguir ler os
 *     pixels do símbolo 2D e do QR;
 *   - o jsPDF, o JsBarcode e o QRCode locais.
 *
 * Ou seja: é o MESMO caminho do navegador, do "arrastar o PDF" até o PDF
 * pronto para a ZD220 e o ZPL — só que automatizado.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { ReadableStream, WritableStream, TransformStream } = require('stream/web');
const { Blob } = require('buffer');

const RAIZ = path.join(__dirname, '..');
const NPM = path.join(RAIZ, 'node_modules');
const BASE = path.join(RAIZ, 'ATUALIZACAO_V10');
const NP = require(path.join(NPM, '@napi-rs/canvas'));

/* O jsdom usa o pacote "canvas" se ele existir. Apontamos esse nome para o
   @napi-rs/canvas (binários prontos, sem compilar nada) — com o shim que
   resolve a diferença de `ctx.canvas`. */
const SHIM_CANVAS = require('./_canvas_jsdom');
const carregarOriginal = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'canvas') return SHIM_CANVAS;
  return carregarOriginal.apply(this, arguments);
};

const { JSDOM, ResourceLoader, VirtualConsole } = require(path.join(NPM, 'jsdom'));

class Local extends ResourceLoader {
  fetch(url) {
    try {
      const u = new URL(url);
      if (u.hostname === 'localhost' || u.hostname === '' || u.hostname === '127.0.0.1') {
        const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
        const p = path.resolve(BASE, rel);
        if (p.startsWith(BASE) && fs.existsSync(p) && fs.statSync(p).isFile()) {
          return Promise.resolve(fs.readFileSync(p));
        }
      }
    } catch (e) { }
    return null;
  }
}

const html = fs.readFileSync(path.join(BASE, 'criador_etiqueta_postagem/index.html'), 'utf-8');
const vc = new VirtualConsole();
vc.on('jsdomError', e => console.log('  [jsdom] ' + e.message));

const dom = new JSDOM(html, {
  url: 'http://localhost:4800/criador_etiqueta_postagem/index.html',
  runScripts: 'dangerously', pretendToBeVisual: true, resources: new Local(), virtualConsole: vc,
  beforeParse(w) {
    w.matchMedia = q => ({ matches: false, media: q, addListener() { }, removeListener() { }, addEventListener() { }, removeEventListener() { } });
    w.print = () => { w.__imprimiu = true; };
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    w.ReadableStream = ReadableStream; w.WritableStream = WritableStream; w.TransformStream = TransformStream;
    w.Blob = Blob;
    w.structuredClone = structuredClone;
    w.Image = NP.Image;
    w.URL.createObjectURL = () => 'blob:mock';
    w.URL.revokeObjectURL = () => { };
    w.fetch = async () => ({ ok: false, status: 404, text: async () => '' });
    w.FileReader = class {
      readAsArrayBuffer(f) { this.result = f.__buf; this.onload && this.onload(); }
    };
    /* A impressão acontece num iframe: o jsdom não dá um contentWindow
       de verdade, então se dá um que sabe "imprimir". */
    Object.defineProperty(w.HTMLIFrameElement.prototype, 'contentWindow', {
      configurable: true,
      get() {
        return { focus() { }, print() { w.__imprimiu = true; } };
      }
    });
    w.addEventListener('error', e => console.log('  [window] ' + (e.message || (e.error && e.error.message))));
    w.addEventListener('unhandledrejection', e => console.log('  [promessa] ' + (e.reason && e.reason.message)));
  }
});
const w = dom.window, d = w.document;
const wait = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
function ok(nome, cond, det) {
  if (cond) { pass++; console.log('  [OK] ' + nome + (det !== undefined ? '  -> ' + JSON.stringify(det).slice(0, 170) : '')); }
  else { fail++; console.log('  [FAIL] ' + nome + (det !== undefined ? '  -> ' + JSON.stringify(det).slice(0, 240) : '')); }
}

(async () => {
  console.log('\n── 1. A tela carrega as bibliotecas LOCAIS ──');
  await wait(2000);
  ok('o pdf.js local carregou', !!w.pdfjsLib);
  ok('o worker do pdf.js está apontado para o arquivo local',
    /assets\/pdf\/pdf\.worker\.min\.js$/.test(w.pdfjsLib.GlobalWorkerOptions.workerSrc),
    w.pdfjsLib.GlobalWorkerOptions.workerSrc);
  ok('o jsPDF carregou', !!(w.jspdf && w.jspdf.jsPDF));
  ok('o JsBarcode carregou', !!w.JsBarcode);
  ok('o gerador de QR carregou', !!w.QRCode);
  ok('o ZXing carregou', !!w.ZXing);
  ok('o motor da etiqueta carregou', !!w.EtiquetaEngine);

  console.log('\n── 2. O PDF entra pela tela (arrastar/soltar) ──');
  /* ARQUIVO=<caminho> confere qualquer etiqueta (inclusive uma real dos
     Correios) — sem o ARQUIVO, usa o exemplo fictício do repositório. */
  const EXEMPLO = path.join(BASE, 'criador_etiqueta_postagem/samples/exemplo_postagem.pdf');
  const ENTRADA = process.env.ARQUIVO || EXEMPLO;
  const ehExemplo = !process.env.ARQUIVO;
  const buf = fs.readFileSync(ENTRADA);
  const arquivo = {
    name: path.basename(ENTRADA), type: 'application/pdf', size: buf.length,
    __buf: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  };
  const input = d.getElementById('file');
  Object.defineProperty(input, 'files', { value: [arquivo], configurable: true });
  input.dispatchEvent(new w.Event('change'));
  await wait(200);
  ok('a tela mostra o nome do arquivo',
    d.getElementById('fiName').textContent === path.basename(ENTRADA),
    d.getElementById('fiName').textContent);
  ok('o botão Gerar ficou disponível', !d.getElementById('btnGerar').disabled);

  console.log('\n── 3. A geração termina sem erro ──');
  w.gerar();
  for (let i = 0; i < 60 && !d.getElementById('preview').classList.contains('show'); i++) await wait(250);
  await wait(1200);
  const aviso = d.getElementById('depsWarn');
  ok('nenhum aviso de erro na tela', aviso.style.display === 'none' || !aviso.textContent.trim(),
    aviso.textContent);
  ok('o status diz que a etiqueta foi gerada',
    /gerada|páginas? de 100×150/i.test(d.getElementById('status').textContent),
    d.getElementById('status').textContent.trim());
  ok('a prévia apareceu', d.getElementById('preview').classList.contains('show'));
  ok('a prévia aponta para o PDF gerado', !!d.getElementById('previewFrame').getAttribute('src'),
    d.getElementById('previewFrame').getAttribute('src'));
  ok('o botão de baixar aponta para o PDF', !!d.getElementById('btnBaixar').getAttribute('href'));
  ok('o botão do ZPL está pronto', !!d.getElementById('btnZpl').getAttribute('href'));

  /* Com DUMP=1 a conferência também grava a etiqueta gerada e o ZPL — é
     como se olha a etiqueta pronta antes de mandar para a impressora. */
  if (process.env.DUMP) {
    const res = await w.EtiquetaEngine.converter(new Uint8Array(buf));
    const destino = process.env.DUMP === '1' ? '/tmp' : process.env.DUMP;
    const nome = ehExemplo ? 'etiqueta_final'
      : 'etiqueta_' + path.basename(ENTRADA, '.pdf').replace(/\W+/g, '_');
    fs.writeFileSync(path.join(destino, nome + '.pdf'), Buffer.from(await res.blob.arrayBuffer()));
    fs.writeFileSync(path.join(destino, nome + '.zpl'), res.zpl);
    console.log('  etiqueta e ZPL gravados em ' + destino + ' (' + nome + '.pdf / .zpl)');
  }

  console.log('\n── 4. O que foi lido do PDF aparece na tela ──');
  const linhas = [...d.querySelectorAll('#leituraBody tr')].map(tr => [...tr.children].map(td => td.textContent));
  const valor = (rotulo) => (linhas.find(l => l[0] === rotulo) || [])[1] || '';
  if (ehExemplo) {
    ok('a DACE lida aparece', /88299037/.test(valor('DACE')), valor('DACE'));
    ok('o destinatário lido aparece', /MARIA DE TESTE SILVA/.test(valor('Destinatário')), valor('Destinatário'));
    ok('o remetente lido aparece', /VOO ALTO CONFECCOES/.test(valor('Remetente')), valor('Remetente'));
    ok('o contrato lido aparece', /9988776655/.test(valor('Contrato / serviço')), valor('Contrato / serviço'));
    ok('o rastreio lido aparece', /AP\s?123\s?456\s?789\s?BR/.test(valor('Rastreio')), valor('Rastreio'));
    ok('a chave de acesso aparece', /52261234028316000103990010882990371408540454/.test(valor('Chave de acesso')),
      valor('Chave de acesso'));
    ok('o endereço do destinatário aparece', /RUA EXEMPLO DE TESTE/.test(valor('Endereço (destinatário)')),
      valor('Endereço (destinatário)'));
  } else {
    /* Não é o exemplo: o que interessa é ver o que foi lido. */
    console.log('    DACE .............. ' + valor('DACE'));
    console.log('    Destinatário ...... ' + valor('Destinatário'));
    console.log('    Remetente ......... ' + valor('Remetente'));
    console.log('    Contrato .......... ' + valor('Contrato / serviço'));
    console.log('    Rastreio .......... ' + valor('Rastreio'));
    console.log('    Chave de acesso ... ' + valor('Chave de acesso'));
    console.log('    Endereço ......... ' + valor('Endereço (destinatário)'));
    ok('a etiqueta foi gerada com alguma leitura', valor('Chave de acesso').length > 0 || valor('Rastreio').length > 0,
      valor('Chave de acesso') || valor('Rastreio'));
  }
  const tags = [...d.querySelectorAll('#tags .tag')].map(t => t.textContent);
  console.log('    etiquetas na tela: ' + JSON.stringify(tags));
  ok('o rastreio foi LIDO (código de barras decodificado)',
    tags.some(t => /Rastreio lido/.test(t)), tags);
  ok('o CEP foi LIDO (código de barras decodificado)',
    tags.some(t => /CEP lido/.test(t)), tags);

  console.log('\n── 4b. A opção de DUAS etiquetas (postagem + DACE) ──');
  /* O Correios manda DUAS etiquetas no pacote: uma com o endereço e outra
     com a DACE. A tela tem um controle para escolher isso. */
  ok('a tela tem o controle de formato de impressão',
    !!d.getElementById('modoUma') && !!d.getElementById('modoDupla'));
  ok('o controle começa em "uma etiqueta"',
    d.getElementById('modoUma').checked && !d.getElementById('modoDupla').checked);

  d.getElementById('modoDupla').checked = true;
  w.gerar();
  for (let i = 0; i < 80 && !d.getElementById('preview').classList.contains('show'); i++) await wait(250);
  await wait(1200);
  const statusDupla = d.getElementById('status').textContent;
  const avisoDace = d.getElementById('depsWarn');
  const temChaveDace = /Chave de acesso[\s\S]{0,120}?\d{44}/.test(d.getElementById('leituraBody').textContent);
  if (temChaveDace) {
    ok('o status diz que saíram as páginas de postagem e DACE',
      /postagem \+ DACE/i.test(statusDupla), statusDupla.trim());
  } else {
    /* Sem chave de DACE no PDF: a pessoa precisa ser avisada de que a
       etiqueta da DACE não saiu — senão acha que o documento sumiu. */
    ok('sem chave de DACE a tela avisa que a etiqueta da DACE não saiu',
      /não tem chave de DACE/i.test(avisoDace.textContent), avisoDace.textContent.trim());
  }
  ok('o status conta as PÁGINAS (uma por etiqueta, mais a DACE)',
    /[2-9]\d* páginas/.test(statusDupla), statusDupla.trim());

  /* Com DUAS etiquetas a impressão tem que sair com DUAS folhas: a de
     postagem e a da DACE, cada uma de 100×150 mm. */
  w.imprimir();
  /* A folha de dentro é removida quando a impressão acaba: o srcdoc é
     lido no instante em que ela aparece. */
  let htmlD = '';
  for (let i = 0; i < 40 && !htmlD; i++) {
    await wait(250);
    const folha = [...d.querySelectorAll('iframe')].find(f => f.id === 'superficieImpressao');
    htmlD = (folha && folha.getAttribute('srcdoc')) || '';
  }
  const folhasD = (htmlD.match(/class="folha"/g) || []).length;
  /* Uma folha por PÁGINA do PDF: a de postagem e a da DACE de cada
     etiqueta (duas folhas com uma etiqueta, quatro com duas). */
  const paginasD = parseInt((statusDupla.match(/(\d+)\s+páginas?/) || [])[1] || '0', 10);
  ok('com DACE separada a impressão sai com uma folha por página (postagem + DACE)',
    folhasD === paginasD && folhasD >= 2, { folhas: folhasD, paginas: paginasD });
  ok('a folha de dentro da impressão em duas etiquetas continua em 100×150 mm',
    /@page\s*\{\s*size:100mm\s+150mm;\s*margin:0\s*\}/.test(htmlD) &&
    /\.folha\{width:100mm;height:150mm/.test(htmlD), htmlD.slice(0, 140));

  if (process.env.DUMP) {
    const res = await w.EtiquetaEngine.converter(new Uint8Array(buf), { daceSeparada: true });
    const destino = process.env.DUMP === '1' ? '/tmp' : process.env.DUMP;
    const nome = ehExemplo ? 'etiqueta_dace_separada'
      : 'etiqueta_dace_' + path.basename(ENTRADA, '.pdf').replace(/\W+/g, '_');
    fs.writeFileSync(path.join(destino, nome + '.pdf'), Buffer.from(await res.blob.arrayBuffer()));
    fs.writeFileSync(path.join(destino, nome + '.zpl'), res.zpl);
    console.log('  etiqueta com DACE separada gravada em ' + destino);
  }

  /* Volta para "uma etiqueta" — é o padrão, e o resto da conferência
     roda nele. */
  d.getElementById('modoUma').checked = true;
  d.getElementById('modoDupla').checked = false;
  w.gerar();
  for (let i = 0; i < 80 && !d.getElementById('preview').classList.contains('show'); i++) await wait(250);
  await wait(800);

  console.log('\n── 4c. O painel da Zebra ──');
  /* A Zebra é o caminho de impressão de verdade: o ZPL vai direto para
     a impressora, sem PDF e sem escala adivinhada. */
  ok('a tela carrega o módulo da Zebra', !!w.Zebra);
  ok('o painel tem o botão de conectar', !!d.getElementById('btnConectar'));
  ok('o painel tem o botão de enviar', !!d.getElementById('btnEnviarZebra'));
  ok('o painel tem a etiqueta de teste', !!d.getElementById('btnTesteZebra'));
  ok('o painel tem a opção de imprimir ao gerar', !!d.getElementById('zebraAuto'));
  ok('o painel tem a opção de inverter 180°', !!d.getElementById('zebraInverter'));
  ok('o painel tem a escolha da resolução',
    !!d.getElementById('zebraDpi') && d.getElementById('zebraDpi').value === '203');
  ok('o módulo sabe dizer o que o navegador suporta',
    w.Zebra && w.Zebra.suporte && typeof w.Zebra.suporte().usb === 'boolean',
    w.Zebra ? w.Zebra.suporte() : null);
  ok('a etiqueta de teste do módulo é um ZPL válido',
    /^\^XA[\s\S]*\^XZ$/.test(w.Zebra.teste({})));
  ok('o ZPL da etiqueta de teste tem 100×150 mm',
    w.Zebra.teste({}).includes('^PW799') && w.Zebra.teste({}).includes('^LL1199'));
  /* Sem WebUSB no jsdom: o botão tem que explicar, não quebrar. */
  w.conectarZebra();
  await wait(300);
  ok('sem WebUSB a tela avisa em vez de quebrar',
    /não tem WebUSB|não conecta/i.test(d.getElementById('zebraStatus').textContent),
    d.getElementById('zebraStatus').textContent.trim());

  console.log('\n── 5. A etiqueta cabe em 100×150 mm ──');
  ok('a tela mostra a medida do conteúdo', /mm/.test(d.getElementById('medida').textContent),
    d.getElementById('medida').textContent);

  console.log('\n── 6. A impressão sai no tamanho exato da etiqueta ──');
  /* A impressão NÃO abre o PDF no visualizador do navegador: ela monta
     uma folha de dentro (iframe) com a página em 100×150 mm, sem margem,
     sem escala e sem centralização. É isso que resolve "ao imprimir não
     pega certo na etiqueta". */
  w.imprimir();
  await wait(1500);
  const iframes = [...d.querySelectorAll('iframe')].filter(f => f.id !== 'previewFrame');
  ok('a impressão cria a folha de dentro',
    iframes.length === 1 && iframes[0].id === 'superficieImpressao',
    iframes.map(f => f.id));
  /* A folha de dentro é o srcdoc do iframe. */
  const docFolha = iframes[0] && iframes[0].contentDocument;
  const html = (iframes[0] && iframes[0].getAttribute('srcdoc')) ||
               (docFolha ? docFolha.documentElement.outerHTML : '');
  ok('a folha de dentro declara a página de 100×150 mm, sem margem',
    /@page\s*\{\s*size:100mm\s+150mm;\s*margin:0\s*\}/.test(html), html.slice(0, 140));
  ok('a folha de dentro põe cada etiqueta em 100×150 mm',
    /\.folha\{width:100mm;height:150mm/.test(html), html.slice(0, 140));
  const folhas = (html.match(/class="folha"/g) || []).length;
  ok('a folha de dentro tem uma página por etiqueta', folhas >= 1, folhas);
  ok('a folha de dentro usa a imagem da etiqueta (não o PDF do navegador)',
    /<img src="data:image\/png;base64,/.test(html), html.slice(0, 100));
  ok('a folha de dentro não usa o visualizador de PDF do navegador',
    !/<embed|<object|<iframe/i.test(html));
  /* O CSS da TELA esconde o resto da tela quando ela é impressa. */
  const cssTela = [...d.querySelectorAll('style')].map(t => t.textContent).join('\n');
  ok('a tela esconde o resto quando impressa',
    /@media print[\s\S]*body>\*:not\(#superficieImpressao\)\{display:none/.test(cssTela));
  /* O jsdom não dispara o "load" do iframe: dispara na mão, que é o que o
     navegador faz quando a folha está pronta. */
  if (iframes[0]) iframes[0].dispatchEvent(new w.Event('load'));
  await wait(900);
  ok('a janela de impressão foi chamada', w.__imprimiu === true);

  console.log('\n' + (fail === 0
    ? `RESULTADO: ${pass} verificações OK, nenhuma falha.`
    : `RESULTADO: ${pass} OK, ${fail} FALHA(S).`));
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('ERRO NA CONFERÊNCIA:', e); process.exit(1); });
