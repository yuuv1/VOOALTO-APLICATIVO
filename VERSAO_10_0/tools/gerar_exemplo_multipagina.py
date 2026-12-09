# -*- coding: utf-8 -*-
"""Gera um PDF de exemplo com DUAS PÁGINAS, uma etiqueta por página.

É o outro caso do usuário: além de haver folha com várias etiquetas,
existe arquivo com uma etiqueta em CADA página. O sistema precisa ler
TODAS as páginas e gerar um PDF com uma página por etiqueta (100×150 mm
cada), na ordem em que aparecem.

Para isso o script reaproveita o gerador de duas etiquetas na mesma
folha (`gerar_exemplo_multi_postagem.py`): em vez de empilhar as duas
etiquetas na mesma página (dy = 792), cada uma ganha uma página própria.

Dados fictícios: nenhuma informação real de cliente.

Uso:  python3 tools/gerar_exemplo_multipagina.py
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(BASE, 'ATUALIZACAO_V10')
SAIDA = os.path.join(APP, 'criador_etiqueta_postagem', 'samples', 'exemplo_multipagina.pdf')
LOGO = os.path.join(APP, 'assets', 'logo_empresa.png')

sys.path.insert(0, os.path.join(BASE, 'tools'))
import gerar_exemplo_multi_postagem as multi  # noqa: E402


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

    pasta_tmp = os.path.join(BASE, 'tools', '.exemplo_multipagina_tmp')
    os.makedirs(pasta_tmp, exist_ok=True)
    simbolo = multi.png_simbolo_2d(os.path.join(pasta_tmp, 'simbolo.png'))
    circulo = multi.png_circulo(os.path.join(pasta_tmp, 'circulo.png'))
    faixa = multi.png_faixa(os.path.join(pasta_tmp, 'faixa.png'))

    doc = pymupdf.open()
    preto = (0, 0, 0)
    branco = (1, 1, 1)

    for indice, et in enumerate(multi.ETIQUETAS):
        # Uma PÁGINA por etiqueta — cada uma com o mesmo lay-out da folha
        # dos Correios (etiqueta à esquerda, DACE resumida à direita).
        pagina = doc.new_page(width=612, height=792)

        def Y(v):
            return v

        def desenhar_barras(pag, rect, barras, largura_real):
            escala = largura_real / max(b['x'] + b['w'] for b in barras)
            for b in barras:
                x0 = rect[0] + b['x'] * escala
                x1 = x0 + b['w'] * escala
                pag.draw_rect(pymupdf.Rect(x0, rect[1], x1, rect[3]),
                              color=None, fill=preto, width=0)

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
        for y, (linha, extra) in zip(multi.DACE_POSICOES, et['dace']):
            pagina.insert_text((330, Y(y)), linha, fontsize=8, color=preto)
        pagina.insert_text((416.7, Y(326.0)), 'Chave de Acesso DC-e', fontsize=9, color=preto)
        pagina.insert_text((360.6, Y(346.0)), et['chave'], fontsize=8, color=preto)

        # ── QR-CODE da DACE (o de cada etiqueta é o seu) ───────────────────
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
                            stream=multi.png_bytes(lado, bytes(px)))

    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    doc.save(SAIDA, garbage=4, deflate=True)
    doc.close()

    for arquivo in (simbolo, circulo, faixa):
        os.unlink(arquivo)
    os.rmdir(pasta_tmp)

    print('exemplo multipágina gerado: %s (%d bytes)' % (SAIDA, os.path.getsize(SAIDA)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
