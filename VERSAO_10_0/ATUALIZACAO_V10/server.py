#!/usr/bin/env python3
"""Fallback local server for Vooalto V10 when Node.js is unavailable."""

from __future__ import annotations

import argparse
import errno
import json
import os
import socket
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import webbrowser

ROOT = Path(__file__).resolve().parent
HEALTH_PATH = "/__vooalto_health"
# POST /__dace_convert: converte uma DACE (PDF) em etiqueta ZD220 (PDF).
DACE_PATH = "/__dace_convert"
# Uso normal: 127.0.0.1 (só este computador). Para ver o app numa prévia ou de
# outro aparelho da rede: VOOALTO_HOST=0.0.0.0.
HOST = os.environ.get("VOOALTO_HOST") or "127.0.0.1"


def ler_identidade() -> dict:
    """Identidade do app em UM lugar (version.json), igual ao server.js."""
    try:
        dados = json.loads((ROOT / "version.json").read_text(encoding="utf-8"))
        if isinstance(dados.get("app"), str) and isinstance(dados.get("version"), str):
            return {"app": dados["app"], "version": dados["version"]}
    except (OSError, ValueError, AttributeError):
        pass
    return {"app": "vooalto-v10", "version": "0.0.0"}


IDENTIDADE = ler_identidade()
APP_ID = IDENTIDADE["app"]
APP_VERSION = IDENTIDADE["version"]


def get_port() -> int:
    raw = os.environ.get("PORT", "4800")
    try:
        port = int(raw)
    except (TypeError, ValueError):
        return 4800
    return port if 1 <= port <= 65535 else 4800


def resolve_request_path(request_path: str, root: Path = ROOT) -> Path | None:
    """Resolve a URL path safely inside the V8 folder; never serve parent files."""
    try:
        pathname = unquote(urlsplit(request_path).path, errors="strict")
    except (UnicodeDecodeError, ValueError):
        return None

    if "\x00" in pathname:
        return None

    segments = [segment for segment in pathname.replace("\\", "/").split("/") if segment and segment != "."]
    if any(segment == ".." or ":" in segment for segment in segments):
        return None

    base = root.resolve()
    target = base.joinpath(*segments).resolve()
    if target != base and base not in target.parents:
        return None
    if pathname.endswith("/") or target == base:
        target = target / "index.html"
    return target


