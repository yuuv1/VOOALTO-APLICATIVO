# DACE → ZD220 (etiqueta 100×150 mm)

Sistema que transforma uma **DACE** (Declaração Auxiliar de Conteúdo
Eletrônica) em um PDF de **etiqueta 100 mm × 150 mm** para impressora
**Zebra ZD220** (203 dpi, térmica).

Joga o PDF da DACE, recebe a etiqueta pronta para imprimir/colar.

## Instalar

```bash
pip install -r requirements.txt
```

## Usar

```bash
python dace_to_zd220.py <pdf_da_dace.pdf> [pdf_saida.pdf]
# exemplo:
python dace_to_zd220.py samples/exemplo_dace.pdf saida.pdf
```

Se não passar o nome da saída, gera `DACE_ZD220_100x150.pdf`.

## Como funciona (e o cuidado para não perder dados)

1. **Lê** o PDF e extrai todo o texto.
2. **Decodifica** as imagens do PDF: o **código de barras 1D** (Code 128,
   que traz a chave `chDCe`) e o **QR-CODE** (URL oficial da DACE).
3. **Parse** dos campos: Nº, SÉRIE, chDCe, data, modalidade, protocolo,
   remetente, destinatário, transportadora, tabela de bens e valor total.
4. **Validação obrigatória** (o que impede o produto de voltar atrás):
   - todo campo crítico deve ter sido extraído;
   - o código de barras e o QR do **PDF de saída** são re-decodificados e
     devem bater com o original;
   - a chave `chDCe` do barras, do QR e do texto deve coincidir.
   - **Se qualquer ponto falha, o script aborta e não entrega arquivo** —
     nunca entrega uma etiqueta quebrada ou com dado perdido.
5. **Renderiza** a etiqueta em preto e branco (impressão térmica), com o
   código de barras e o QR **regenerados nítidos** (com *quiet zone*),
   garantindo escaneamento.

## Teste de regressão

```bash
python test_dace_zd220.py
```

Garante que, toda vez que o sistema roda no PDF de exemplo, a etiqueta tem
o tamanho certo, preserva todos os dados e os códigos escaneáveis — e que
um PDF sem dados críticos **aborta** (fail-safe).

## Estrutura

- `dace_to_zd220.py` — o conversor (o sistema).
- `requirements.txt` — dependências.
- `test_dace_zd220.py` — teste de regressão.
- `samples/exemplo_dace.pdf` — PDF de exemplo para testar.
- `exemplo_saida.pdf` — saída gerada pelo sistema no exemplo.
