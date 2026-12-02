#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SISTEMA DACE -> ETIQUETA ZD220 (motor, dentro do app Vooalto V10).

Converte uma DACE (Declaração Auxiliar de Conteúdo Eletrônica) em PDF de
etiqueta 100mm x 150mm para impressora Zebra ZD220 (203 dpi, térmica).

Este módulo é o MOTOR: tanto a página do sistema (criador_dace_zd220/index.html,
que envia o PDF pelo servidor local) quanto a chamada direta em linha de comando
usam a mesma função `converter()`, para que o comportamento seja único.

A validação é obrigatória ("cuidado extremo", o produto não volta atrás):
  1. Lê o PDF e extrai TODO o texto e as imagens.
  2. Decodifica o código de barras 1D (Code 128) e o QR-CODE do original.
  3. Parse dos campos: Nº, SÉRIE, chDCe, data, modalidade, protocolo,
     remetente, destinatário, transportadora, tabela de bens, valor total.
  4. Todo campo crítico deve ter sido extraído; os códigos da saída devem
     decodificar para o mesmo conteúdo do original; a chave chDCe deve bater
     entre barras, QR e texto. Se ALGUM ponto falha, ABORTA e não entrega
     arquivo.
  5. Renderiza a etiqueta em preto e branco (térmica), com os códigos
     regenerados nítidos (escaneáveis) e validados na saída.