class VooaltoHandler(SimpleHTTPRequestHandler):
    server_version = "VooaltoV9/9"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        super().end_headers()

    def parse_request(self):
        if not super().parse_request():
            return False
        try:
            hostname = urlsplit("//" + self.headers.get("Host", "")).hostname
        except ValueError:
            hostname = None
        locais = {"localhost", "127.0.0.1", "::1"}
        if hostname not in locais and HOST in {"127.0.0.1", "localhost"}:
            self.send_error(403, "Local requests only")
            return False
        return True

    def translate_path(self, request_path: str) -> str:
        target = resolve_request_path(request_path)
        return str(target) if target is not None else str(ROOT / "__vooalto_invalid_path__")

    def list_directory(self, path):
        self.send_error(404, "Not Found")
        return None

    def do_GET(self):
        if urlsplit(self.path).path == HEALTH_PATH:
            self._send_health()
            return
        super().do_GET()

    def do_HEAD(self):
        if urlsplit(self.path).path == HEALTH_PATH:
            self._send_health(head_only=True)
            return
        super().do_HEAD()

    def do_POST(self):
        path = urlsplit(self.path).path
        if path == DACE_PATH:
            self._handle_dace_convert()
            return
        self._send_method_not_allowed()

    def _handle_dace_convert(self):
        """POST /__dace_convert: roda o motor DACE (Python) e devolve o PDF.

        O corpo da requisição é o PDF da DACE. A resposta é o PDF da etiqueta
        (200, application/pdf) ou o texto do erro (422, em caso de falha de
        validação do motor — que aborta sem entregar arquivo).
        """
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except (TypeError, ValueError):
            length = 0
        if length <= 0:
            self._send_text(400, "Nenhum PDF enviado.")
            return
        if length > 25 * 1024 * 1024:
            self._send_text(413, "DACE muito grande (máximo 25 MB).")
            return
        dados = self.rfile.read(length)
        if not dados:
            self._send_text(400, "Nenhum PDF enviado.")
            return

        try:
            sys.path.insert(0, str(ROOT / "criador_dace_zd220"))
            import dace_engine  # importa o motor do sistema DACE
            etiqueta = dace_engine.converter(dados)
        except ImportError as erro:
            self._send_text(
                503,
                "O sistema DACE precisa das dependências Python instaladas "
                "(pypdf, reportlab, qrcode, python-barcode, zxing-cpp, pymupdf). "
                "Instale com: pip install -r criador_dace_zd220/requirements.txt "
                f"(detalhe: {erro})",
            )
            return
        except RuntimeError as erro:
            # Falha de validação: o motor abortou e não entregou arquivo.
            self._send_text(422, str(erro))
            return
        except Exception as erro:  # qualquer outro erro do motor
            self._send_text(500, f"O motor do sistema DACE não conseguiu converter este PDF: {erro}")
            return

        body = etiqueta
        self.send_response(200)
        self.send_header("Content-Type", "application/pdf")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Disposition", 'attachment; filename="etiqueta_dace_zd220.pdf"')
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _send_text(self, status: int, text: str):
        body = text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_PUT(self):
        self._send_method_not_allowed()

    def do_DELETE(self):
        self._send_method_not_allowed()

    def do_OPTIONS(self):
        self._send_method_not_allowed()

    def do_PATCH(self):
        self._send_method_not_allowed()

    def _send_method_not_allowed(self):
        body=b'405 Method Not Allowed'
        self.send_response(405)
        self.send_header('Allow','GET, HEAD, POST ' + DACE_PATH)
        self.send_header('Content-Type','text/plain; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        if self.command!='HEAD':self.wfile.write(body)

    def _send_health(self, head_only: bool = False):
        body = json.dumps({"app": APP_ID, "version": APP_VERSION}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if not head_only:
            self.wfile.write(body)

    def log_message(self, format_string, *args):
        # Keep the server window useful: static asset requests can otherwise drown
        # out startup and port-conflict messages.
        return


def vooalto_health(port: int) -> dict | None:
    """Le o /__vooalto_health de quem jah estiver na porta. None = nao eh Vooalto."""
    url = f"http://127.0.0.1:{port}{HEALTH_PATH}"
    try:
        with urllib.request.urlopen(url, timeout=1.5) as response:
            status = response.status
            result = json.loads(response.read().decode("utf-8"))
    except (OSError, urllib.error.URLError, ValueError, json.JSONDecodeError):
        return None
    if status != 200 or not isinstance(result, dict) or not isinstance(result.get("app"), str):
        return None
    return result


def is_vooalto_already_running(port: int) -> bool:
    """True somente quando jah estah no ar ESTA versao do Vooalto."""
    result = vooalto_health(port)
    return bool(result) and result.get("app") == APP_ID and result.get("version") == APP_VERSION


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Servidor local do Vooalto V10")
    parser.add_argument("--open", action="store_true", help="abre o app no navegador depois de iniciar")
    args = parser.parse_args(argv)
    port = get_port()

    try:
        server = ThreadingHTTPServer((HOST, port), VooaltoHandler)
    except OSError as error:
        if error.errno in (errno.EADDRINUSE, 10048):
            if is_vooalto_already_running(port):
                url = f"http://localhost:{port}/"
                print(f"O servidor Vooalto V10 ja esta ativo em {url}")
                if args.open:
                    webbrowser.open(url, new=1)
                return 0
            outra_versao = vooalto_health(port)
            if outra_versao and str(outra_versao.get("app", "")).startswith("vooalto-v"):
                print(f"ERRO: a porta {port} esta sendo usada por outra versao do Vooalto "
                      f"({outra_versao.get('app')} {outra_versao.get('version')}).", file=sys.stderr)
                print("Feche a janela do servidor antigo e execute este BAT novamente.", file=sys.stderr)
                return 1
            print(f"ERRO: a porta {port} ja esta ocupada por outro processo.", file=sys.stderr)
            print("Feche o outro servidor/aplicativo que usa essa porta e tente novamente.", file=sys.stderr)
            return 1
        print(f"ERRO ao iniciar o servidor local: {error}", file=sys.stderr)
        return 1

    url = f"http://localhost:{port}/"
    print("====================================================")
    print(f"  Vooalto V10 ativo em: {url}")
    print("  Este servidor aceita conexoes somente deste computador.")
    print("  Minimize esta janela; mantenha-a aberta durante o uso.")
    print("====================================================")
    if args.open:
        webbrowser.open(url, new=1)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor Vooalto V10 encerrado.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
