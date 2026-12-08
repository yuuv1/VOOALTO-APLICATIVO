/**
 * Utilitários de texto compartilhados entre os leitores de Ficha Técnica.
 *
 * Saiu do `browserExtractor` para que o leitor de template (`fichaTemplate.ts`)
 * e o leitor genérico de OCR usem exatamente as MESMAS normalizações — cores,
 * tecidos e dinheiro divergiriam se cada um tivesse sua própria cópia.
 */

export function titleCasePt(s: string): string {
  const lowerWords = new Set(["de", "da", "do", "das", "dos", "e", "em", "no", "na", "ou", "por", "para"]);
  return s
    .trim()
    .split(/\s+/)
    .map((w, idx) => {
      const low = w.toLowerCase();
      if (idx > 0 && lowerWords.has(low)) return low;
      if (/^(mpto|cpf|cnpj|cep|to|go|df|sp|rj|mg|ba|mt|ms|pa|ma|pi|pr|sc|rs|pe|ce)$/i.test(w)) {
        return w.toUpperCase();
      }
      return low.charAt(0).toUpperCase() + low.slice(1);
    })
    .join(" ");
}

/**
 * Dinheiro em centavos, tolerante ao OCR da Ficha Técnica impressa:
 *   "R$ 5.540,10" | "57,90" | "— 4990" (virgula comida) | "000" (zero explícito) | "—" (sem valor)
 * `null` = não havia valor impresso; `0` = o documento diz explicitamente 0,00.
 */
export function parseMoneyToCents(raw: string | null | undefined): number | null {
  if (!raw) return null;
  // "1 3.324,20": o OCR separa o milhar em duas palavras.
  const cleaned = String(raw)
    .replace(/[R$\s]/gi, "")
    .replace(/^[-–—=_]+$/, "")
    .trim();
  if (!cleaned) return null;
  if (!/\d/.test(cleaned)) return null;
  if (cleaned.includes(",")) {
    const norm = cleaned.replace(/\./g, "").replace(",", ".");
    const val = Number(norm);
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 100) : null;
  }
  // OCR comeu a vírgula dos centavos: os dois últimos dígitos são os centavos.
  if (/^\d{3,9}$/.test(cleaned)) return Number(cleaned);
  const val = Number(cleaned);
  return Number.isFinite(val) && val >= 0 ? Math.round(val * 100) : null;
}

