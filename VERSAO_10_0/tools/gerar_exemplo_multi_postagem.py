# -*- coding: utf-8 -*-
"""Gera um PDF de exemplo com DUAS etiquetas na MESMA folha.

É o caso que o usuário.Relatou: "existem arquivos que tem mais de uma
etiqueta por folha". O sistema precisa pegar as duas, separá-las e gerar
um PDF de DUAS páginas (uma por etiqueta), cada uma com 100×150 mm.

A folha tem:
  - etiqueta 1 (canto superior esquerdo) + o painel da DACE 1 ao lado;
  - etiqueta 2 (canto inferior esquerdo) + o painel da DACE 2 ao lado.

Dados fictícios: nenhuma informação real de cliente.

Uso:  python3 tools/gerar_exemplo_multi_postagem.py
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
SAIDA = os.path.join(APP, 'criador_etiqueta_postagem', 'samples', 'exemplo_multi_postagem.pdf')
LOGO = os.path.join(APP, 'assets', 'logo_empresa.png')

# ── dados fictícios ────────────────────────────────────────────────────────
ETIQUETAS = [
    {
        'destinatario': [
            'MARIA DE TESTE SILVA',
            'RUA EXEMPLO DE TESTE, 100',
            'BAIRRO DO TESTE',
            '30000000 CIDADE TESTE/MG',
        ],
        'remetente': [
            'VOO ALTO CONFECCOES LTDA',
            'Avenida Jacinto Alves de Abreu, 212 QD.09 LT.32',
            'Residencial Vereda dos Buritis',
            '74370661 Goiânia/GO',
        ],
        'rastreio': 'AP123456789BR',
        'cep': '30000000',
        'contrato': '9988776655',
        'dace': [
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
        ],
        'chave': '52261234028316000103990010882990371408540454',
    },
    {
        'destinatario': [
            'JOSE DE TESTE SOUZA',
            'AVENIDA DAS INDUSTRIAS, 450',
            'DISTRITO INDUSTRIAL',
            '40000000 CIDADE TESTE/MG',
        ],
        'remetente': [
            'VOO ALTO CONFECCOES LTDA',
            'Avenida Jacinto Alves de Abreu, 212 QD.09 LT.32',
            'Residencial Vereda dos Buritis',
            '74370661 Goiânia/GO',
        ],
        'rastreio': 'AP987654321BR',
        'cep': '40000000',
        'contrato': '9988776655',
        'dace': [
            ('Nº: 88299038\tSÉRIE: 001', ''),
            ('DATA DE EMISSÃO: 08/12/2026 11:45:12', ''),
            ('PROTOCOLO DE AUTORIZAÇÃO: 3522600006859354', ''),
            ('MODALIDADE DO TRANSPORTE: 0 - TRANSPORTE PELOS CORREIOS', ''),
            ('CNPJ REMETENTE (USUARIO EMITENTE): 51919138000120', ''),
            ('NOME REMETENTE: VOO ALTO CONFECCOES LTDA', ''),
            ('CIDADE-UF REMETENTE: GOIÂNIA-GO', ''),
            ('ENDEREÇO REMETENTE: AVENIDA JACINTO ALVES DE ABREU', ''),
            ('IDOUTROS DESTINATARIO: 00000000000', ''),
            ('NOME DESTINATARIO: JOSE DE TESTE SOUZA', ''),
            ('CIDADE-UF DESTINATÁRIO: CIDADE TESTE-MG', ''),
            ('ENDEREÇO DESTINATARIO: AVENIDA DAS INDUSTRIAS', ''),
            ('CNPJ FISCO/ MARKETPLACE/TRANSPORTADOR: 34.028.316/0001-03', ''),
            ('NOME FISCO/ MARKETPLACE/ TRANSPORTADOR: CORREIOS', ''),
        ],
        'chave': '52261234028316000103990010882990381408540455',
    },
]

DACE_POSICOES = (43.0, 56.0, 69.0, 82.0, 98.9, 115.0, 126.4, 141.0,
                  161.0, 174.0, 187.0, 198.6, 220.0, 231.6)


def escrever_png(caminho, largura, altura, pixels):
    bruto = b''.join(b'\x00' + pixels[y * largura * 3:(y + 1) * largura * 3]
                     for y in range(altura))

    def bloco(tipo, dados):
        return (struct.pack('>I', len(dados)) + tipo + dados +
                struct.pack('>I', zlib.crc32(tipo + dados) & 0xffffffff))

    png = (b'\x89PNG\r\n\x1a\n' +
           bloco(b'IHDR', struct.pack('>IIBBBBB', largura, altura, 8, 2, 0, 0, 0)) +
           bloco(b'IDAT', zlib.compress(bruto, 9)) +
           bloco(b'IEND', b''))
    if caminho is None:
        return png
    with open(caminho, 'wb') as f:
        f.write(png)
    return caminho


def png_simbolo_2d(caminho, modulos=40, semente=20260808):
    celula = 10
    lado = modulos * celula
    px = bytearray(b'\xff' * (lado * lado * 3))
    for r in range(modulos):
        for c in range(modulos):
            semente = (semente * 1103515245 + 12345) & 0x7fffffff
            if (semente >> 16) % 100 < 46:
                for linha_qr in range(celula):
                    base = ((r * celula + linha_qr) * lado + c * celula) * 3
                    px[base:base + celula * 3] = b'\x00' * (celula * 3)
    return escrever_png(caminho, lado, lado, bytes(px))


def png_bytes(largura, pixels):
    """PNG quadrado em memória (mesmo formato de escrever_png, sem disco)."""
    return escrever_png(None, largura, largura, pixels)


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

    pasta_tmp = os.path.join(BASE, 'tools', '.exemplo_multi_tmp')
    os.makedirs(pasta_tmp, exist_ok=True)
    simbolo = png_simbolo_2d(os.path.join(pasta_tmp, 'simbolo.png'))
    circulo = png_circulo(os.path.join(pasta_tmp, 'circulo.png'))
    faixa = png_faixa(os.path.join(pasta_tmp, 'faixa.png'))

    doc = pymupdf.open()
    # A folha tem o DOBRO da altura de uma Letter: duas etiquetas empilhadas.
    pagina = doc.new_page(width=612, height=1584)

    preto = (0, 0, 0)
    branco = (1, 1, 1)

    def desenhar_barras(pag, rect, barras, largura_real):
        escala = largura_real / max(b['x'] + b['w'] for b in barras)
        for b in barras:
            x0 = rect[0] + b['x'] * escala
            x1 = x0 + b['w'] * escala
            pag.draw_rect(pymupdf.Rect(x0, rect[1], x1, rect[3]),
                          color=None, fill=preto, width=0)

    for indice, et in enumerate(ETIQUETAS):
        dy = indice * 792.0

        def Y(v):
            return v + dy

        # ── moldura da etiqueta ────────────────────────────────────────────
        pagina.draw_rect(pymupdf.Rect(5, Y(10), 294, Y(390)), color=preto, width=0.9)

        if os.path.exists(LOGO):
            pagina.insert_image(pymupdf.Rect(15, Y(18), 85.9, Y(88.9)), filename=LOGO)
        pagina.insert_image(pymupdf.Rect(107.7, Y(19.9), 175.6, Y(87.9)), filename=simbolo)
        pagina.insert_image(pymupdf.Rect(209.3, Y(31.2), 266.0, Y(87.9)), filename=circulo)
        pagina.insert_image(pymupdf.Rect(228.3, Y(190.1), 288.2, Y(203.6)), filename=faixa)

        # ── cabeçalho ──────────────────────────────────────────────────────
        pagina.insert_text((15, Y(103.9)), 'NF.:', fontsize=8, color=preto)
        pagina.insert_text((15, Y(113.9)), 'Pedido:', fontsize=8, color=preto)
        pagina.insert_text((103.7, Y(103.9)), 'Contrato: ' + et['contrato'], fontsize=8, color=preto)
        pagina.insert_text((111.7, Y(113.9)), 'PAC CONTRATO', fontsize=8, color=preto)
        pagina.insert_text((52, Y(126.4)), et['rastreio'][:2] + ' ' +
                           et['rastreio'][2:11] + ' ' + et['rastreio'][11:], fontsize=11, color=preto)
        pagina.insert_text((188.3, Y(137.4)), 'VD', fontsize=10, color=preto)
        pagina.insert_text((15, Y(171.1)), 'Recebedor: ___________________________________',
                           fontsize=8, color=preto)
        pagina.insert_text((15, Y(183.1)), 'Assinatura: ________________ Documento: ________________',
                           fontsize=8, color=preto)

        # ── códigos de barras ──────────────────────────────────────────────
        barras = dados['barras'] if indice == 0 else dados['barras2']
        desenhar_barras(pagina, (15, Y(128.4), 174.7, Y(159.1)),
                        barras['rastreio'], 159.7)
        desenhar_barras(pagina, (15, Y(242.7), 128.1, Y(285.7)),
                        barras['cep'], 113.1)

        # ── faixa DESTINATÁRIO ─────────────────────────────────────────────
        pagina.draw_rect(pymupdf.Rect(5, Y(188.1), 96.7, Y(203.6)), color=preto, fill=preto)
        pagina.insert_text((15, Y(198.6)), 'DESTINATÁRIO', fontsize=8.5, color=branco)
        for y, linha in zip((213.6, 222.6, 231.6, 240.6), et['destinatario']):
            pagina.insert_text((15, Y(y)), linha, fontsize=11, color=preto)
        pagina.insert_text((136.7, Y(250.1)), 'Obs:', fontsize=10, color=preto)

        # ── remetente ──────────────────────────────────────────────────────
        pagina.insert_text((15, Y(296.0)), 'REMETENTE:', fontsize=11, color=preto)
        for y, linha in zip((307.7, 319.7, 328.7, 337.7), et['remetente']):
            pagina.insert_text((15, Y(y)), linha, fontsize=10, color=preto)

        # ── faixa de entrega ───────────────────────────────────────────────
        pagina.draw_rect(pymupdf.Rect(5, Y(345.7), 294, Y(357.7)), color=preto, fill=preto)
        pagina.insert_text((15, Y(355)), 'ENTREGA NO VIZINHO', fontsize=10, color=branco)
        pagina.insert_text((15, Y(368)), 'NÃO AUTORIZADA', fontsize=10, color=preto)

        # ── painel da DACE ─────────────────────────────────────────────────
        pagina.insert_text((316.9, Y(23.0)),
                           'DACE RESUMIDA - DECLARAÇÃO AUXILIAR DE CONTEÚDO ELETRÔNICA',
                           fontsize=11, color=preto)
        for y, (linha, extra) in zip(DACE_POSICOES, et['dace']):
            pagina.insert_text((330, Y(y)), linha, fontsize=8, color=preto)
        pagina.insert_text((416.7, Y(326.0)), 'Chave de Acesso DC-e', fontsize=9, color=preto)
        pagina.insert_text((360.6, Y(346.0)), et['chave'], fontsize=8, color=preto)

        # ── QR-CODE da DACE (o de cada etiqueta é o seu) ──────────────────
        # A imagem vai por STREAM: o PyMuPDF só lê o arquivo no momento de
        # salvar, e um arquivo temporário apagado antes disso colocaria o
        # QR da segunda etiqueta em cima do da primeira.
        matriz = dados['qr']['matriz'] if indice == 0 else dados['qr2']['matriz']
        n = len(matriz)
        celula = 6
        lado = n * celula
        px = bytearray(b'\xff' * (lado * lado * 3))
        for r in range(n):
            for c in range(n):
                if matriz[r][c]:
                    for linha_qr in range(celula):
                        base = ((r * celula + linha_qr) * lado + c * celula) * 3
                        px[base:base + celula * 3] = b'\x00' * (celula * 3)
        pagina.insert_image(pymupdf.Rect(316, Y(238), 369.8, Y(291.8)),
                            stream=png_bytes(lado, bytes(px)))

    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    doc.save(SAIDA, garbage=4, deflate=True)
    doc.close()

    for arquivo in (simbolo, circulo, faixa):
        os.unlink(arquivo)
    os.rmdir(pasta_tmp)

    print('exemplo multi gerado: %s (%d bytes)' % (SAIDA, os.path.getsize(SAIDA)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
