'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname);
/* Uso normal: 127.0.0.1 (só este computador, como sempre foi). Para ver o app
   numa prévia/hospedagem (ou de outro aparelho da rede), VOOALTO_HOST=0.0.0.0. */
const HOST = process.env.VOOALTO_HOST || '127.0.0.1';
/* V9.1.2 — identidade em UM lugar (version.json), lida pelos dois servidores.
   Antes o número estava copiado em server.js, server.py e package.json, e o
   health check compara a versão EXATA: quando um deles atrasava, o .bat
   acusava "outra versão do Vooalto na porta" para o próprio app. */
function lerIdentidade() {
  try {
    const dados = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8'));
    if (dados && typeof dados.app === 'string' && typeof dados.version === 'string') return dados;
  } catch (error) {
    /* fallback silencioso: o servidor precisa subir mesmo sem o arquivo */
  }
  return { app: 'vooalto-v10', version: '0.0.0' };
}
const IDENTIDADE = lerIdentidade();
const APP_ID = IDENTIDADE.app;
const APP_VERSION = IDENTIDADE.version;
const HEALTH_PATH = '/__vooalto_health';
/* POST /__dace_convert — converte uma DACE (PDF) em etiqueta ZD220 (PDF).
   Roda o motor Python do sistema DACE; só serve localmente. O corpo da
   requisição é o PDF da DACE; a resposta é o PDF da etiqueta ou um erro. */
const DACE_PATH = '/__dace_convert';
const requestedPort = Number(process.env.PORT);
const PORT = Number.isInteger(requestedPort) && requestedPort > 0 && requestedPort <= 65535
  ? requestedPort
  : 4800;
const SHOULD_OPEN = process.argv.includes('--open');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
  '.pdf': 'application/pdf'
};

function sendText(res, statusCode, text, extraHeaders = {}, headOnly = false) {
  const body = Buffer.from(String(text));
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(headOnly ? undefined : body);
}

/** Resolve a URL to a file strictly inside the V8 folder. */
function resolveRequestPath(requestUrl, root = ROOT) {
  let pathname;
  try {
    const parsed = new URL(requestUrl, 'http://localhost');
    pathname = decodeURIComponent(parsed.pathname);
  } catch (error) {
    return { error: 400, message: '400 Bad Request' };
  }

  if (pathname.includes('\0')) return { error: 400, message: '400 Bad Request' };

  const segments = pathname.split(/[\\/]+/).filter(segment => segment && segment !== '.');
  if (segments.some(segment => segment === '..' || segment.includes(':'))) {
    return { error: 403, message: '403 Forbidden' };
  }

  const absoluteRoot = path.resolve(root);
  let filePath = path.resolve(absoluteRoot, ...segments);
  if (filePath !== absoluteRoot && !filePath.startsWith(absoluteRoot + path.sep)) {
    return { error: 403, message: '403 Forbidden' };
  }
  if (pathname.endsWith('/') || filePath === absoluteRoot) {
    filePath = path.join(filePath, 'index.html');
  }
  return { filePath };
}

function isLocalHostHeader(hostHeader) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(String(hostHeader || '').trim());
}

/**
 * Encontrar um interpretador Python local. O sistema DACE roda em Python;
 * o app prefere Node.js, então aqui procuramos um Python válido (Windows usa
 * o launcher `py -3`; o resto usa `python3`/`python`).
 */
function encontrarPython() {
  const candidatos =
    process.platform === 'win32'
      ? [['py', ['-3']], ['python', []], ['python3', []]]
      : [['python3', []], ['python', []]];
  for (const [comando, args] of candidatos) {
    try {
      const probe = spawn(comando, args.concat(['--version']), { windowsHide: true });
      return new Promise(resolve => {
        let saida = '';
        probe.stdout.on('data', c => { saida += c; });
        probe.stderr.on('data', c => { saida += c; });
        probe.on('error', () => resolve(null));
        probe.on('close', code => resolve(code === 0 ? { comando, args } : null));
      });
    } catch (error) {
      /* tenta o próximo */
    }
  }
  return Promise.resolve(null);
}

/**
 * POST /__dace_convert — roda o motor Python do sistema DACE.
 * O corpo da requisição é o PDF da DACE; a resposta é o PDF da etiqueta
 * (application/pdf) ou, em caso de falha, o texto do erro.
 */
