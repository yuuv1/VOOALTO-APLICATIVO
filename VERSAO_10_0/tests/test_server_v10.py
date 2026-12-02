import http.client
import json
import importlib.util
import pathlib
import sys
import threading
import unittest
from http.server import ThreadingHTTPServer

SRC = pathlib.Path(__file__).resolve().parents[1] / "ATUALIZACAO_V10"
sys.path.insert(0, str(SRC))
import server as server_module  # noqa: E402


class VooaltoPythonServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = ThreadingHTTPServer((server_module.HOST, 0), server_module.VooaltoHandler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join(timeout=2)

    def fetch(self, path, method="GET", headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        conn.request(method, path, headers=headers or {})
        response = conn.getresponse()
        body = response.read()
        headers = dict(response.getheaders())
        status = response.status
        conn.close()
        return status, headers, body

    def test_health_and_static_files(self):
        status, headers, body = self.fetch(server_module.HEALTH_PATH)
        self.assertEqual(status, 200)
        # identidade vem de version.json (fonte única)
        identidade = json.loads((SRC / "version.json").read_text(encoding="utf-8"))
        self.assertIn(f'"app": "{identidade["app"]}"'.encode(), body)
        self.assertIn(f'"version": "{identidade["version"]}"'.encode(), body)
        self.assertEqual(headers["Cache-Control"], "no-cache")

        status, headers, body = self.fetch("/manifest.webmanifest")
        self.assertEqual(status, 200)
        self.assertIn("manifest+json", headers["Content-type"])
        self.assertIn(b'"id": "./"', body)

        status, _headers, body = self.fetch("/criador_orcamento/")
        self.assertEqual(status, 200)
        self.assertIn("PROPOSTA DE VENDA".encode(), body)

        # V8: a Catalogacao saiu do pacote.
        status, _headers, _body = self.fetch("/principal_dashboard/")
        self.assertEqual(status, 404)

    def test_loopback_health_check_and_traversal_guard(self):
        self.assertTrue(server_module.is_vooalto_already_running(self.port))
        status, _headers, _body = self.fetch("/", headers={"Host": f"localhost:{self.port}"})
        self.assertEqual(status, 200)
        status, _headers, _body = self.fetch("/", headers={"Host": "attacker.example"})
        self.assertEqual(status, 403)
        self.assertIsNone(server_module.resolve_request_path("/%2e%2e/%2e%2e/etc/passwd"))
        self.assertIsNone(server_module.resolve_request_path("/%00"))
        self.assertIsNotNone(server_module.resolve_request_path("/index.html"))

    def test_head_and_unsupported_method(self):
        status, _headers, body = self.fetch("/", "HEAD")
        self.assertEqual(status, 200)
        self.assertEqual(body, b"")

        status, headers, _body = self.fetch("/", "POST")
        self.assertEqual(status, 405)
        # O endpoint POST do sistema DACE (/__dace_convert) é permitido; os demais POSTs são 405.
        allow = headers.get("Allow", "")
        self.assertIn("GET, HEAD", allow)
        self.assertIn("POST /__dace_convert", allow)

        # V9.1.2 — paridade com o server.js: tudo que não é GET/HEAD é 405.
        # OPTIONS caía no 501 padrão do http.server, e o .bat usa este servidor
        # quando a máquina não tem Node.
        for metodo in ("OPTIONS", "PATCH", "DELETE", "PUT"):
            status, headers, _body = self.fetch("/", metodo)
            self.assertEqual(status, 405, metodo)
            allow = headers.get("Allow", "")
            self.assertIn("GET, HEAD", allow, metodo)
            self.assertIn("POST /__dace_convert", allow, metodo)

    def test_dace_endpoint_handles_empty_body(self):
        # Endpoint do sistema DACE existe e trata entrada vazia (400) sem rodar o motor.
        status, _headers, body = self.fetch(server_module.DACE_PATH, "POST")
        self.assertEqual(status, 400)
        self.assertIn("Nenhum PDF enviado", body.decode("utf-8"))


if __name__ == "__main__":
    unittest.main()