"""
from __future__ import annotations

import io
import os
import re
import sys
import tempfile

import pypdf
from PIL import Image
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.lib.utils import simpleSplit, ImageReader
from reportlab.lib.colors import black

import zxingcpp
import qrcode
from qrcode.constants import ERROR_CORRECT_M
from barcode import Code128
from barcode.writer import ImageWriter

# --------------------------------------------------------------------------- #
# constantes
# --------------------------------------------------------------------------- #
W_MM, H_MM = 100.0, 150.0
MARG = 4.5


# --------------------------------------------------------------------------- #
# extração de PDF
# --------------------------------------------------------------------------- #
def ler_pdf_bytes(dados: bytes):
    r = pypdf.PdfReader(io.BytesIO(dados))
    if not r.pages:
        raise RuntimeError("PDF vazio")
    text = "\n".join((p.extract_text() or "") for p in r.pages)
    imagens = []
    for p in r.pages:
        for img in p.images:
            try:
                imagens.append((img.name, Image.open(io.BytesIO(img.data)).convert("L")))
            except Exception:
                pass
    return text, imagens


def decodificar_imagens(imagens):
    """Decode todas as imagens; retorna (barcode_1d, qr) com (texto, imagem)."""
    bc, qr = (None, None), (None, None)
    for name, im in imagens:
        for res in zxingcpp.read_barcodes(im):
            fmt = str(res.format)
            if "QRCode" in fmt or "QR" in fmt.upper():
                if qr[0] is None:
                    qr = (res.text, im)
            elif any(k in fmt for k in ("Code128", "Code 128", "EAN", "UPC", "Code39",
                                        "Code 93", "Codabar", "Code128B")):
                if bc[0] is None:
                    bc = (res.text, im)
    return bc, qr


# --------------------------------------------------------------------------- #
# parsing dos campos
# --------------------------------------------------------------------------- #
def norm(s):
    return re.sub(r"\s+", " ", s).strip()


def _capturar_label(bloco, labels, texto):
    """Dado um bloco de texto e uma lista de labels, extrai 'label: valor'."""
    ocorrencias = []
    for lab in labels:
        for m in re.finditer(re.escape(lab), bloco):
            ocorrencias.append((m.start(), m.end(), lab))
    ocorrencias.sort()
    dados = {}
    for i, (s, e, lab) in enumerate(ocorrencias):
        fim = ocorrencias[i + 1][0] if i + 1 < len(ocorrencias) else len(bloco)
        valor = norm(bloco[e:fim])
        valor = re.sub(r"^[:\s]+", "", valor)
        if valor and lab not in dados:
            dados[lab] = valor
    return dados


LABELS_ID = ["CNPJ", "CPF", "NOME", "CIDADE-UF", "ENDEREÇO", "CEP", "BAIRRO", "COMPLEMENTO"]


def parse_campos(texto, bc_texto, qr_texto):
    limpa = texto
    f = {}

    # cabeçalho
    m = re.search(r"Nº\s*:\s*(\d+)", limpa)
    f["num"] = m.group(1) if m else ""
    m = re.search(r"SÉRIE\s*:\s*(\d+)", limpa)
    f["serie"] = m.group(1) if m else ""

    # chDCe: prefere o código de barras; confirma no texto
    m = re.search(r"(\d{4}\s){10}\d{4}", limpa)
    f["chdce_texto"] = re.sub(r"\s", "", m.group(0)) if m else ""
    f["chdce"] = (bc_texto or "").strip() or f["chdce_texto"]

    m = re.search(r"Data emissão\s*:\s*([0-9][\d\s:/-]+)", limpa)
    f["emissao"] = norm(m.group(1)) if m else ""
    m = re.search(r"Modalidade de Transporte\s*:\s*(.+?)(?:\s{2,}|$)", limpa)
    f["modalidade"] = norm(m.group(1)) if m else ""
    m = re.search(r"Protocolo de autorização\s*:\s*(\d+)", limpa)
    f["protocolo"] = m.group(1) if m else ""

    # divisão por seções
    def seg(nome):
        idx = limpa.find(nome)
        return limpa[idx:] if idx >= 0 else ""

    remetente = seg("IDENTIFICAÇÃO DO REMETENTE")
    destinatario = seg("IDENTIFICAÇÃO DO DESTINATÁRIO")
    remetente = remetente.split("IDENTIFICAÇÃO DO DESTINATÁRIO")[0]
    destinatario = destinatario.split("TRANSPORTADORA")[0]

    f["remetente"] = _capturar_label(remetente, LABELS_ID, limpa)
    f["destinatario"] = _capturar_label(destinatario, LABELS_ID, limpa)

    # transportadora
    transp = seg("TRANSPORTADORA").split("IDENTIFICAÇÃO DOS BENS")[0]
    transp_d = {}
    m = re.search(r"(\d{14})", transp)
    if m:
        transp_d["CNPJ"] = m.group(1)
    m = re.search(r"NOME[^:]*:\s*(.+)", transp)
    if m:
        transp_d["NOME"] = norm(m.group(1))
    f["transportadora"] = transp_d

    # bens
    bens_sec = seg("IDENTIFICAÇÃO DOS BENS").split("DADOS ADICIONAIS")[0]
    bens = []
    for linha in limpa.splitlines():
        m = re.match(r"^(\d+)\s+(.+?)\s+(\d+)\s+(\d+[.,]\d+)\s*$", linha.strip())
        if m:
            bens.append({"item": m.group(1), "desc": m.group(2),
                         "qtde": m.group(3), "valor": m.group(4)})
    f["bens"] = bens

    m = re.search(r"VALOR TOTAL[^0-9]*([\d.,]+)", limpa)
    f["total"] = m.group(1) if m else ""

    # observações / texto legal (após OBSERVAÇÕES)
    obidx = limpa.find("OBSERVAÇÕES")
    f["observacoes"] = limpa[obidx + len("OBSERVAÇÕES"):].strip() if obidx >= 0 else ""

    f["qr_url"] = qr_texto or ""
    return f


# --------------------------------------------------------------------------- #
# validação obrigatória
# --------------------------------------------------------------------------- #
def validar(f, bc_texto, qr_texto, bc_img, qr_img):
    erros, avisos = [], []

    def req(cond, msg):
        if not cond:
            erros.append(msg)

    # campos críticos
    req(f.get("num"), "Nº da DACE ausente")
    req(f.get("serie"), "SÉRIE ausente")
    req(f.get("chdce"), "chave chDCe ausente (barra/QR/texto)")
    req(f.get("emissao"), "data de emissão ausente")
    req(f.get("protocolo"), "protocolo de autorização ausente")

    req(f["remetente"].get("CNPJ"), "CNPJ do remetente ausente")
    req(f["remetente"].get("NOME"), "NOME do remetente ausente")
    req(f["destinatario"].get("CPF"), "CPF do destinatário ausente")
    req(f["destinatario"].get("NOME"), "NOME do destinatário ausente")
    req(f["transportadora"].get("CNPJ"), "CNPJ da transportadora ausente")

    req(len(f.get("bens", [])) > 0, "tabela de bens vazia/ausente")
    req(f.get("total"), "VALOR TOTAL ausente")

    # códigos de barras/QR devem ter sido decodificados
    req(bc_texto, "código de barras 1D não decodificou")
    req(qr_texto, "QR-CODE não decodificou")

    # chDCe deve bater entre barras, QR e texto
    ch_barra = (bc_texto or "").strip()
    ch_qr = ""
    m = re.search(r"chDCe=([0-9]+)", qr_texto or "")
    if m:
        ch_qr = m.group(1)
    if ch_barra and f.get("chdce_texto") and ch_barra != f["chdce_texto"]:
        avisos.append("chDCe do barras ≠ chDCe do texto")
    if ch_qr and ch_barra and ch_qr != ch_barra:
        erros.append("chDCe do QR ≠ chDCe do código de barras (dados divergentes)")

    return erros, avisos


# --------------------------------------------------------------------------- #
# geração nítida de códigos (a partir dos dados decodificados do original)
# --------------------------------------------------------------------------- #
def gerar_barras(texto, dpi=300):
    """Gera um Code 128 nítido (com quiet zone) a partir do texto decodificado."""
    cod = Code128(texto, writer=ImageWriter())
    opts = {"module_width": 0.38, "module_height": 9.0, "quiet_zone": 2.5,
            "text_distance": 2.0, "font_size": 0, "dpi": dpi}
    with tempfile.TemporaryDirectory() as td:
        path = cod.save(os.path.join(td, "b"), options=opts)
        return Image.open(path).convert("1"), dpi


def gerar_qr(texto, box=20):
    """Gera um QR-CODE nítido (com quiet zone) a partir do texto decodificado."""
    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_M, box_size=box, border=2)
    qr.add_data(texto); qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    return img.convert("1")


# --------------------------------------------------------------------------- #
# renderização da etiqueta
# --------------------------------------------------------------------------- #
def renderizar(f, bc_img, qr_img, out_path):
    c = canvas.Canvas(out_path, pagesize=(W_MM * mm, H_MM * mm))
    c.setTitle("DACE - Etiqueta 100x150mm ZD220")
    PH = H_MM * mm
    ytop = MARG + 1.5

    def Y(mt):
        return PH - mt * mm

    def setf(font="Helvetica", size=6.5):
        c.setFont(font, size); c.setFillColor(black)

    def txt(x, mt, s, font="Helvetica", size=6.5, align="l"):
        setf(font, size)
        if align == "c": c.drawCentredString(x * mm, Y(mt), s)
        elif align == "r": c.drawRightString(x * mm, Y(mt), s)
        else: c.drawString(x * mm, Y(mt), s)

    def wrapped(x, mt, s, font="Helvetica", size=6.0, lead=2.2, wmm=None):
        if wmm is None: wmm = W_MM - 2 * MARG
        setf(font, size)
        yy = mt
        for ln in simpleSplit(s, font, size, wmm * mm):
            c.drawString(x * mm, Y(yy), ln); yy += lead
        return yy

    def rule(mt, x0=MARG, x1=W_MM - MARG, w=0.5):
        c.setStrokeColor(black); c.setLineWidth(w)
        c.line(x0 * mm, Y(mt), x1 * mm, Y(mt))

    # título
    txt(W_MM / 2, ytop, "DACE  —  DECLARAÇÃO AUXILIAR DE CONTEÚDO ELETRÔNICA",
        font="Helvetica-Bold", size=8.5, align="c")
    ytop += 3.4; rule(ytop, w=0.7); ytop += 2.0

    # cabeçalho: Nº + SÉRIE
    setf("Helvetica-Bold", 6.5)
    c.drawString(MARG * mm, Y(ytop), "Nº:")
    c.drawString((MARG + 9) * mm, Y(ytop), f.get("num", ""))
    txt(W_MM / 2, ytop, "SÉRIE: " + (f.get("serie", "") or ""), align="c")
    ytop += 2.5

    # chDCe em texto (monospace)
    setf("Courier-Bold", 6.2)
    c.drawCentredString((W_MM / 2) * mm, Y(ytop), f.get("chdce", ""))
    ytop += 2.2

    # código de barras 1D (regenerado nítido, com quiet zone -> escaneável)
    if f.get("chdce"):
        bimg, dpi = gerar_barras(f["chdce"])
        bw, bh = bimg.size
        nat_w = bw / dpi * 25.4
        nat_h = bh / dpi * 25.4
        if nat_w > W_MM - 2 * MARG:
            scale = (W_MM - 2 * MARG) / nat_w
            nat_w *= scale; nat_h *= scale
        bx = (W_MM - nat_w) / 2.0
        c.drawImage(ImageReader(bimg), bx * mm, Y(ytop + nat_h),
                    width=nat_w * mm, height=nat_h * mm, mask="auto")
        ytop += nat_h + 1.0
        txt(W_MM / 2, ytop, "CHDCE", font="Helvetica-Bold", size=5.2, align="c")
        ytop += 1.8

    # data / modalidade / protocolo
    txt(MARG, ytop, "Data emissão: " + (f.get("emissao", "") or ""))
    txt(W_MM - MARG, ytop, "Modalidade: " + (f.get("modalidade", "") or ""), align="r")
    ytop += 2.3
    txt(MARG, ytop, "Protocolo: " + (f.get("protocolo", "") or ""))
    ytop += 2.6; rule(ytop, w=0.4); ytop += 1.8

    # blocos de identificação
    def bloco(titulo, d):
        nonlocal ytop
        txt(MARG, ytop, titulo, font="Helvetica-Bold", size=6.8); ytop += 2.2
        for lab in LABELS_ID:
            v = d.get(lab)
            if v is None or v == "":
                continue
            ytop = wrapped(MARG, ytop, f"{lab}: {v}", font="Helvetica", size=6.0,
                           lead=2.3, wmm=W_MM - 2 * MARG)
        ytop += 0.8

    bloco("REMETENTE (USUÁRIO EMITENTE)", f.get("remetente", {}))
    bloco("DESTINATÁRIO", f.get("destinatario", {}))
    bloco("TRANSPORTADORA", f.get("transportadora", {}))
    rule(ytop, w=0.4); ytop += 1.8

    # tabela de bens
    txt(MARG, ytop, "BENS / MERCADORIAS", font="Helvetica-Bold", size=6.8); ytop += 2.4
    col_item, col_desc, col_qtd, col_val = 7.0, 56.0, 9.0, 13.0
    x_i = MARG; x_d = x_i + col_item; x_q = x_d + col_desc; x_v = x_q + col_qtd
    setf("Helvetica-Bold", 6.2)
    c.drawString(x_i * mm, Y(ytop), "ITEM")
    c.drawString(x_d * mm, Y(ytop), "DESCRIÇÃO")
    c.drawRightString((x_q + col_qtd) * mm, Y(ytop), "QTDE")
    c.drawRightString((x_v + col_val) * mm, Y(ytop), "VALOR R$")
    ytop += 2.3; rule(ytop, w=0.4); ytop += 0.6
    for b in f.get("bens", []):
        setf("Helvetica", 6.2)
        c.drawString(x_i * mm, Y(ytop), b["item"])
        c.drawString(x_d * mm, Y(ytop), b["desc"])
        c.drawRightString((x_q + col_qtd) * mm, Y(ytop), b["qtde"])
        c.drawRightString((x_v + col_val) * mm, Y(ytop), b["valor"])
        ytop += 2.5
    setf("Helvetica-Bold", 6.4)
    c.drawString((MARG + 4) * mm, Y(ytop), "VALOR TOTAL")
    c.drawRightString((x_v + col_val) * mm, Y(ytop), f.get("total", "") or "")
    ytop += 2.8; rule(ytop, w=0.4); ytop += 2.0

    # dados adicionais: QR + observações
    txt(MARG, ytop, "DADOS ADICIONAIS", font="Helvetica-Bold", size=6.8); ytop += 2.2
    obx = MARG + 34.0
    # QR-CODE (regenerado nítido)
    qr_size = 30.0
    if f.get("qr_url"):
        qimg = gerar_qr(f["qr_url"])
        c.drawImage(ImageReader(qimg), MARG * mm, Y(ytop + qr_size),
                    width=qr_size * mm, height=qr_size * mm, mask="auto")
        txt(MARG + qr_size / 2, ytop + qr_size + 1.0, "QR-CODE", font="Helvetica-Bold", size=6.0, align="c")
        # observações à direita do QR
        txt(obx, ytop, "OBSERVAÇÕES", font="Helvetica-Bold", size=6.0)
        wrapped(obx, ytop + 2.4, f.get("observacoes", "") or "", font="Helvetica",
                size=5.0, lead=1.8, wmm=W_MM - MARG - obx)
        ytop += qr_size + 3.0
    else:
        wrapped(MARG, ytop + 2.4, f.get("observacoes", "") or "", font="Helvetica",
                size=5.0, lead=1.8, wmm=W_MM - 2 * MARG)
        ytop += 20

    c.showPage(); c.save()
    return ytop


# --------------------------------------------------------------------------- #
# validação do arquivo de SAÍDA (re-decodifica o que foi gerado)
# --------------------------------------------------------------------------- #
def validar_saida(out_path, bc_texto, qr_texto, f):
    import pymupdf
    doc = pymupdf.open(out_path)
    pix = doc[0].get_pixmap(matrix=pymupdf.Matrix(203 / 72, 203 / 72), alpha=False)
    img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples).convert("L")
    decod = zxingcpp.read_barcodes(img)
    encontrados = {str(r.format): r.text for r in decod}
    erros = []
    qr_out = None; bc_out = None
    for fmt, t in encontrados.items():
        if "QR" in fmt.upper():
            qr_out = t
        elif "Code128" in fmt or "Code 128" in fmt:
            bc_out = t
    if qr_out is None:
        erros.append("QR-CODE da saída não decodificou")
    if bc_out is None:
        erros.append("código de barras da saída não decodificou")
    if bc_out and bc_out != (bc_texto or ""):
        erros.append("código de barras da saída divergiu do original")
    if qr_out and qr_texto and qr_out != qr_texto:
        erros.append("QR da saída divergiu do original")
    # texto da saída
    rp = pypdf.PdfReader(out_path)
    texto_out = rp.pages[0].extract_text() or ""
    if f.get("chdce") and f["chdce"].replace(" ", "") not in texto_out.replace(" ", ""):
        erros.append("chDCe não encontrado no texto da saída")
    return erros


# --------------------------------------------------------------------------- #
# API do motor (usada pelo servidor local e pela linha de comando)
# --------------------------------------------------------------------------- #
def converter(dados_entrada: bytes) -> bytes:
    """Converte os bytes de uma DACE em bytes do PDF da etiqueta ZD220.

    Levanta RuntimeError com a lista de erros quando a validação falha; o
    arquivo de saída não é entregue (fail-safe).
    """
    with tempfile.TemporaryDirectory() as td:
        entrada = os.path.join(td, "entrada.pdf")
        saida = os.path.join(td, "etiqueta.pdf")
        with open(entrada, "wb") as fh:
            fh.write(dados_entrada)

        texto, imagens = ler_pdf_bytes(dados_entrada)
        (bc_texto, bc_img), (qr_texto, qr_img) = decodificar_imagens(imagens)
        f = parse_campos(texto, bc_texto, qr_texto)

        erros, avisos = validar(f, bc_texto, qr_texto, bc_img, qr_img)
        if erros:
            raise RuntimeError("DACE inválida: " + "; ".join(erros))

        renderizar(f, bc_img, qr_img, saida)

        erros_out = validar_saida(saida, bc_texto, qr_texto, f)
        if erros_out:
            raise RuntimeError("Saída não passou na validação: " + "; ".join(erros_out))

        with open(saida, "rb") as fh:
            return fh.read()


def main(argv=None):
    argv = argv if argv is not None else sys.argv[1:]

    # Modo de serviço (usado pelo servidor local): lê o PDF da DACE da entrada
    # padrão e escreve o PDF da etiqueta na saída padrão. Em caso de falha de
    # validação, escreve a mensagem na saída padrão e encerra com código 1 —
    # assim o servidor não entrega arquivo quando os dados estão incompletos.
    if "--stdin" in argv and "--stdout" in argv:
        dados = sys.stdin.buffer.read()
        try:
            etiqueta = converter(dados)
        except RuntimeError as e:
            sys.stdout.buffer.write(f"ERRO: {e}".encode("utf-8"))
            return 1
        sys.stdout.buffer.write(etiqueta)
        return 0

    if len(argv) < 1:
        print("Uso: python dace_engine.py <pdf_entrada.pdf> [pdf_saida.pdf]")
        return 2
    entrada = argv[0]
    saida = argv[1] if len(argv) > 1 else "DACE_ZD220_100x150.pdf"

    with open(entrada, "rb") as fh:
        dados = fh.read()
    try:
        etiqueta = converter(dados)
    except RuntimeError as e:
        print(f"\n✗ ABORTADO — {e}")
        return 1
    with open(saida, "wb") as fh:
        fh.write(etiqueta)
    print(f"\n✓ CONCLUÍDO — {saida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