function handleDaceConvert(req, res) {
  const DACE_MAX = 25 * 1024 * 1024; // limite 25 MB para a DACE enviada
  const chunks = [];
  let tamanho = 0;
  let abortado = false;

  req.on('data', chunk => {
    if (abortado) return;
    tamanho += chunk.length;
    if (tamanho > DACE_MAX) {
      abortado = true;
      sendText(res, 413, 'DACE muito grande (máximo 25 MB).', {});
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('error', () => {
    if (!abortado) sendText(res, 400, 'Falha ao ler o PDF da DACE.', {});
  });

  req.on('end', async () => {
    if (abortado) return;
    const dados = Buffer.concat(chunks);
    if (!dados.length) {
      sendText(res, 400, 'Nenhum PDF enviado.', {});
      return;
    }

    const python = await encontrarPython();
    if (!python) {
      sendText(res, 503,
        'O sistema DACE precisa de Python 3.10+ com as dependências instaladas (pypdf, reportlab, qrcode, python-barcode, zxing-cpp, pymupdf). Instale Python e rode "pip install -r criador_dace_zd220/requirements.txt".', {});
      return;
    }

    const script = path.join(ROOT, 'criador_dace_zd220', 'dace_engine.py');
    const engine = spawn(python.comando, python.args.concat([script, '--stdin', '--stdout']), {
      windowsHide: true
    });

    const saida = [];
    const erro = [];
    engine.stdout.on('data', c => saida.push(c));
    engine.stderr.on('data', c => erro.push(c));

    // Envia o PDF da DACE na entrada padrão do motor.
    engine.stdin.on('error', () => {});
    engine.stdin.end(dados);

    engine.on('error', () => {
      sendText(res, 500, 'Não foi possível iniciar o motor do sistema DACE.', {});
    });

    engine.on('close', code => {
      const saidaBuf = Buffer.concat(saida);
      // Código 0 = motor entregou um PDF válido (já validado por ele).
      if (code === 0 && saidaBuf.length) {
        res.writeHead(200, {
          'Content-Type': 'application/pdf',
          'Content-Length': saidaBuf.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Disposition': 'attachment; filename="etiqueta_dace_zd220.pdf"'
        });
        res.end(saidaBuf);
        return;
      }
      // Falha de validação ou erro: o motor escreve a mensagem na saída.
      const msg = saidaBuf.toString('utf8').trim() ||
        Buffer.concat(erro).toString('utf8').trim() ||
        'O motor do sistema DACE não conseguiu converter este PDF.';
      sendText(res, 422, msg, {});
    });
  });
}

function createServer({ root = ROOT } = {}) {
  const absoluteRoot = path.resolve(root);
  return http.createServer((req, res) => {
    // A loopback-only bind is necessary but not sufficient against DNS rebinding;
    // refuse requests whose Host header is not a local address.
    if (!isLocalHostHeader(req.headers.host)) {
      sendText(res, 403, '403 Forbidden', {}, req.method === 'HEAD');
      return;
    }

    // POST /__dace_convert: converte uma DACE (PDF) em etiqueta ZD220 (PDF).
    // Roda o motor Python do sistema DACE. Só serve localmente.
    if (req.method === 'POST' && (req.url === DACE_PATH || req.url.startsWith(DACE_PATH + '?'))) {
      handleDaceConvert(req, res);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, '405 Method Not Allowed', { Allow: 'GET, HEAD, POST ' + DACE_PATH }, req.method === 'HEAD');
      return;
    }

    if (req.url === HEALTH_PATH || req.url.startsWith(HEALTH_PATH + '?')) {
      const body = JSON.stringify({ app: APP_ID, version: APP_VERSION });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }

    const resolved = resolveRequestPath(req.url || '/', absoluteRoot);
    if (resolved.error) {
      sendText(res, resolved.error, resolved.message, {}, req.method === 'HEAD');
      return;
    }

    const sendFile = filePath => {
      fs.readFile(filePath, (error, data) => {
        if (error) {
          if (error.code === 'EACCES' || error.code === 'EPERM') {
            sendText(res, 403, '403 Forbidden', {}, req.method === 'HEAD');
          } else {
            sendText(res, 404, '404 Not Found', {}, req.method === 'HEAD');
          }
          return;
        }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
          'Content-Length': data.length,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'same-origin'
        });
        res.end(req.method === 'HEAD' ? undefined : data);
      });
    };

    fs.stat(resolved.filePath, (error, stat) => {
      if (!error && stat.isDirectory()) {
        const indexPath = path.join(resolved.filePath, 'index.html');
        fs.stat(indexPath, (indexError, indexStat) => {
          if (indexError || !indexStat.isFile()) {
            sendText(res, 404, '404 Not Found', {}, req.method === 'HEAD');
            return;
          }
          sendFile(indexPath);
        });
        return;
      }
      if (!error && !stat.isFile()) {
        sendText(res, 404, '404 Not Found', {}, req.method === 'HEAD');
        return;
      }
      sendFile(resolved.filePath);
    });
  });
}

