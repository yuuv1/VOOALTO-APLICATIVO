# -*- coding: utf-8 -*-
"""Gera o PDF de exemplo da etiqueta DESENHADA (sem texto nenhum).

Existe etiqueta que o transportador entrega só com o DESENHO pronto: o
endereço, os códigos e o resto vêm em vetor, sem uma linha de texto. É o
formato que o motor não conseguia ler (ele lê o texto e redesenha) — e,
para o despacho, é o arquivo que chega na mão todo dia.

Este script monta uma folha assim, com dados INVENTADOS (nada de nome,
CPF ou endereço de cliente real no repositório):

  * uma folha A4 com DUAS caixas lado a lado: a de postagem e a da DACE;
  * dentro delas, só desenho: letras como polígonos, o QR e os códigos
    de barras como IMAGENS (é assim que vem no arquivo real);
  * o conteúdo da página começa com um "cm" de escala e espelho — é o que
    o sistema do transportador usa e é o que expõe a composição das
    matrizes (a imagem saía num lugar absurdo quando ela era feita na
    ordem errada).

O PDF gerado JÁ ESTÁ NO REPOSITÓRIO — este script só é preciso para
refazer o exemplo. Precisa de Python 3.10+ com PyMuPDF e de Node 20+
(para o passo 1).

Uso:  python3 tools/gerar_exemplo_desenhado.py
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import zlib
import struct

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(BASE, 'ATUALIZACAO_V10')
SAIDA = os.path.join(APP, 'criador_etiqueta_postagem', 'samples', 'exemplo_desenhado.pdf')

# A folha e a escala do "cm" inicial (como o sistema do transportador).
LARG_PAGINA = 595.32
ALT_PAGINA = 841.92
ESCALA = 0.75

# As duas caixas da folha (em pontos, de cima para baixo).
POSTAGEM = (12.6, 23.7, 293.4, 411.0)
DACE = (301.7, 23.7, 582.5, 411.0)


# ── PNG mínimo (sem dependência externa) ────────────────────────────────────
def escrever_png(caminho, largura, altura, pixels):
    """pixels: bytes RGB, largura*altura*3."""
    bruto = b''.join(b'\x00' + pixels[y * largura * 3:(y + 1) * largura * 3]
                     for y in range(altura))

    def bloco(tipo, dados):
        return (struct.pack('>I', len(dados)) + tipo + dados +
                struct.pack('>I', zlib.crc32(tipo + dados) & 0xffffffff))

    png = (b'\x89PNG\r\n\x1a\n' +
           bloco(b'IHDR', struct.pack('>IIBBBBB', largura, altura, 8, 2, 0, 0, 0)) +
           bloco(b'IDAT', zlib.compress(bruto, 9)) +
           bloco(b'IEND', b''))
    with open(caminho, 'wb') as f:
        f.write(png)
    return caminho


def png_qr(caminho, matriz, celula=6):
    """O QR da chave de acesso, como imagem (é assim que vem no arquivo
    real: o QR é uma imagem dentro da folha desenhada)."""
    n = len(matriz)
    lado = n * celula
    px = bytearray(b'\xff' * (lado * lado * 3))
    for r in range(n):
        for c in range(n):
            if not matriz[r][c]:
                continue
            for dy in range(celula):
                base = ((r * celula + dy) * lado + c * celula) * 3
                px[base:base + celula * 3] = b'\x00' * (celula * 3)
    return escrever_png(caminho, lado, lado, bytes(px))


def png_codigo_barras(caminho, barras, largura, altura):
    """O código de barras, como imagem. `barras` é a lista de barras do
    Code 128 (x, w) em unidades de módulo."""
    total = max((b['x'] + b['w'] for b in barras), default=1)
    px = bytearray(b'\xff' * (largura * altura * 3))
    for b in barras:
        x0 = int(b['x'] / total * largura)
        x1 = max(x0 + 1, int((b['x'] + b['w']) / total * largura))
        for x in range(x0, min(x1, largura)):
            for y in range(altura):
                base = (y * largura + x) * 3
                px[base:base + 3] = b'\x00\x00\x00'
    return escrever_png(caminho, largura, altura, bytes(px))


def png_logo(caminho, lado=160):
    """Um logo qualquer (chapado): serve para provar que o sistema não
    confunde imagem decorativa com código."""
    px = bytearray(b'\xff' * (lado * lado * 3))
    for y in range(lado):
        for x in range(lado):
            if (x - lado / 2) ** 2 + (y - lado / 2) ** 2 <= (lado * 0.45) ** 2:
                base = (y * lado + x) * 3
                px[base:base + 3] = bytes((20, 40, 80))
    return escrever_png(caminho, lado, lado, bytes(px))


# ── coordenadas: do desenho (de cima para baixo) para o espaço do "cm" ─────
# O "cm" inicial (escala 0,75 e espelho do Y) é aplicado ao CONTEÚDO: o
# que é escrito no fluxo é o desenho dividido por 0,75. O PyMuPDF escreve
# o fluxo com o Y de baixo para cima, e a API dele tem a origem no canto
# superior — daí a troca.
def ux(x):
    """X do desenho → X do conteúdo."""
    return x / ESCALA


def uy(y):
    """Y do desenho (de cima para baixo) → Y do conteúdo (de baixo para cima)."""
    return ALT_PAGINA - y / ESCALA


def rect(desenho):
    import pymupdf
    x0, y0, x1, y1 = desenho
    return pymupdf.Rect(ux(x0), uy(y1), ux(x1), uy(y0))


def main():
    try:
        import pymupdf
    except ImportError:
        print('Erro: falta o PyMuPDF (pip install pymupdf).', file=sys.stderr)
        return 1

    arte = subprocess.run(
        ['node', os.path.join(BASE, 'tools', 'gerar_exemplo_postagem.js')],
        capture_output=True, text=True, check=True)
    dados = json.loads(arte.stdout)

    pasta_tmp = os.path.join(BASE, 'tools', '.exemplo_desenhado_tmp')
    os.makedirs(pasta_tmp, exist_ok=True)
    qr = png_qr(os.path.join(pasta_tmp, 'qr.png'), dados['qr']['matriz'])
    chave_barras = png_codigo_barras(os.path.join(pasta_tmp, 'chave.png'),
                                     dados['barras2']['cep'] + dados['barras2']['rastreio'],
                                     900, 120)
    rastreio_barras = png_codigo_barras(os.path.join(pasta_tmp, 'rastreio.png'),
                                        dados['barras']['rastreio'], 900, 120)
    logo = png_logo(os.path.join(pasta_tmp, 'logo.png'))

    doc = pymupdf.open()
    pagina = doc.new_page(width=LARG_PAGINA, height=ALT_PAGINA)

    # ── as duas caixas (o contorno da etiqueta) ────────────────────────────
    pagina.draw_rect(rect(POSTAGEM), color=(0, 0, 0), width=0.9)
    pagina.draw_rect(rect(DACE), color=(0, 0, 0), width=0.9)

    # ── o "texto" da etiqueta: letras desenhadas como POLÍGONOS ───────────
    # (é o que o sistema do transportador entrega: o desenho, não o texto)
    def letra(x, y, larg, alt):
        """Um quadrilátero que faz de letra."""
        return [pymupdf.Point(ux(x), uy(y)),
                pymupdf.Point(ux(x + larg), uy(y)),
                pymupdf.Point(ux(x + larg), uy(y + alt)),
                pymupdf.Point(ux(x), uy(y + alt))]

    def bloco_de_texto(x, y, larg, alt, n_letras):
        """Uma "linha" de letras desenhadas (nada de texto de verdade)."""
        forma = pagina.new_shape()
        semente = 12345
        inicio = x
        for _ in range(n_letras):
            semente = (semente * 1103515245 + 12345) & 0x7fffffff
            largura_letra = 3.0 + (semente >> 17) % 4
            forma.draw_polyline(letra(x, y, largura_letra, alt))
            x += largura_letra + 2.2
            if x > inicio + larg:
                break
        forma.finish(color=(0, 0, 0), fill=(0, 0, 0), closePath=True)
        # finish() só fecha o caminho; commit() é quem escreve na página.
        forma.commit()

    # cabeçalho da postagem (à direita do logo)
    bloco_de_texto(90, 34, 190, 9, 22)
    bloco_de_texto(90, 52, 190, 7, 20)
    bloco_de_texto(20, 100, 240, 7, 30)
    bloco_de_texto(20, 114, 120, 7, 14)
    # nome do destinatário (em maiúsculas, maior)
    bloco_de_texto(20, 140, 250, 11, 22)
    bloco_de_texto(20, 160, 250, 7, 28)
    bloco_de_texto(20, 174, 200, 7, 24)
    bloco_de_texto(20, 188, 240, 7, 28)
    # caixa de peso
    bloco_de_texto(180, 210, 90, 9, 9)
    # campos de baixo
    bloco_de_texto(20, 250, 260, 8, 30)
    bloco_de_texto(20, 282, 200, 8, 22)

    # ── o texto da DACE (também desenhado) ─────────────────────────────────
    bloco_de_texto(310, 32, 260, 8, 30)
    bloco_de_texto(310, 52, 250, 7, 28)
    bloco_de_texto(310, 66, 250, 7, 28)
    bloco_de_texto(310, 80, 250, 7, 28)
    bloco_de_texto(310, 94, 250, 7, 28)
    bloco_de_texto(310, 108, 250, 7, 28)
    bloco_de_texto(310, 122, 250, 7, 28)
    bloco_de_texto(310, 136, 250, 7, 28)
    bloco_de_texto(310, 150, 250, 7, 28)
    bloco_de_texto(310, 164, 250, 7, 28)
    bloco_de_texto(310, 280, 250, 8, 28)

    # ── as imagens (QR, códigos de barras e logo) ─────────────────────────
    pagina.insert_image(rect((20, 30, 80, 90)), filename=logo)
    pagina.insert_image(rect((22, 300, 284, 340)), filename=rastreio_barras)
    pagina.insert_image(rect((310, 200, 380, 270)), filename=qr)
    pagina.insert_image(rect((310, 300, 574, 340)), filename=chave_barras)

    # ── o "cm" inicial: escala e espelho (como o sistema do transportador) ──
    # A página tem vários fluxos de conteúdo, mas o PDF concatena todos: o
    # "cm" vai no PRIMEIRO, e vale para o resto (que é como o navegador
    # também lê).
    conteudos = pagina.get_contents()
    if conteudos:
        xref = conteudos[0]
        bruto = doc.xref_stream(xref)
        cm = ('%f 0 0 %f 0 %f cm\n' % (ESCALA, -ESCALA, ALT_PAGINA)).encode('latin-1')
        doc.update_stream(xref, cm + bruto)

    doc.save(SAIDA, garbage=4, deflate=True)
    doc.close()
    # Os PNGs eram só intermediários: o PDF final é que fica.
    shutil.rmtree(pasta_tmp, ignore_errors=True)
    print('Gerado:', SAIDA)
    return 0


if __name__ == '__main__':
    sys.exit(main())
