#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Teste de regressão do sistema DACE -> ZD220.

Garante que o produto NÃO volta atrás: toda vez que o conversor roda no
PDF de exemplo, a etiqueta resultante tem o tamanho certo, preserva TODOS
os dados e o código de barras 1D + QR-CODE decodificam corretamente.
Além disso, testa o fail-safe: um PDF sem os dados críticos ABORTA e não
entrega arquivo (não há saída quebrada).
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
CONVERTER = os.path.join(HERE, "dace_to_zd220.py")
SAMPLE = os.path.join(HERE, "samples", "exemplo_dace.pdf")

CHDCE = "52261234028316000103990010861234791403526987"
QR_URL = "https://www.fazenda.pr.gov.br/dce/qrcode?chDCe=" + CHDCE + "&tpAmb=1"


def run_converter(entrada, saida):
    return subprocess.run(
        [sys.executable, CONVERTER, entrada, saida],
        capture_output=True, text=True,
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

    def test_01_gera_etiqueta_valida(self):
        res = run_converter(SAMPLE, self.out)
        self.assertEqual(res.returncode, 0, msg=res.stderr)
        self.assertTrue(os.path.exists(self.out), "não foi entregue o arquivo de saída")

        # 1) tamanho exato da etiqueta
        r = pypdf.PdfReader(self.out)
        p = r.pages[0]
        w = float(p.mediabox.width) / 72 * 25.4
        h = float(p.mediabox.height) / 72 * 25.4
        self.assertAlmostEqual(w, 100.0, places=1)
        self.assertAlmostEqual(h, 150.0, places=1)
        self.assertEqual(len(r.pages), 1)

        # 2) TODOS os dados críticos preservados
        txt = p.extract_text() or ""
        for needle in [
            "DECLARAÇÃO AUXILIAR DE CONTEÚDO",
            "86123479",        # Nº
            "001",             # SÉRIE
            "51919138000120",  # CNPJ remetente
            "VOO ALTO CONFECCOES",
            "JACINTO ALVES DE ABREU",
            "15069260618",     # CPF destinatário
            "EDUARDA SEABRA",
            "CLODOMIRO DE AQUINO",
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

        # 3) código de barras 1D + QR-CODE decodificam na saída
        doc = pymupdf.open(self.out)
        pix = doc[0].get_pixmap(matrix=pymupdf.Matrix(203 / 72, 203 / 72), alpha=False)
        img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples).convert("L")
        dec = {str(x.format): x.text for x in zxingcpp.read_barcodes(img)}
        self.assertIn("Code 128", dec, "código de barras 1D não decodificou")
        self.assertIn("QR Code", dec, "QR-CODE não decodificou")
        self.assertEqual(dec["Code 128"], CHDCE)
        self.assertEqual(dec["QR Code"], QR_URL)

        # 4) conteúdo dentro da área imprimível da ZD220 (margem >= 2mm)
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

    def test_02_failsafe_bloqueia_pdf_sem_dados(self):
        # PDF vazio: não tem Nº, nem barras, nem QR -> deve ABORTAR sem entregar
        w = pypdf.PdfWriter()
        w.add_blank_page(width=300, height=300)
        with open(self.bad, "wb") as f:
            w.write(f)
        res = run_converter(self.bad, self.out)
        self.assertNotEqual(res.returncode, 0, "PDF sem dados não deveria passar")
        self.assertFalse(os.path.exists(self.out), "fail-safe deveria impedir a saída")
        self.assertIn("ABORTADO", res.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
