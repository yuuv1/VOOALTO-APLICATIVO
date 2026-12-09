# -*- coding: utf-8 -*-
"""Gera o PDF de exemplo do módulo "Etiqueta de Postagem" (Correios + DACE).

O exemplo é uma FOLHA FICTÍCIA no formato de uma etiqueta dos Correios com a
"DACE resumida" ao lado — a mesma estrutura do PDF que o usuário joga no
sistema, mas com dados inventados (nada de nome, CPF ou endereço de cliente
reais no repositório).

O que este script faz:
  1. chama `node tools/gerar_exemplo_postagem.js` para obter a matriz do
     QR-CODE e as barras do Code 128 (o Python sozinho não sabe gerar código
     de barras);
  2. monta a folha com PyMuPDF: moldura da etiqueta, logo, símbolo 2D,
     código de rastreio, faixas pretas, endereços e o painel da DACE;
  3. grava ATUALIZACAO_V10/criador_etiqueta_postagem/samples/exemplo_postagem.pdf

O PDF gerado JÁ ESTÁ NO REPOSITÓRIO — este script só é preciso para refazer o
exemplo. Precisa de Python 3.10+ com PyMuPDF (`pip install pymupdf`) e de
Node 20+ (para o passo 1).

Uso:  python3 tools/gerar_exemplo_postagem.py
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import zlib
import struct

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(BASE, 'ATUALIZACAO_V10')
SAIDA = os.path.join(APP, 'criador_etiqueta_postagem', 'samples', 'exemplo_postagem.pdf')
LOGO = os.path.join(APP, 'assets', 'logo_empresa.png')

# ── dados fictícios ────────────────────────────────────────────────────────
DESTINATARIO = [
    'MARIA DE TESTE SILVA',
    'RUA EXEMPLO DE TESTE, 100',
    'BAIRRO DO TESTE',
    '30000000 CIDADE TESTE/MG',
]
REMETENTE = [
    'VOO ALTO CONFECCOES LTDA',
    'Avenida Jacinto Alves de Abreu, 212 QD.09 LT.32',
    'Residencial Vereda dos Buritis',
    '74370661 Goiânia/GO',
]
# Linhas de base (de cima para baixo) do painel da DACE — as mesmas da
# etiqueta real, para o motor ler o documento do mesmo jeito.
DACE_POSICOES = (43.0, 56.0, 69.0, 82.0, 98.9, 115.0, 126.4, 141.0,
                  161.0, 174.0, 187.0, 198.6, 220.0, 231.6)
DACE_LINHAS = [
    ('Nº: 88299037\tSÉRIE: 001', ''),
    ('DATA DE EMISSÃO: 08/12/2026 11:39:51', ''),
    ('PROTOCOLO DE AUTORIZAÇÃO: 3522600006859353', ''),
    ('MODALIDADE DO TRANSPORTE: 0 - TRANSPORTE PELOS CORREIOS', ''),
    ('CNPJ REMETENTE (USUARIO EMITENTE): 51919138000120', ''),
    ('NOME REMETENTE: VOO ALTO CONFECCOES LTDA', ''),
    ('CIDADE-UF REMETENTE: GOIÂNIA-GO', ''),
    ('ENDEREÇO REMETENTE: AVENIDA JACINTO ALVES DE ABREU', ''),
    ('IDOUTROS DESTINATARIO: 00000000000', ''),
    ('NOME DESTINATARIO: MARIA DE TESTE SILVA', ''),
    ('CIDADE-UF DESTINATÁRIO: CIDADE TESTE-MG', ''),
    ('ENDEREÇO DESTINATÁRIO: RUA EXEMPLO DE TESTE', ''),
    ('CNPJ FISCO/ MARKETPLACE/TRANSPORTADOR: 34.028.316/0001-03', ''),
    ('NOME FISCO/ MARKETPLACE/ TRANSPORTADOR: CORREIOS', ''),
]


# ── PNG mínimo (sem dependência externa) ───────────────────────────────────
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


def png_simbolo_2d(caminho, modulos=40):
    """Símbolo 2D inventado (matriz de módulos). Não decodifica — é
    justamente o caso que o sistema resolve COPIANDO, sem regenerar."""
    celula = 10
    lado = modulos * celula
    px = bytearray(b'\xff' * (lado * lado * 3))
    semente = 20260808
    for r in range(modulos):
        for c in range(modulos):
            semente = (semente * 1103515245 + 12345) & 0x7fffffff
            if (semente >> 16) % 100 < 46:
                for dy in range(celula):
                    base = ((r * celula + dy) * lado + c * celula) * 3
                    px[base:base + celula * 3] = b'\x00' * (celula * 3)
    return escrever_png(caminho, lado, lado, bytes(px))


def png_circulo(caminho, lado=160):
    px = bytearray(b'\xff' * (lado * lado * 3))
    raio = lado * 0.46
    centro = lado / 2.0
    for y in range(lado):
        for x in range(lado):
            if (x - centro) ** 2 + (y - centro) ** 2 <= raio ** 2:
                base = (y * lado + x) * 3
                px[base:base + 3] = bytes((0, 96, 200))
    return escrever_png(caminho, lado, lado, bytes(px))


def png_faixa(caminho, largura=200, altura=60):
    """Imagem larga e "chapada" — o oposto de um código (serve para provar que
    o sistema não confunde logo com código de barras)."""
    px = bytearray(b'\xff' * (largura * altura * 3))
    for y in range(altura):
        for x in range(largura):
            if 20 <= x < 60 or 80 <= x < 140 or 160 <= x < 185:
                base = (y * largura + x) * 3
                px[base:base + 3] = bytes((20, 40, 80))
    return escrever_png(caminho, largura, altura, bytes(px))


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

    pasta_tmp = os.path.join(BASE, 'tools', '.exemplo_postagem_tmp')
    os.makedirs(pasta_tmp, exist_ok=True)
    simbolo = png_simbolo_2d(os.path.join(pasta_tmp, 'simbolo.png'))
    circulo = png_circulo(os.path.join(pasta_tmp, 'circulo.png'))
    faixa = png_faixa(os.path.join(pasta_tmp, 'faixa.png'))

    doc = pymupdf.open()
    pagina = doc.new_page(width=612, height=792)          # Letter

    preto = (0, 0, 0)
    branco = (1, 1, 1)

    # ── moldura da etiqueta de postagem ─────────────────────────────────────
    pagina.draw_rect(pymupdf.Rect(5, 10, 294, 390), color=(0, 0, 0), width=0.9)

    # ── logo do cliente ────────────────────────────────────────────────────
    if os.path.exists(LOGO):
        pagina.insert_image(pymupdf.Rect(15, 18, 85.9, 88.9), filename=LOGO)

    # ── símbolo 2D dos Correios (o que NÃO se decodifica: vai copiado) ─────
    pagina.insert_image(pymupdf.Rect(107.7, 19.9, 175.6, 87.9), filename=simbolo)

    # ── círculo decorativo (imagem chapada: NÃO pode virar código) ────────
    pagina.insert_image(pymupdf.Rect(209.3, 31.2, 266.0, 87.9), filename=circulo)

    # ── logo dos Correios (imagem larga ao lado da faixa DESTINATÁRIO) ─────
    pagina.insert_image(pymupup_rect(228.3, 190.1, 288.2, 203.6) if False else
                         pymupdf.Rect(228.3, 190.1, 288.2, 203.6), filename=faixa)

    # ── cabeçalho da etiqueta ─────────────────────────────────────────────
    pagina.insert_text((15, 103.9), 'NF.:', fontsize=8, color=preto)
    pagina.insert_text((15, 113.9), 'Pedido:', fontsize=8, color=preto)
    pagina.insert_text((103.7, 103.9), 'Contrato: 9988776655', fontsize=8, color=preto)
    pagina.insert_text((111.7, 113.9), 'PAC CONTRATO', fontsize=8, color=preto)
    pagina.insert_text((52, 126.4), 'AP 123 456 789 BR', fontsize=11, color=preto)
    pagina.insert_text((188.3, 137.4), 'VD', fontsize=10, color=preto)
    pagina.insert_text((15, 171.1), 'Recebedor: ___________________________________',
                       fontsize=8, color=preto)
    pagina.insert_text((15, 183.1), 'Assinatura: ________________ Documento: ________________',
                       fontsize=8, color=preto)

    # ── código de rastreio em VETOR (o mesmo desenho dos Correios) ─────────
    def desenhar_barras(rect, barras, largura_real):
        # Code 128 é um conjunto de barras com largura MÚLTIPLA do módulo: um
        # traço de 1 pt em volta de cada barra (o default do draw_rect)
        # engorda a barra e come o espaço — e o ZXing deixa de ler. Por isso
        # o contorno some (width=0) e só o preenchimento fica.
        escala = largura_real / max(b['x'] + b['w'] for b in barras)
        for b in barras:
            x0 = rect[0] + b['x'] * escala
            x1 = x0 + b['w'] * escala
            pagina.draw_rect(pymupdf.Rect(x0, rect[1], x1, rect[3]),
                             color=None, fill=preto, width=0)

    desenhar_barras((15, 128.4, 174.7, 159.1), dados['barras']['rastreio'], 159.7)
    desenhar_barras((15, 242.7, 128.1, 285.7), dados['barras']['cep'], 113.1)

    # ── faixa DESTINATÁRIO ────────────────────────────────────────────────
    pagina.draw_rect(pymupdf.Rect(5, 188.1, 96.7, 203.6), color=preto, fill=preto)
    pagina.insert_text((15, 198.6), 'DESTINATÁRIO', fontsize=8.5, color=branco)
    for y, linha in zip((213.6, 222.6, 231.6, 240.6), DESTINATARIO):
        pagina.insert_text((15, y), linha, fontsize=11, color=preto)
    pagina.insert_text((136.7, 250.1), 'Obs:', fontsize=10, color=preto)

    # ── remetente ─────────────────────────────────────────────────────────
    pagina.insert_text((15, 296.0), 'REMETENTE:', fontsize=11, color=preto)
    for y, linha in zip((307.7, 319.7, 328.7, 337.7), REMETENTE):
        pagina.insert_text((15, y), linha, fontsize=10, color=preto)

    # ── faixa de entrega ──────────────────────────────────────────────────
    pagina.draw_rect(pymupdf.Rect(5, 345.7, 294, 357.7), color=preto, fill=preto)
    pagina.insert_text((15, 355), 'ENTREGA NO VIZINHO', fontsize=10, color=branco)
    pagina.insert_text((15, 368), 'NÃO AUTORIZADA', fontsize=10, color=preto)

    # ── painel da DACE (lado direito) ─────────────────────────────────────
    pagina.insert_text((316.9, 23.0), 'DACE RESUMIDA - DECLARAÇÃO AUXILIAR DE CONTEÚDO ELETRÔNICA',
                        fontsize=11, color=preto)
    for y, (linha, extra) in zip(DACE_POSICOES, DACE_LINHAS):
        pagina.insert_text((330, y), linha, fontsize=8, color=preto)
    pagina.insert_text((416.7, 326.0), 'Chave de Acesso DC-e', fontsize=9, color=preto)
    pagina.insert_text((360.6, 346.0), dados['chave'], fontsize=8, color=preto)

    # ── QR-CODE da DACE ───────────────────────────────────────────────────
    import tempfile
    with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
        caminho_qr = tmp.name
    n = len(dados['qr']['matriz'])
    celula = 6
    lado = n * celula
    px = bytearray(b'\xff' * (lado * lado * 3))
    for r in range(n):
        for c in range(n):
            if dados['qr']['matriz'][r][c]:
                for dy in range(celula):
                    base = ((r * celula + dy) * lado + c * celula) * 3
                    px[base:base + celula * 3] = b'\x00' * (celula * 3)
    escrever_png(caminho_qr, lado, lado, bytes(px))
    pagina.insert_image(pymupdf.Rect(316, 238, 369.8, 291.8), filename=caminho_qr)
    os.unlink(caminho_qr)

    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    doc.save(SAIDA, garbage=4, deflate=True)
    doc.close()

    for arquivo in (simbolo, circulo, faixa):
        os.unlink(arquivo)
    os.rmdir(pasta_tmp)

    print('exemplo gerado: %s (%d bytes)' % (SAIDA, os.path.getsize(SAIDA)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
