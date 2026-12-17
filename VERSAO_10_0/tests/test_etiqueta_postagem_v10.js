'use strict';
/* ══ V10 — ETIQUETA DE POSTAGEM (Correios → Zebra ZD220 100×150) ═════════
 *
 * O sistema novo pega o PDF da etiqueta dos Correios (que vem com a "DACE
 * resumida" ao lado) e remonta tudo numa etiqueta de 100×150 mm.
 *
 * Aqui provamos, com um PDF REAL do repositório (samples/exemplo_postagem.pdf
 * — folha fictícia no formato da etiqueta dos Correios):
 *
 *  1. o motor lê a folha com o mesmo pdf.js que o navegador carrega;
 *  2. ele acha a MOLDURA da etiqueta (o painel dos Correios) e as FAIXAS
 *     pretas (DESTINATÁRIO / ENTREGA NO VIZINHO) pelo desenho, não por
 *     coordenada fixa;
 *  3. ele acha os CÓDIGOS DE BARRAS desenhados em vetor (rastreio e CEP);
 *  4. ele lê os CAMPOS por rótulo, com ou sem acento, com ou sem dois-pontos,
 *     e sem misturar o painel dos Correios com o painel da DACE;
 *  5. ele monta o MODELO da etiqueta e a etiqueta CABE em 100×150 mm;
 *  6. o ZPL sai com o tamanho de página certo (100×150 mm a 203 dpi).
 *
 * O que depende de canvas (desenhar o PDF final, ler os pixels dos códigos)
 * roda no navegador; aqui o canvas é substituído por um gerador falso — a
 * MESMA porta que o motor usa no navegador.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { BASE } = require('./_base');

const PDFJS = path.join(BASE, 'assets', 'pdf', 'pdf.min.js');
const WORKER = path.join(BASE, 'assets', 'pdf', 'pdf.worker.min.js');
const MODULO = path.join(BASE, 'criador_etiqueta_postagem');
const EXEMPLO = path.join(MODULO, 'samples', 'exemplo_postagem.pdf');
const MOTOR = path.join(MODULO, 'etiqueta_engine.js');

let pass = 0, fail = 0;
function ok(nome, cond, detalhe) {
  if (cond) { pass++; console.log('  [OK] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 160) : '')); }
  else { fail++; console.log('  [FAIL] ' + nome + (detalhe !== undefined ? '  -> ' + JSON.stringify(detalhe).slice(0, 240) : '')); }
}

/* PNG 1×1 transparente: o jsPDF só precisa de uma imagem válida. */
const PNG_1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function canvasFalso(altura) {
  return { width: 4, height: altura || 40, toDataURL: () => PNG_1x1 };
}