function openBrowser(url) {
  let command;
  let args;
  if (process.platform === 'win32') {
    // Abre o navegador padrão em uma aba normal. A janela --app da versão anterior
    // não era uma PWA instalada e podia gerar um atalho temporário na barra de tarefas.
    command = 'rundll32.exe';
    args = ['url.dll,FileProtocolHandler', url];
  } else if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else {
    command = 'xdg-open';
    args = [url];
  }

  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.once('error', error => {
      console.warn('Nao foi possivel abrir o navegador automaticamente:', error.message);
      console.log('Abra manualmente: ' + url);
    });
    child.unref();
  } catch (error) {
    console.warn('Nao foi possivel abrir o navegador automaticamente:', error.message);
    console.log('Abra manualmente: ' + url);
  }
}

/** Lê o /__vooalto_health de quem já estiver na porta. null = não é Vooalto. */
function vooaltoHealth(port = PORT) {
  return new Promise(resolve => {
    const request = http.get({ hostname: HOST, port, path: HEALTH_PATH, timeout: 1500 }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => {
        try {
          const result = JSON.parse(body);
          resolve(response.statusCode === 200 && result && typeof result.app === 'string' ? result : null);
        } catch (error) {
          resolve(null);
        }
      });
    });
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve(null));
  });
}

/** true só quando é ESTA versão do Vooalto (mesmo app e mesma versão). */
async function isVooaltoAlreadyRunning(port = PORT) {
  const health = await vooaltoHealth(port);
  return !!health && health.app === APP_ID && health.version === APP_VERSION;
}

function startServer({ port = PORT, shouldOpen = SHOULD_OPEN } = {}) {
  const server = createServer();
  const url = `http://localhost:${port}/`;

  server.on('error', async error => {
    if (error && error.code === 'EADDRINUSE') {
      if (await isVooaltoAlreadyRunning(port)) {
        console.log('O servidor Vooalto V10 ja esta ativo em ' + url);
        if (shouldOpen) openBrowser(url);
        process.exitCode = 0;
        return;
      }
      const outraVersao = await vooaltoHealth(port);
      if (outraVersao && outraVersao.app.startsWith('vooalto-v')) {
        console.error(`A porta ${port} esta sendo usada por outra versao do Vooalto (${outraVersao.app} ${outraVersao.version}).`);
        console.error('Feche a janela preta do servidor antigo e execute este BAT novamente.');
        process.exitCode = 1;
        return;
      }
      console.error(`A porta ${port} ja esta ocupada por outro processo.`);
      console.error('Feche o outro aplicativo/servidor que usa essa porta e execute este BAT novamente.');
      process.exitCode = 1;
      return;
    }
    console.error('Erro ao iniciar o servidor local:', error && error.message ? error.message : error);
    process.exitCode = 1;
  });

  server.listen(port, HOST, () => {
    console.log('====================================================');
    console.log('  Vooalto V10 ativo em: ' + url);
    console.log(HOST === '127.0.0.1'
      ? '  Este servidor aceita conexoes somente deste computador.'
      : '  Servidor aberto em ' + HOST + ' (VOOALTO_HOST) — acessivel pela rede/previa.');
    console.log('  Minimize esta janela; mantenha-a aberta durante o uso.');
    console.log('====================================================');
    if (shouldOpen) openBrowser(url);
  });
  return server;
}

if (require.main === module) startServer();

module.exports = {
  APP_ID,
  IDENTIDADE,
  APP_VERSION,
  HEALTH_PATH,
  DACE_PATH,
  HOST,
  MIME,
  PORT,
  ROOT,
  createServer,
  isLocalHostHeader,
  isVooaltoAlreadyRunning,
  resolveRequestPath,
  vooaltoHealth,
  startServer
};
