# -*- coding: utf-8 -*-
"""Gera um PDF de exemplo de etiqueta de postagem SEM chave de DACE.

Existe para provar o comportamento de reserva: se a pessoa escolheu "duas
etiquetas" mas o PDF não tem chave de acesso da DACE, a etiqueta de
postagem CONTINUA com a chave dela — nada pode sumir do papel.

O arquivo nasce do gerador da folha com duas etiquetas: a diferença é
que a linha da chave de acesso (os 44 dígitos) não é impressa.

Dados fictícios: nenhuma informação real de cliente.

Uso:  python3 tools/gerar_exemplo_sem_dace.py
"""
from __future__ import annotations

import os
import re
import shutil
import sys
import tempfile

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(BASE, 'tools'))

import gerar_exemplo_multi_postagem as gerador  # noqa: E402

SAIDA = os.path.join(
    BASE, 'ATUALIZACAO_V10', 'criador_etiqueta_postagem', 'samples',
    'exemplo_sem_dace.pdf'
)


def main():
    """Reaproveita a folha dupla e tira a linha da chave.

    A folha dupla (que já está no repositório) é copiada para a área
    temporária — o arquivo do repositório NÃO é regravado, para não
    mudar uma amostra que os testes já usam.
    """
    origem = gerador.SAIDA
    if not os.path.exists(origem):
        gerador.main()
    if not os.path.exists(origem):
        raise SystemExit('O gerador da folha dupla não produziu o arquivo.')

    tmp = os.path.join(tempfile.gettempdir(), 'exemplo_multi_para_sem_dace.pdf')
    shutil.copyfile(origem, tmp)
    origem = tmp

    import pymupdf
    doc = pymupdf.open(origem)
    for pagina in doc:
        alvo = []
        for bloco in pagina.get_text('dict')['blocks']:
            for linha in bloco.get('lines', []):
                for parte in linha.get('spans', []):
                    if re.fullmatch(r'\s*\d{44}\s*', parte['text']):
                        # A chave some do TEXTO — é de lá que o motor lê.
                        alvo.append(pymupdf.Rect(parte['bbox']))
        for caixa in alvo:
            pagina.add_redact_annot(caixa, fill=(1, 1, 1))
        if pagina.annots():
            pagina.apply_redactions()
    doc.save(SAIDA, garbage=3, deflate=True)
    doc.close()

    print('gerado: %s (%d bytes)' % (SAIDA, os.path.getsize(SAIDA)))


if __name__ == '__main__':
    main()