(async () => {
  console.log('\n── 1. O módulo existe como sistema avulso (fora do shell desde a V10.23) ──');
  ok('a pasta do módulo existe', fs.existsSync(MODULO));
  ok('o motor existe', fs.existsSync(MOTOR) && fs.statSync(MOTOR).size > 10000);
  ok('a tela do módulo existe', fs.existsSync(path.join(MODULO, 'index.html')));
  ok('o exemplo (PDF fictício) está no repositório', fs.existsSync(EXEMPLO) && fs.statSync(EXEMPLO).size > 5000);

  /* V10.23 — DACE e Postagem saíram do sistema principal: continuam no app
     como ferramentas avulsas (abre o index.html da própria pasta), mas sem
     aba, iframe ou rota no shell. */
  const shell = fs.readFileSync(path.join(BASE, 'index.html'), 'utf-8');
  ok('o shell NÃO tem mais a aba Postagem', !shell.includes('btn-postagem') && !shell.includes('frame-postagem'));
  ok('o shell NÃO registra a rota do módulo', !/postagem:\{name:'Postagem'/.test(shell));

  const tela = fs.readFileSync(path.join(MODULO, 'index.html'), 'utf-8');
  ok('a tela não usa CDN (tudo offline)', !/https?:\/\/(cdn|unpkg|cdnjs)/i.test(tela));
  ok('a tela carrega o motor local', tela.includes('etiqueta_engine.js'));
  ok('a tela tem os botões de PDF, impressão e ZPL',
    tela.includes('btnBaixar') && tela.includes('imprimir()') && tela.includes('btnZpl'));

  console.log('\n── 2. O motor carrega e as regras de rótulo funcionam ──');
  const pdfjs = require(PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
  const ctx = {
    console, pdfjsLib: pdfjs, ZXing: require(path.join(BASE, 'assets', 'dace', 'zxing.min.js')),
    document: { createElement: () => ({ getContext: () => null }) },
    location: { href: 'http://localhost:4800/' }
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(MOTOR, 'utf8'), ctx);
  const E = ctx.EtiquetaEngine;
  const I = E._interno;
  ok('o motor exportou a API', !!(E && E.converter && I));

  ok('chave ignora acento e pontuação', I.chave('DATA DE EMISSÃO:') === 'DATADEEMISSAO', I.chave('DATA DE EMISSÃO:'));
  ok('o "Nº" vira "NO"', I.chave('Nº:') === 'NO', I.chave('Nº:'));
  ok('rótulo com acento acha o campo', I.acharRotulo(I.chave('DATA DE EMISSÃO')) === undefined ? false : I.acharRotulo(I.chave('DATA DE EMISSÃO')).campo === 'dace.emissao');
  ok('rótulo sem acento acha o mesmo campo', I.acharRotulo(I.chave('DATA DE EMISSAO')).campo === 'dace.emissao');
  ok('rótulo com "FISCO/MARKETPLACE" acha o transportador',
    I.acharRotulo(I.chave('CNPJ FISCO/ MARKETPLACE/TRANSPORTADOR')).campo === 'dace.transportadoraCnpj');
  ok('"IDOUTROS DESTINATARIO" é lido como destinatário',
    I.acharRotulo(I.chave('IDOUTROS DESTINATARIO')).campo === 'dace.destinatarioCpf');

  console.log('\n── 3. A folha de exemplo é lida e a estrutura é achada ──');
  const data = new Uint8Array(fs.readFileSync(EXEMPLO));
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: false, disableFontFace: true }).promise;
  ok('o PDF abre', doc.numPages === 1, doc.numPages);
  const page = await doc.getPage(1);
  const mapa = await I.analisarPagina(page, pdfjs);

  const moldura = I.acharMoldura(mapa);
  ok('a moldura da etiqueta dos Correios foi achada', !!moldura, moldura && [moldura.x0, moldura.y0, moldura.x1, moldura.y1]);
  ok('a moldura tem o tamanho de uma etiqueta (não é a folha toda)',
    moldura && moldura.altura < mapa.altura * 0.9 && moldura.largura < mapa.altura * 0.6,
    moldura && { w: moldura.largura, h: moldura.altura });

  const faixas = I.acharFaixas(mapa);
  ok('as faixas pretas foram achadas', faixas.length >= 2, faixas.map(f => f.texto));
  ok('a faixa DESTINATÁRIO foi lida', faixas.some(f => /DESTINAT/i.test(f.texto)));
  ok('a faixa ENTREGA NO VIZINHO foi lida', faixas.some(f => /ENTREGA/i.test(f.texto)));

  ok('os dois códigos de barras em vetor foram achados', mapa.barras.length === 2,
    mapa.barras.map(b => ({ n: b.n, w: Math.round(b.largura), h: Math.round(b.altura) })));
  ok('o código de rastreio é o mais largo', mapa.barras.length === 2 && mapa.barras[0].largura > mapa.barras[1].largura,
    mapa.barras.map(b => Math.round(b.largura)));

  console.log('\n── 4. Os campos são lidos sem misturar os dois painéis ──');
  const est = I.extrairEstrutura(mapa);
  ok('a DACE: número', est.campos['dace.num'] === '88299037', est.campos['dace.num']);
  ok('a DACE: série', est.campos['dace.serie'] === '001', est.campos['dace.serie']);
  ok('a DACE: data de emissão', est.campos['dace.emissao'] === '08/12/2026 11:39:51', est.campos['dace.emissao']);
  ok('a DACE: protocolo', est.campos['dace.protocolo'] === '3522600006859353', est.campos['dace.protocolo']);
  ok('a DACE: CNPJ do remetente', est.campos['dace.remetenteCnpj'] === '51919138000120', est.campos['dace.remetenteCnpj']);
  ok('a DACE: nome do remetente (sem texto do outro painel)',
    est.campos['dace.remetenteNome'] === 'VOO ALTO CONFECCOES LTDA', est.campos['dace.remetenteNome']);
  ok('a DACE: nome do destinatário',
    est.campos['dace.destinatarioNome'] === 'MARIA DE TESTE SILVA', est.campos['dace.destinatarioNome']);
  ok('a DACE: transportadora', est.campos['dace.transportadoraNome'] === 'CORREIOS', est.campos['dace.transportadoraNome']);
  ok('a chave de acesso tem 44 dígitos', /^\d{44}$/.test(est.chaveDce), est.chaveDce);
  ok('o contrato dos Correios', est.campos['postal.contrato'] === '9988776655', est.campos['postal.contrato']);
  ok('"PAC CONTRATO" é lido como serviço', est.fixos['postal.servico'] === 'PAC CONTRATO');
  ok('"VD" é lido', est.fixos['postal.vd'] === 'VD');
  ok('"ENTREGA NO VIZINHO" é lido', est.fixos['postal.entrega'] === 'ENTREGA NO VIZINHO');

  console.log('\n── 5. Os blocos de endereço saem na ordem e sem sujeira ──');
  const destino = est.destinoLinhas.map(l => l.texto);
  const remetente = est.remetenteLinhas.map(l => l.texto);
  ok('o endereço do destinatário tem as 4 linhas', destino.length === 4, destino);
  ok('o nome do destinatário é a 1ª linha', destino[0] === 'MARIA DE TESTE SILVA', destino[0]);
  ok('o CEP está na última linha do destinatário', /30000000/.test(destino[destino.length - 1] || ''), destino);
  ok('"Obs:" não entra no endereço', !destino.some(l => /Obs:/.test(l)), destino);
  ok('o endereço do remetente tem as 4 linhas', remetente.length === 4, remetente);
  ok('o remetente começa pela empresa', /VOO ALTO CONFECCOES/.test(remetente[0] || ''), remetente[0]);
  ok('o texto da DACE não invade o bloco do remetente',
    !remetente.some(l => /contribuinte de ICMS|Constitui crime/.test(l)), remetente);

  console.log('\n── 6. A etiqueta cabe em 100×150 mm ──');
  const modelo = I.montarModelo({
    dace: {
      num: est.campos['dace.num'], serie: est.campos['dace.serie'],
      emissao: est.campos['dace.emissao'], protocolo: est.campos['dace.protocolo'],
      chave: est.chaveDce,
      destinatarioNome: 'MARIA DE TESTE SILVA', remetenteNome: 'VOO ALTO CONFECCOES LTDA'
    },
    postal: {
      contrato: est.campos['postal.contrato'], servico: est.fixos['postal.servico'],
      vd: est.fixos['postal.vd'], entrega: est.fixos['postal.entrega'],
      naoAutorizada: est.fixos['postal.naoAutorizada'],
      destinoLinhas: est.destinoLinhas, remetenteLinhas: est.remetenteLinhas
    },
    codigos: {
      simbolo2d: { regiao: { x0: 0, y0: 0, x1: 1, y1: 1 } },
      qr: { valor: 'https://exemplo/dce?chDCe=' + est.chaveDce },
      rastreio: { valor: 'AP123456789BR' },
      cep: { valor: '30000000' }
    },
    imagens: { logo: null, logoCorreios: null }
  });
  ok('o modelo tem o cabeçalho com o número da DACE',
    modelo.cabecalho.some(l => /DACE Nº 88299037/.test(l)), modelo.cabecalho);
  ok('o rastreio sai no formato AP 123 456 789 BR',
    modelo.rastreioTexto === 'AP 123 456 789 BR', modelo.rastreioTexto);
  ok('o modelo carrega o endereço do destinatário', modelo.destino.length === 4);

  const jsPDF = require(path.join(BASE, 'assets', 'dace', 'jspdf.umd.min.js')).jsPDF;
  const doc2 = new jsPDF({ unit: 'mm', format: [I.W_MM, I.H_MM], orientation: 'portrait' });
  const desenhado = I.desenhar(doc2, modelo, {
    gerarBarras: () => canvasFalso(40),
    gerarQr: () => canvasFalso(40)
  });
  const aud = desenhado.auditoria;
  ok('o conteúdo cabe na etiqueta', aud.cabe === true,
    { usada: +aud.alturaUsada.toFixed(1), disponivel: aud.alturaDisponivel });
  ok('a altura usada não passa da etiqueta', aud.alturaUsada <= aud.alturaDisponivel + 0.01,
    { usada: +aud.alturaUsada.toFixed(1), disponivel: aud.alturaDisponivel });
  ok('o PDF foi gerado', doc2.output('arraybuffer').byteLength > 1000, doc2.output('arraybuffer').byteLength);
  ok('os códigos gerados foram conferidos (rastreio e CEP)',
    aud.gerados.some(g => g.tipo === 'code128' && g.valor === 'AP123456789BR') &&
    aud.gerados.some(g => g.tipo === 'code128' && g.valor === '30000000'), aud.gerados);

  console.log('\n── 7. O ZPL sai no tamanho da ZD220 ──');
  const zpl = I.gerarZpl(modelo);
  ok('o ZPL abre e fecha o formato', zpl.startsWith('^XA') && zpl.trim().endsWith('^XZ'));
  ok('a largura de página é 100 mm (799 pontos a 203 dpi)', zpl.includes('^PW799'), (zpl.match(/\^PW\d+/) || [])[0]);
  ok('a altura de página é 150 mm (1199 pontos a 203 dpi)', zpl.includes('^LL1199'), (zpl.match(/\^LL\d+/) || [])[0]);
  ok('o código de rastreio vai no ZPL', zpl.includes('^FDAP123456789BR^FS'));
  ok('o CEP vai no ZPL', zpl.includes('^FD30000000^FS'));
  ok('a chave de acesso vai no ZPL', zpl.includes(est.chaveDce));

  console.log('\n' + (fail === 0
    ? `RESULTADO: ${pass} verificações OK, nenhuma falha.`
    : `RESULTADO: ${pass} OK, ${fail} FALHA(S).`));
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('ERRO NA SUÍTE:', e); process.exit(1); });