export function formatCentsAsInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function cleanColorPillText(raw: string): string {
  const upper = raw
    .toUpperCase()
    .replace(/[^A-ZÀ-Ÿ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!upper) return "";
  if (upper.includes("MARINHO")) return "Azul Marinho";
  if (upper.includes("ROYAL")) return "Azul Royal";
  if (upper.includes("CELESTE") || upper.includes("CLARO")) return "Azul Claro";
  if (upper.includes("PETROLEO") || upper.includes("PETRÓLEO")) return "Azul Petróleo";
  if (upper.includes("TURQUESA")) return "Azul Turquesa";
  if (upper.includes("OFF") && upper.includes("WHITE")) return "Off White";
  if (upper.includes("BRANC")) return "Branco";
  if (upper.includes("PRET")) return "Preto";
  if (upper.includes("GRAFITE") || upper.includes("CHUMBO")) return "Cinza Chumbo";
  if (upper.includes("MESCLA")) return "Cinza Mescla";
  if (upper.includes("CINZA")) return "Cinza";
  if (upper.includes("VINHO") || upper.includes("BORDO") || upper.includes("BORDÔ") || upper.includes("MARSALA")) return "Bordô";
  if (upper.includes("VERMELH")) return "Vermelho";
  if (upper.includes("BANDEIRA")) return "Verde Bandeira";
  if (upper.includes("MUSGO") || upper.includes("MILITAR") || upper.includes("OLIVA")) return "Verde Militar";
  if (upper.includes("VERDE")) return "Verde";
  if (upper.includes("AMAREL")) return "Amarelo";
  if (upper.includes("LARANJ")) return "Laranja";
  if (upper.includes("ROSA") || upper.includes("PINK")) return "Rosa";
  if (upper.includes("ROXO") || upper.includes("LILAS") || upper.includes("VIOLETA")) return "Roxo";
  if (upper.includes("CAQUI") || upper.includes("CÁQUI")) return "Cáqui";
  if (upper.includes("AREIA")) return "Areia";
  if (upper.includes("BEGE") || upper.includes("CREME")) return "Bege";
  if (upper.includes("MARROM") || upper.includes("TERRA")) return "Marrom";
  return titleCasePt(upper);
}

export function normalizeFabricName(raw: string): string {
  const u = (raw || "").toUpperCase();
  if (!u.trim()) return "";
  if (/PIQUET/.test(u)) return "Piquet PV antipilling";
  if (/100\s*%?\s*ALGOD/.test(u) && /PENTEAD/.test(u)) return "100% algodão penteado";
  if (/100\s*%?\s*ALGOD/.test(u)) return "100% algodão";
  if (/PENTEAD/.test(u)) return "100% algodão penteado";
  if (/MALHA\s*FRIA|\bPV\b/.test(u)) return "Malha fria PV antipilling";
  if (/DRY\s*FIT|DRYFIT|POLIAMIDA|UV/.test(u)) return "Dry Fit UV";
  if (/HELANCA/.test(u)) return "Helanca";
  if (/BRIM|SARJA/.test(u)) return "Brim profissional";
  if (/OXFORD/.test(u)) return "Oxford";
  if (/MICROFIBRA|TACTEL/.test(u)) return "Microfibra / Tactel";
  if (/MOLETOM/.test(u)) return "Moletom";
  return titleCasePt(raw.replace(/[^A-Za-zÀ-ÿ0-9%\s/]/g, " ").trim());
}

/** Palavras que identificam o tipo de peça. Servem para ligar página ↔ linha da tabela. */
const MODEL_KEYWORDS = [
  "gola polo",
  "polo",
  "gola redonda",
  "redonda",
  "gola v",
  "raglan",
  "regata",
  "manga longa",
  "manga curta",
  "camiseta",
  "camisa",
  "social",
  "calca",
  "calça",
  "bermuda",
  "short",
  "jaqueta",
  "moletom",
  "jaleco",
  "avental",
  "colete",
  "bone",
  "boné",
  "infantil",
  "bicolor",
  "baby look",
];

export function modelKeywordSet(text: string): Set<string> {
  const flat = ` ${(text || "").toLowerCase().replace(/\s+/g, " ")} `;
  const found = new Set<string>();
  for (const kw of MODEL_KEYWORDS) if (flat.includes(` ${kw}`) || flat.includes(kw)) found.add(kw);
  // "polo" e "gola polo" são a mesma família; "redonda" idem.
  if (found.has("gola polo")) found.delete("polo");
  if (found.has("gola redonda")) found.delete("redonda");
  return found;
}

/**
 * Compatibilidade entre a descrição da tabela e o "DETALHES DO MODELO" de uma página.
 * Positivo = mesma peça; negativo = peças diferentes; 0 = sem evidência.
 */
export function modelMatchScore(a: string, b: string): number {
  const ka = modelKeywordSet(a);
  const kb = modelKeywordSet(b);
  let score = 0;
  for (const kw of ka) if (kb.has(kw)) score += 3;
  const families = [
    ["polo", "redonda", "gola v", "raglan", "regata"],
    ["calça", "bermuda", "short"],
    ["moletom", "jaqueta", "jaleco", "colete"],
    ["camiseta", "camisa"],
  ];
  for (const fam of families) {
    const inA = fam.filter((f) => ka.has(f));
    const inB = fam.filter((f) => kb.has(f));
    if (inA.length && inB.length) score += inA.some((x) => inB.includes(x)) ? 8 : -8;
  }
  return score;
}

/** Nome comercial canônico do modelo, a partir da descrição impressa na tabela. */
export function canonicalModelName(desc: string): string {
  const clean = (desc || "").replace(/\s+/g, " ").trim();
  const head = clean.split(",")[0].trim();
  if (!head) return "";
  if (/GOLA\s*(?:O|REDONDA)\s+MANGA\s+CURTA/i.test(head)) return "Camiseta gola redonda manga curta";
  if (/GOLA\s+POLO\s+MANGA\s+CURTA/i.test(head)) return "Camiseta gola polo manga curta";
  if (/^CAMISETA\b/i.test(head)) return titleCasePt(head);
  return titleCasePt(head);
}

/** Personalização a partir de "DETALHES DO MODELO: <modelo>, <arte>". */
export function canonicalPersonalization(detalhes: string): string {
  const clean = (detalhes || "").replace(/\s+/g, " ").trim();
  const afterComma = clean.split(",").slice(1).join(", ").trim();
  const art = afterComma || clean;
  if (/SILK\s+FRENTE\s+E\s+COSTAS/i.test(art)) return "Silk digital frente (peito) e costas";
  if (/SILK\s+DIGITAL/i.test(art)) return "Silk digital (conforme croqui)";
  if (/BORDADO\s+SOMENTE\s+FRENTE/i.test(art)) return "Bordado somente frente (peito)";
  if (/BORDADO/i.test(art)) return titleCasePt(art.replace(/BORDADO/, "Bordado"));
  return afterComma ? titleCasePt(afterComma) : "";
}

/** Texto do detalhe do modelo (parte antes da vírgula), limpo. */
export function detalhesModelText(detalhes: string): string {
  const clean = (detalhes || "").replace(/\s+/g, " ").trim();
  const idx = clean.indexOf(":");
  const body = idx >= 0 ? clean.slice(idx + 1) : clean;
  return body.split(",")[0].trim();
}

/**
 * Conerta um código esmagado pelo OCR ("LO-O4", "LO-O04") na forma do documento
 * ("LO-04"): a letra O dentro de um código com hífen é sempre o dígito 0, e um
 * zero duplicado no começo do bloco numérico é eco do traço.
 */
export function fixOcrCodeToken(token: string): string {
  return token.replace(/^([A-Za-z]{1,3})[-–—]([0-9ODod]{2,6})([.,;]?)$/, (m, prefix: string, digits: string, tail: string) => {
    const numeric = digits.toUpperCase().replace(/O/g, "0").replace(/D/g, "0");
    const collapsed = numeric.replace(/^0{2,}/, "0");
    return `${prefix.toUpperCase()}-${collapsed}${tail}`;
  });
}
