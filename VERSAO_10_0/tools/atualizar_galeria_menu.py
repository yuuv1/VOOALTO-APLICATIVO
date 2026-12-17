#!/usr/bin/env python3
"""Sincroniza a cópia embutida de menu_layouts.js dentro da galeria menu_modelos.

A galeria é AUTOCONTIDA (funciona aberta como arquivo, sem servidor), então
leva o módulo de layouts por dentro. Este script atualiza essa cópia quando o
menu_layouts.js do app muda — o teste test_menu_modelos_v10.js confere se as
duas cópias estão iguais.
"""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent / 'ATUALIZACAO_V10'
MODULO = RAIZ / 'criador_ficha_tecnica' / 'menu_layouts.js'
GALERIA = RAIZ / 'menu_modelos' / 'index.html'
INI = '<!-- VOOALTO:menu_layouts:start'
FIM = '<!-- VOOALTO:menu_layouts:end -->'


def main() -> int:
    js = MODULO.read_text(encoding='utf-8')
    html = GALERIA.read_text(encoding='utf-8')
    ini = html.find(INI)
    fim = html.find(FIM)
    if ini < 0 or fim < 0 or fim <= ini:
        print('marcadores não encontrados na galeria', file=sys.stderr)
        return 1
    fim += len(FIM)
    novo = (INI + ' (gerado a partir de criador_ficha_tecnica/menu_layouts.js — '
            'python3 tools/atualizar_galeria_menu.py) -->\n<script>\n' + js + '\n</script>\n' + FIM)
    if html[ini:fim] == novo:
        print('galeria já está em sincronia com menu_layouts.js')
        return 0
    GALERIA.write_text(html[:ini] + novo + html[fim:], encoding='utf-8')
    print('galeria atualizada com o menu_layouts.js atual')
    return 0


if __name__ == '__main__':
    import sys
    raise SystemExit(main())
