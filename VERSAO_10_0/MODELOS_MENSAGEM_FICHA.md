# Modelos de Mensagem — Ficha Técnica (para copiar e colar no WhatsApp)

Base: **Ficha nº 3407 — Maysa Alves (12/11/2026)**, preenchida com os dados reais
do arquivo anexado. Na função automática, todos os campos destacados abaixo saem
direto da ficha aberta (nº, cliente, itens, grade por cor, valores, prazo, vendedor).

Dados usados nos exemplos:

| Campo | Valor |
|---|---|
| Nº ficha | 3407 |
| Emissão | 12/11/2026 |
| Cliente | Maysa Alves |
| Vendedor | Guilherme |
| Produto | Camiseta Gola Polo Manga Curta — R$ 59,90 × 25 |
| Tecido / cores | Piquet — Preto (21 pçs) e Branco (4 pçs) |
| Detalhe | Bordado na frente |
| Grade | Preto: Masc PP 5 · P 11 · M 3 (=19) + Baby look P 2 → 21 · Branco: Masc PP 4 → 4 |
| Total / entrada / restante | R$ 1.497,50 / R$ 1.497,50 / R$ 0,00 (quitado) |
| Previsão | 30 dias |

---

## Modelo A — Completa com checklist de confirmação ✅ ESCOLHIDO (ajustado)

> **É o modelo implementado no app** (botão "Copiar mensagem"). Ajustes
> finais pedidos: sem saudação inicial, sem emojis e sem citar bordado/silk
> — isso é arte, a IA não identifica pela ficha.

```
Segue em anexo a *Ficha Técnica nº 3407* e um resumo rápido pra você conferir sem precisar abrir o arquivo:

*Camiseta Gola Polo Manga Curta*
Tecido: PIQUET
Cores: Preto e Branco
Grade: *25 peças*
 • Preto — 21 pçs (Masc: PP 5 · P 11 · M 3 | Baby look: P 2)
 • Branco — 4 pçs (Masc: PP 4)

*Valor total:* R$ 1.497,50
Entrada: R$ 1.497,50 — saldo R$ 0,00 (pedido quitado)

*Previsão de entrega:* 30 dias (emissão 12/11/2026)

Pra eu fechar a produção, me confirma:
1. Produtos, cores e quantidades
2. Valor e forma de pagamento
3. Prazo de entrega

Se estiver tudo certo, é só responder "APROVADO" que já inicio!
```

---

## Modelo B — Rápida e direta

> Mensagem curta, vai direto ao ponto. Boa pra dia a dia, quando o assunto
> já está quentinho na conversa.

```
Oi, Maysa! Resumo da ficha *nº 3407*:

• 25× Camiseta Gola Polo Manga Curta — piquet, bordado na frente
• Cores: preto e branco
• Total: *R$ 1.497,50* (entrada integral, sem saldo a pagar)
• Entrega: *30 dias*

Tudo certo? Me confirma que já paro na produção 🙌
```

---

## Modelo C — Formal / corporativa

> Tom de e-mail, ideal pra CNPJ, empresa e cliente mais formal.
> Sem emojis.

```
Prezada Maysa Alves,

Segue em anexo a Ficha Técnica de Produção nº 3407, emitida em 12/11/2026.

Resumo do pedido:
• Produto: Camiseta Gola Polo Manga Curta, com bordado na frente
• Tecido: Piquet — cores preto e branco
• Quantidade: 25 peças (detalhamento da grade no anexo)
• Valor total: R$ 1.497,50 — entrada de R$ 1.497,50, saldo restante de R$ 0,00
• Prazo de entrega: 30 dias

Para darmos início à produção, pedimos a confirmação de que os dados acima
estão corretos. Havendo qualquer divergência, favor comunicar antes do
início da produção.

Atenciosamente,
Guilherme — Vooalto Uniformes
```

---

## Modelo D — Bonitinha / festiva

> Estilo "post de rede social": setinha, emojis e chamada no final.
> Mais descontraída, boa pra cliente novo.

```
🎀 *FICHA TÉCNICA PRONTA* 🎀
*Nº 3407* — Maysa Alves

✨ *O pedido:*
Camiseta Gola Polo Manga Curta
Bordado na frente · Tecido Piquet

🌈 *Cores:* Preto + Branco

🧮 *Grade — 25 peças:*
Preto: 21 → Masc PP 5 · P 11 · M 3 | Baby P 2
Branco: 4 → Masc PP 4

💵 *Total:* R$ 1.497,50
💚 Pagamento já realizado por inteiro!

⏳ *Entrega em:* 30 dias

Confere aí e me responde *APROVADO* que eu já lanço em produção! 💨
```

---

## Como a função funciona (IMPLEMENTADO — V10.18)

- Botão **📋 Copiar mensagem** no pé da barra lateral do criador de ficha
  (logo abaixo de "Gerar recibo").
- Abre um modal com a **pré-visualização editável** e o botão
  **📋 Copiar mensagem** — copia o que está na caixa (dá pra ajustar antes),
  fecha e mostra "✔ Mensagem copiada"; Esc ou ✕ fecha sem copiar.
- Todos os campos saem **automáticos** da ficha aberta: nº, data, itens da
  produção, tecido e cores (paleta de cada página), grade detalhada por
  cor/página (folha 1 + páginas extras), total/entrada/restante e prazo.
- Lógica de pagamento automática: entrada igual ao total mostra "saldo
  R$ 0,00 (pedido quitado)"; com saldo, mostra "entrada + restante"; sem
  entrada registrada, avisa o restante a pagar. Total zerado não envia
  bloco de valores.
- Se `previsao` for tipo "30 dias", a mensagem acrescenta
  "(emissão dd/mm/aaaa)"; texto livre sai como está.
- Negrito em `*asteriscos*` — é o formato que o WhatsApp renderiza ao colar.
- Grade vazia e sem itens: a mensagem cai para "Quantidade: *N peças*"
  (a quantidade dos itens) em vez de mostrar grade que não existe.
- **Teste**: `tests/test_mensagem_cliente_v10.js` — monta a ficha da Maysa,
  duas páginas com cores/grade próprias, pagamento parcial, grade vazia,
  modal e cópia.
