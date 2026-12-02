#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Teste de regressão do sistema DACE -> ZD220 (dentro do app Vooalto V10).

Garante que o produto NÃO volta atrás: toda vez que o conversor roda no
PDF de exemplo, a etiqueta resultante tem o tamanho certo, preserva TODOS
os dados e o código de barras 1D + QR-CODE decodificam corretamente.
Além disso, testa o fail-safe: um PDF sem os dados críticos ABORTA e não
entrega arquivo (não há saída quebrada).

Testa os dois caminhos usados pelo app:
  - converter(): chamada direta (servidor Python).
  - modo --stdin/--stdout: chamada via subprocesso (servidor Node).
"""
import os
import subprocess
import sys
import unittest

import numpy as np
import pypdf
import pymupdf
import zxingcpp
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import dace_engine  # noqa: E402

ENGINE = os.path.join(HERE, "dace_engine.py")
SAMPLE = os.path.join(HERE, "samples", "exemplo_dace.pdf")

CHDCE = "52261234028316000103990010861234791403526987"
QR_URL = "https://www.fazenda.pr.gov.br/dce/qrcode?chDCe=" + CHDCE + "&tpAmb=1"


def rodar_stdin_stdout(dados):
    """Roda o motor no modo usado pelo servidor Node: stdin -> stdout."""
    return subprocess.run(
        [sys.executable, ENGINE, "--stdin", "--stdout"],
        input=dados, capture_output=True,
    )


class TestDaceZd220(unittest.TestCase):
    def setUp(self):
        self.out = os.path.join(HERE, "_test_saida.pdf")
        self.bad = os.path.join(HERE, "_test_bad.pdf")
        for f in (self.out, self.bad):
            if os.path.exists(f):
                os.remove(f)

    def tearDown(self):
        for f in (self.out, self.bad):
            if os.path.exists(f):
                os.remove(f)

    def _validar_etiqueta(self, dados):
        """Valida os dados da etiqueta a partir dos bytes do PDF."""
        import io as _io
        import tempfile

        r = pypdf.PdfReader(_io.BytesIO(dados))
        p = r.pages[0]
        w = float(p.mediabox.width) / 72 * 25.4
        h = float(p.mediabox.height) / 72 * 25.4
        self.assertAlmostEqual(w, 100.0, places=1)
        self.assertAlmostEqual(h, 150.0, places=1)
        self.assertEqual(len(r.pages), 1)

        # TODOS os dados críticos preservados
        txt = p.extract_text() or ""
        for needle in [
            "DECLARAÇÃO AUXILIAR DE CONTEÚDO",
            "86123479",        # Nº
            "001",             # SÉRIE
            "51919138000120",  # CNPJ remetente
            "VOO ALTO CONFECCOES",
            "15069260618",     # CPF destinatário
            "EDUARDA SEABRA",
            "34028316000103",  # CNPJ transportadora
            "CORREIOS",
            "CAMISETA GOLA PADRE",
            "CAMISETA GOLA POLO",
            "1.587,90",        # total
            "3522600006659913",  # protocolo
            "QR-CODE",
            "OBSERVAÇÕES",
        ]:
            self.assertIn(needle, txt, msg=f"dado perdido: {needle}")

        # código de barras 1D + QR-CODE decodificam na saída
        # (pymupdf aceita um arquivo com caminho; usa-se um temporário)
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tf:
            tf.write(dados)
            tmp = tf.name
        try:
            doc = pymupdf.open(tmp)
            pix = doc[0].get_pixmap(matrix=pymupdf.Matrix(203 / 72, 203 / 72), alpha=False)
        finally:
            doc.close()
            os.remove(tmp)
        img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples).convert("L")
        dec = {str(x.format): x.text for x in zxingcpp.read_barcodes(img)}
        self.assertIn("Code 128", dec, "código de barras 1D não decodificou")
        self.assertIn("QR Code", dec, "QR-CODE não decodificou")
        self.assertEqual(dec["Code 128"], CHDCE)
        self.assertEqual(dec["QR Code"], QR_URL)

        # conteúdo dentro da área imprimível da ZD220 (margem >= 2mm)
        arr = np.array(img)
        dark = arr < 100
        cols = np.where(dark.any(axis=0))[0]
        rows = np.where(dark.any(axis=1))[0]
        pxmm = 203 / 25.4
        ml = cols.min() / pxmm
        mr = (img.width - 1 - cols.max()) / pxmm
        mt = rows.min() / pxmm
        mb = (img.height - 1 - rows.max()) / pxmm
        self.assertGreaterEqual(ml, 2.0, "conteúdo toca a borda esquerda")
        self.assertGreaterEqual(mr, 2.0, "conteúdo toca a borda direita")
        self.assertGreaterEqual(mt, 2.0, "conteúdo toca a borda superior")
        self.assertGreaterEqual(mb, 2.0, "conteúdo toca a borda inferior")

    def test_01_converter_direta(self):
        """converter(): chamada direta (servidor Python) entrega etiqueta válida."""
        with open(SAMPLE, "rb") as f:
            dados = f.read()
        etiqueta = dace_engine.converter(dados)
        self.assertTrue(etiqueta, "converter() não entregou bytes")
        self._validar_etiqueta(etiqueta)

    def test_02_stdin_stdout(self):
        """Modo --stdin/--stdout (servidor Node) entrega a mesma etiqueta válida."""
        with open(SAMPLE, "rb") as f:
            dados = f.read()
        res = rodar_stdin_stdout(dados)
        self.assertEqual(res.returncode, 0, msg=res.stderr.decode("utf-8", "ignore"))
        self.assertTrue(res.stdout, "não foi entregue o PDF na saída")
        self._validar_etiqueta(res.stdout)

    def test_03_failsafe_bloqueia_pdf_sem_dados(self):
        """PDF sem dados críticos ABORTA nos dois caminhos — sem saída quebrada."""
        w = pypdf.PdfWriter()
        w.add_blank_page(width=300, height=300)
        with open(self.bad, "wb") as f:
            w.write(f)

        # caminho direto
        with open(self.bad, "rb") as f:
            dados = f.read()
        with self.assertRaises(RuntimeError):
            dace_engine.converter(dados)

        # caminho stdin/stdout: erro na saída, código não zero, sem PDF
        res = rodar_stdin_stdout(dados)
        self.assertNotEqual(res.returncode, 0, "PDF sem dados não deveria passar")
        msg = res.stdout.decode("utf-8", "ignore")
        self.assertIn("ERRO:", msg)


if __name__ == "__main__":
    unittest.main(verbosity=2)
