/**
 * Leitor de template da FICHA TÉCNICA DE PRODUÇÃO VOOALTO impressa em PDF
 * ("Microsoft: Print to PDF"), que NÃO tem camada de texto: o conteúdo inteiro é
 * desenho vetorial ou tiras rasterizadas. Para esse PDF não serve ler o texto do
 * documento nem rodar OCR da página inteira e procurar padrões com expressão
 * regular — as colunas se misturam, rótulos somem (letra branca sobre faixa
 * verde/escura) e os números da grade viram "OOO0O00".
 *
 * O que este módulo faz, em ordem:
 *   1. reconhece o template pelos títulos de seção ("DADOS DO CLIENTE",
 *      "INFORMAÇÕES DA PRODUÇÃO", "GRADE DA PRODUÇÃO", "DETALHES DO MODELO");
 *   2. lê cada campo pela GEOMETRIA da seção: recorta a caixa exata e faz OCR
 *      daquela caixa (com inversão automática quando o fundo é escuro);
 *   3. lê a grade célula por célula — as pílulas são DETECTADAS por pixel, não
 *      supostas — e confere cada linha com o total impresso "= N" e com a caixa
 *      "Total de Peças";
 *   4. vota os campos que se repetem em todas as páginas (a ficha sincroniza
 *      cliente e resumo no cabeçalho de cada folha): a leitura majoritária vence;
 *   5. reconcilia dinheiro: Σ subtotal das linhas = TOTAL DA PRODUÇÃO e
 *      ENTRADA + RESTANTE = TOTAL. Percentual só é usado quando é exato;
 *      otherwise os valores impressos entram como valores fixos.
 *
 * Regra de ouro: número que não bate é AVISO para conferência humana, nunca
 * correção silenciosa. A única exceção é a célula de grade cujo valor fica
 * matematicamente determinado pelo total impresso da própria linha.
 */
import type { AnaliseResultado } from "./browserExtractor";
import type { ItemProducao, PaginaDocumento } from "../types";
import { uid } from "./calculations";
import {
  canonicalModelName,
  canonicalPersonalization,
  cleanColorPillText,
  detalhesModelText,
  fixOcrCodeToken,
  formatCentsAsInput,
  modelMatchScore,
  normalizeFabricName,
  parseMoneyToCents,
  titleCasePt,
} from "./fichaText";

export interface TemplateWord {
  t: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface TemplateLine {
  t: string;
  words: TemplateWord[];
  /** caixa da linha em fração da página (0..1) — usada para alinhar colunas/faixas */
  y0: number;
  y1: number;
}
export interface TemplatePage {
  /** render da página em alta resolução (o mesmo canvas 4.15x do extrator) */
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** OCR da página inteira, com bbox já convertido em fração (0..1) */
  lines: TemplateLine[];
  /** croqui nativo da página (XObject) ou o recorte da área de arte */
  mockup: string | null;
}
/**
 * OCR de um recorte já normalizado (traço preto sobre branco, seja qual for a
 * cor original). Devolve as palavras com caixa em FRAÇÃO DO RECORTE (0..1) — o
 * chamador converte para a página. O modo escolhe a segmentação do Tesseract:
 *   "text"   = linha/bloco de texto (campos do cliente, valores)
 *   "digits" = só 0-9, uma linha (célula da grade, total da linha)
 *   "digit"  = só 0-9, uma palavra curta (segunda leitura, quando a soma da
 *              linha não fecha com o total impresso)
 */
export type OcrMode = "text" | "digits" | "digit" | "raw";
export type OcrRegionFn = (crop: HTMLCanvasElement, mode: OcrMode) => Promise<TemplateWord[]>;

export interface FichaTemplateInput {
  filename: string;
  pages: TemplatePage[];
  preview: PaginaDocumento[];
  ocr: OcrRegionFn;
  /**
   * Diagnóstico de leitura: chamado com [rótulo da região, texto cru do OCR].
   * Fica vazio no app; os scripts de teste (scripts/probe_*.ts) usam para bater
   * a geometria com a ficha impressa sem ter que adivinhar o que o OCR viu.
   */
  trace?: (label: string, detail: string) => void;
}

const VOOALTO_CNPJ_DIGITS = "51919138000120";

/* ------------------------------------------------------------------ geometria textual */

const lineText = (l: TemplateLine) => l.t || l.words.map((w) => w.t).join(" ");
const findLine = (page: TemplatePage, re: RegExp): TemplateLine | null =>
  page.lines.find((l) => re.test(lineText(l))) || null;
const center = (w: { x0: number; x1: number; y0: number; y1: number }) => ({
  x: (w.x0 + w.x1) / 2,
  y: (w.y0 + w.y1) / 2,
});

function wordsIn(page: TemplatePage, x0: number, x1: number, y0: number, y1: number): TemplateWord[] {
  const out: TemplateWord[] = [];
  for (const l of page.lines)
    for (const w of l.words) {
      const c = center(w);
      if (c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1) out.push(w);
    }
  return out.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

function joinWords(words: TemplateWord[]): string {
  return words.map((w) => w.t.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Linha de "cabeçalho de colunas": exatamente `count` palavras dentro da faixa x
 * e aproximadamente equidistantes. É assim que se localize os tamanhos da grade
 * sem supor posição fixa — se a medida falhar, cai na fração do template.
 */
function headingColumns(page: TemplatePage, yTop: number, yBottom: number, xMin: number, xMax: number, count: number) {
  for (const l of page.lines) {
    const cy = (l.y0 + l.y1) / 2;
    if (cy < yTop || cy > yBottom) continue;
    const ws = l.words
      .filter((w) => center(w).x >= xMin && center(w).x <= xMax)
      .sort((a, b) => a.x0 - b.x0);
    if (ws.length !== count) continue;
    const centers = ws.map((w) => center(w).x);
    const gaps = centers.slice(1).map((c, i) => c - centers[i]);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    if (!mean || mean < 0.02) continue;
    if (gaps.some((g) => Math.abs(g - mean) > mean * 0.35)) continue;
    return { centers, step: mean, line: l };
  }
  return null;
}

/* ------------------------------------------------------------------------- pixéis */

interface Band {
  y0: number;
  y1: number;
}

/** Faixas horizontais com tinta escura dentro da caixa indicada (frações da página). */
function darkBands(
  page: TemplatePage,
  x0f: number,
  x1f: number,
  y0f: number,
  y1f: number,
  minInk: number,
  darkBelow = 110,
  mergeGap = 0.0025
): Band[] {
  const ctx = page.canvas.getContext("2d");
  if (!ctx) return [];
  const W = page.width;
  const H = page.height;
  const x0 = Math.max(0, Math.floor(x0f * W));
  const x1 = Math.min(W, Math.ceil(x1f * W));
  const y0 = Math.max(0, Math.floor(y0f * H));
  const y1 = Math.min(H, Math.ceil(y1f * H));
  if (x1 - x0 < 4 || y1 - y0 < 4) return [];
  const rowW = x1 - x0;
  const data = ctx.getImageData(x0, y0, rowW, y1 - y0).data;
  const ink: number[] = new Array(y1 - y0).fill(0);
  for (let y = 0; y < y1 - y0; y++) {
    let n = 0;
    for (let x = 0; x < rowW; x++) {
      const o = (y * rowW + x) * 4;
      if (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2] < darkBelow) n++;
    }
    ink[y] = n;
  }
  const bands: Band[] = [];
  let start = -1;
  for (let y = 0; y < ink.length; y++) {
    if (ink[y] >= minInk) {
      if (start < 0) start = y;
    } else if (start >= 0) {
      bands.push({ y0: (y0 + start) / H, y1: (y0 + y) / H });
      start = -1;
    }
  }
  if (start >= 0) bands.push({ y0: (y0 + start) / H, y1: (y0 + ink.length) / H });
  const merged: Band[] = [];
  for (const b of bands) {
    const last = merged[merged.length - 1];
    if (last && b.y0 - last.y1 < mergeGap) last.y1 = b.y1;
    else merged.push({ ...b });
  }
  return merged;
}

/**
 * Barras de rótulo do painel de detalhes: faixas em que quase TODA coluna tem
 * tinta (fundo navy com título branco). Diferencia barra de texto normal, que
 * tem vãos entre letras.
 */
function solidBars(page: TemplatePage, x0f: number, x1f: number, y0f: number, y1f: number, fillRatio = 0.55): Band[] {
  const ctx = page.canvas.getContext("2d");
  if (!ctx) return [];
  const W = page.width;
  const H = page.height;
  const x0 = Math.max(0, Math.floor(x0f * W));
  const x1 = Math.min(W, Math.ceil(x1f * W));
  const y0 = Math.max(0, Math.floor(y0f * H));
  const y1 = Math.min(H, Math.ceil(y1f * H));
  const rowW = x1 - x0;
  if (rowW < 10 || y1 - y0 < 6) return [];
  const data = ctx.getImageData(x0, y0, rowW, y1 - y0).data;
  const out: Band[] = [];
  let start = -1;
  for (let y = 0; y < y1 - y0; y++) {
    let n = 0;
    for (let x = 0; x < rowW; x++) {
      const o = (y * rowW + x) * 4;
      if (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2] < 150) n++;
    }
    const solid = n / rowW >= fillRatio;
    if (solid) {
      if (start < 0) start = y;
    } else if (start >= 0 && y - start >= 6) {
      out.push({ y0: (y0 + start) / H, y1: (y0 + y) / H });
      start = -1;
    } else if (start >= 0) {
      start = -1;
    }
  }
  if (start >= 0 && y1 - y0 - start >= 6) out.push({ y0: (y0 + start) / H, y1: y1 / H });
  // a letra BRANCA do título rasga a barra em pedaços: junta faixas separadas por
  // pouco mais de 10 pixels e mantém só as barras de RÓTULO (altas o bastante
  // para não serem regra de tabela, baixas o bastante para não serem a caixa do
  // valor — a caixa preta "PRETO" é 3x mais alta que a barra navy "CORES DO
  // TECIDO", e é ela que fica entre a barra e a próxima barra).
  const merged: Band[] = [];
  for (const b of out) {
    const last = merged[merged.length - 1];
    if (last && b.y0 - last.y1 < 0.004) last.y1 = b.y1;
    else merged.push({ ...b });
  }
  return merged.filter((b) => b.y1 - b.y0 >= 0.006 && b.y1 - b.y0 <= 0.016);
}

/**
 * Campos do painel "DETALHES DO MODELO". Cada campo é uma barra de RÓTULO azul
 *-marinho (RGB ≈ 39,54,73, título branco) seguida da CAIXA DE VALORE que vem
 * logo abaixo — e o valor pode ser preto ("PRETO"), azul ou amarelo ("PIQUET
 * PV"), então não dá para reconhecer barra de valor por escuridão: reconhecemos
 * o RÓTULO pela cor exata e o VALOR por ser o primeiro bloco não-branco debaixo
 * dele. Assim o texto do croqui (a tabela "Feminino (baby look)", o desenho da
 * camiseta) nunca é confundido com o valor do campo.
 */
interface PanelField {
  label: Band;
  value: Band | null;
}

function panelFields(page: TemplatePage, x0f: number, x1f: number, y0f: number, y1f: number): PanelField[] {
  const ctx = page.canvas.getContext("2d");
  if (!ctx) return [];
  const W = page.width;
  const H = page.height;
  const x0 = Math.max(0, Math.floor(x0f * W));
  const x1 = Math.min(W, Math.ceil(x1f * W));
  const y0 = Math.max(0, Math.floor(y0f * H));
  const y1 = Math.min(H, Math.ceil(y1f * H));
  const rowW = x1 - x0;
  if (rowW < 20 || y1 - y0 < 10) return [];
  const data = ctx.getImageData(x0, y0, rowW, y1 - y0).data;
  const isNavy: boolean[] = [];
  const isBlock: boolean[] = [];
  for (let y = 0; y < y1 - y0; y++) {
    let navy = 0;
    let nonWhite = 0;
    for (let x = 0; x < rowW; x++) {
      const o = (y * rowW + x) * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      if (Math.abs(r - 39) < 45 && Math.abs(g - 54) < 45 && Math.abs(b - 73) < 45) navy++;
      if (Math.abs(0.299 * r + 0.587 * g + 0.114 * b - 255) > 20) nonWhite++;
    }
    isNavy[y] = navy / rowW >= 0.5;
    isBlock[y] = nonWhite / rowW >= 0.25;
  }
  const run = (pred: boolean[], gap: number) => {
    const out: Band[] = [];
    let start = -1;
    let miss = 0;
    for (let y = 0; y < pred.length; y++) {
      if (pred[y]) {
        if (start < 0) start = y;
        miss = 0;
      } else if (start >= 0 && ++miss > gap) {
        out.push({ y0: (y0 + start) / H, y1: (y0 + y - miss + 1) / H });
        start = -1;
        miss = 0;
      }
    }
    if (start >= 0) out.push({ y0: (y0 + start) / H, y1: (y0 + pred.length) / H });
    return out.filter((b) => b.y1 - b.y0 >= 0.006);
  };
  const LABEL_H = 0.0145;
  const labels = run(isNavy, 2);
  // bloco de VALOR = mancha que NÃO é a cor do rótulo (caixa preta "PRETO",
  // caixa amarela "PIQUET PV"). Caixa azul-marinho gruda no rótulo e é tratada
  // pelo corte de altura logo abaixo.
  const blocks = run(isBlock.map((v, i) => v && !isNavy[i]), 2);
  const fields: PanelField[] = [];
  for (const lb of labels) {
    const h = lb.y1 - lb.y0;
    const label: Band = { y0: lb.y0, y1: Math.min(lb.y1, lb.y0 + LABEL_H) };
    if (h > LABEL_H + 0.006) {
      // caixa de valor NA COR do rótulo (azul): o bloco é um só — cortamos a
      // faixa do título e o resto é o valor.
      fields.push({ label, value: { y0: label.y1 + 0.0015, y1: lb.y1 } });
      continue;
    }
    const value = blocks.find((b) => b.y0 >= lb.y1 - 0.003 && b.y0 - lb.y1 <= 0.014 && b.y1 - b.y0 >= 0.008) || null;
    fields.push({ label, value });
  }
  return fields;
}

/** Base da caixa de conteúdo: primeira linha em branco depois de achar tinta. */
function contentBottom(page: TemplatePage, x0f: number, x1f: number, y0f: number, y1f: number, whiteRun = 7): number {
  const ctx = page.canvas.getContext("2d");
  if (!ctx) return y1f;
  const W = page.width;
  const H = page.height;
  const x0 = Math.floor(x0f * W);
  const x1 = Math.min(W, Math.ceil(x1f * W));
  const yStart = Math.floor(y0f * H);
  const yEnd = Math.min(H, Math.ceil(y1f * H));
  let run = 0;
  let seenInk = false;
  for (let y = yStart; y < yEnd; y++) {
    const row = ctx.getImageData(x0, y, Math.max(1, x1 - x0), 1).data;
    let ink = 0;
    for (let x = 0; x < row.length; x += 4) {
      const lum = 0.299 * row[x] + 0.587 * row[x + 1] + 0.114 * row[x + 2];
      if (Math.abs(lum - 255) > 28) ink++;
    }
    if (ink >= 3) {
      seenInk = true;
      run = 0;
    } else if (seenInk && ++run >= whiteRun) return y / H;
  }
  return yEnd / H;
}

/**
 * Recorta uma região e a devolve pronta para OCR, aparando na mancha de tinta e
 * escolhendo a polaridade SOZINHA: a ficha imprime o mesmo dado de três jeitos —
 * tinta preta no papel (campos do cliente, "= 36"), letra BRANCA dentro de pílula
 * navy (números da grade, "PRETO") e letra branca na caixa verde do "Entrada".
 *
 * Para CAIXA ESCURA de dígito (`digits`), além de inverter é preciso recortar o
 * miolo: a borda arredondada e a sombra clara da pílula, ao inverter, viram
 * pixels escuros que o OCR lê como algarismos ("11" sai "711", "14" sai "1",
 * "36" sai "1"). Dentro de 12%/18% sobra só o traço do número.
 *
 * Para texto normal NÃO se deve esticar o contraste: o "stretch" come as bordas
 * anti-aliadas e sobra o miolo de cada glifo — o OCR então devolve metade do
 * valor (foi assim que um "R$ 13.324,20" virou "1.479,90" uma vez).
 *
 * `null` = região sem tinta. A caixa devolvida é o bbox já recortado, em fração
 * da página — serve para mapear palavras do OCR de volta para células da grade.
 */
interface RegionBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
interface NormalizedRegion {
  canvas: HTMLCanvasElement;
  box: RegionBox;
}

export function normalizeRegion(
  page: TemplatePage,
  x0f: number,
  x1f: number,
  y0f: number,
  y1f: number,
  digits = false,
  dropIslands = true
): NormalizedRegion | null {
  const ctx = page.canvas.getContext("2d");
  if (!ctx) return null;
  const W = page.width;
  const H = page.height;
  const rx0 = Math.max(0, Math.floor(x0f * W));
  const rx1 = Math.min(W, Math.ceil(x1f * W));
  const ry0 = Math.max(0, Math.floor(y0f * H));
  const ry1 = Math.min(H, Math.ceil(y1f * H));
  const cw = rx1 - rx0;
  const ch = ry1 - ry0;
  if (cw < 8 || ch < 8) return null;
  const data = ctx.getImageData(rx0, ry0, cw, ch).data;
  const lum = (i: number) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];

  let minX = cw, maxX = -1, minY = ch, maxY = -1, dark = 0;
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      if (lum((y * cw + x) * 4) < 150) {
        dark++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  if (dark < 12 || maxX < minX || maxY < minY) return null;

  // o recorte ANTI-ALIADO do PDF.js é mais suave que o limiar de tinta: se a
  // imagem for aparada justo na mancha, as bordas dos algarismos somem ("36"
  // vira "1"). Alargamos a caixa 3 px para cada lado antes de processar.
  const grow = 3;
  minX = Math.max(0, minX - grow);
  minY = Math.max(0, minY - grow);
  maxX = Math.min(cw - 1, maxX + grow);
  maxY = Math.min(ch - 1, maxY + grow);

  // Moldura oca: a caixa "Total de Peças" é um anel escuro com o número dentro.
  // Aparar pelo bbox da tinta jogaria o anel inteiro no OCR (e "53" saiu "6"),
  // então: se as QUATRO bordas da mancha estão cobertas de tinta e o miolo é
  // majoritariamente CLARO, é moldura — recomeçamos a procura de tinta por
  // dentro dela. Caixa CHEIA (pílula preta "PRETO") tem miolo escuro e não
  // entra neste caso.
  {
    const isDark = (x: number, y: number) => x >= 0 && y >= 0 && x < cw && y < ch && lum((y * cw + x) * 4) < 150;
    const wBox = maxX - minX + 1;
    const hBox = maxY - minY + 1;
    // BANDA, não a linha extrema: num retângulo arredondado a PRIMEIRA linha
    // tinta existe só no meio (os cantos são curvos), e o teste linha-a-linha
    // nunca reconhecia a moldura da caixa "Total de Peças".
    const sideFull = (from: number, to: number, kind: "top" | "bottom" | "left" | "right", depth: number) => {
      let hit = 0;
      const len = to - from + 1;
      if (len <= 0) return false;
      for (let i = 0; i < len; i++) {
        for (let d = 0; d <= depth; d++) {
          const x = kind === "left" ? minX + d : kind === "right" ? maxX - d : from + i;
          const y = kind === "top" ? minY + d : kind === "bottom" ? maxY - d : from + i;
          if (isDark(x, y)) {
            hit++;
            break;
          }
        }
      }
      return hit / len >= 0.9;
    };
    for (let t = 2; t <= Math.min(16, Math.floor(Math.min(wBox, hBox) / 5)); t++) {
      if (!sideFull(minX, maxX, "top", t)) continue;
      if (!sideFull(minX, maxX, "bottom", t)) continue;
      if (!sideFull(minY, maxY, "left", t)) continue;
      if (!sideFull(minY, maxY, "right", t)) continue;
      // miolo: tinta esparsa = oca; tinta contínua = caixa cheia (pílula)
      const ix0 = minX + t + 2, ix1 = maxX - t - 2, iy0 = minY + t + 2, iy1 = maxY - t - 2;
      if (ix1 - ix0 < 8 || iy1 - iy0 < 8) continue;
      let innerDark = 0;
      const innerArea = (ix1 - ix0 + 1) * (iy1 - iy0 + 1);
      for (let y = iy0; y <= iy1; y++) for (let x = ix0; x <= ix1; x++) if (isDark(x, y)) innerDark++;
      if (innerDark / innerArea > 0.35) continue;
      let nMinX = ix1, nMaxX = -1, nMinY = iy1, nMaxY = -1, n = 0;
      for (let y = iy0; y <= iy1; y++)
        for (let x = ix0; x <= ix1; x++)
          if (isDark(x, y)) {
            n++;
            if (x < nMinX) nMinX = x;
            if (x > nMaxX) nMaxX = x;
            if (y < nMinY) nMinY = y;
            if (y > nMaxY) nMaxY = y;
          }
      if (n >= 12 && nMaxX > nMinX && nMaxY > nMinY) {
        minX = nMinX;
        maxX = nMaxX;
        minY = nMinY;
        maxY = nMaxY;
      }
      break;
    }
  }

  const bw0 = minX, bh0 = minY, bw0b = maxX - minX + 1, bh0b = maxY - minY + 1;
  let light = 0, insideDark = 0;
  for (let y = 0; y < bh0b; y++)
    for (let x = 0; x < bw0b; x++) {
      const g = lum(((bh0 + y) * cw + (bw0 + x)) * 4);
      if (g < 150) insideDark++;
      else if (g > 200) light++;
    }
  const invert = insideDark > light;

  let ox = bw0, oy = bh0, bw = bw0b, bh = bh0b;
  if (invert && digits) {
    const insetX = Math.round(bw * 0.12);
    const insetY = Math.round(bh * 0.18);
    if (bw - insetX * 2 > 14 && bh - insetY * 2 > 14) {
      ox += insetX;
      oy += insetY;
      bw -= insetX * 2;
      bh -= insetY * 2;
    }
  }

  const shrink = invert && digits; // pílula: binarização dura + aparo ao glifo
  const gray = new Uint8Array(bw * bh);
  let gMinX = 0, gMaxX = bw - 1, gMinY = 0, gMaxY = bh - 1;
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < bw; x++) {
      const g = lum(((oy + y) * cw + (ox + x)) * 4);
      const inv = invert ? 255 - g : g;
      let v: number;
      if (shrink) v = inv < 170 ? 0 : 255;
      else if (invert) v = Math.max(0, Math.min(255, Math.round((inv - 25) * 1.5)));
      else v = Math.min(255, inv + 12);
      gray[y * bw + x] = v;
      if (shrink && v < 170) {
        if (x < gMinX) gMinX = x;
        if (x > gMaxX) gMaxX = x;
        if (y < gMinY) gMinY = y;
        if (y > gMaxY) gMaxY = y;
      }
    }
  if (gMaxX < gMinX || gMaxY < gMinY || gMaxX - gMinX < 2 || gMaxY - gMinY < 3) return null;

  // Sobras de cantoneado: mesmo depois de aparar a moldura, os QUATRO cantos do
  // retângulo arredondado ficam nas pontas do recorte. Para texto isso é lixo
  // inofensivo; para número é fatal — com os cantos, o Tesseract devolvia "" ou
  // "7 4" em vez de "53". Em modo dígito descartamos ilhas de tinta pequenas e
  // separadas (cada algarismo de um número é uma ilha grande).
  if (digits && dropIslands) {
    const mass = new Int32Array(bw);
    for (let x = 0; x < bw; x++) {
      let m = 0;
      for (let y = 0; y < bh; y++) if (gray[y * bw + x] < 170) m++;
      mass[x] = m;
    }
    const runs: Array<[number, number, number]> = [];
    let x = gMinX;
    while (x <= gMaxX) {
      if (mass[x] === 0) {
        x++;
        continue;
      }
      let end = x;
      let m = 0;
      let blanks = 0;
      while (end <= gMaxX && blanks < 5) {
        if (mass[end] === 0) blanks++;
        else {
          blanks = 0;
          m += mass[end];
        }
        end++;
      }
      runs.push([x, end - Math.max(1, blanks), m]);
      x = end;
    }
    if (runs.length >= 2) {
      const biggest = Math.max(...runs.map((r) => r[2]));
      const keep = runs.filter((r) => r[2] >= biggest * 0.3);
      if (keep.length >= 1 && keep.length < runs.length) {
        gMinX = Math.min(...keep.map((r) => r[0]));
        gMaxX = Math.max(...keep.map((r) => r[1]));
        let minY2 = bh,
          maxY2 = -1;
        for (let y = 0; y < bh; y++)
          for (let xx = gMinX; xx <= gMaxX; xx++)
            if (gray[y * bw + xx] < 170) {
              if (y < minY2) minY2 = y;
              if (y > maxY2) maxY2 = y;
              break;
            }
        if (maxY2 > minY2) {
          gMinY = minY2;
          gMaxY = maxY2;
        }
      }
    }
  }
  const ow = gMaxX - gMinX + 1;
  const oh = gMaxY - gMinY + 1;

  const pad = 14;
  const scale = 3;
  const out = document.createElement("canvas");
  out.width = (ow + pad * 2) * scale;
  out.height = (oh + pad * 2) * scale;
  const octx = out.getContext("2d")!;
  octx.fillStyle = "#FFFFFF";
  octx.fillRect(0, 0, out.width, out.height);
  const sub = octx.createImageData(ow, oh);
  for (let y = 0; y < oh; y++)
    for (let x = 0; x < ow; x++) {
      const v = gray[(gMinY + y) * bw + (gMinX + x)];
      const o = (y * ow + x) * 4;
      sub.data[o] = v;
      sub.data[o + 1] = v;
      sub.data[o + 2] = v;
      sub.data[o + 3] = 255;
    }
  const base = document.createElement("canvas");
  base.width = ow;
  base.height = oh;
  base.getContext("2d")!.putImageData(sub, 0, 0);
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(base, 0, 0, ow, oh, pad * scale, pad * scale, ow * scale, oh * scale);
  return {
    canvas: out,
    box: {
      x0: (rx0 + ox + gMinX) / W,
      y0: (ry0 + oy + gMinY) / H,
      x1: (rx0 + ox + gMaxX + 1) / W,
      y1: (ry0 + oy + gMaxY + 1) / H,
    },
  };
}

/** Canal de diagnóstico (scripts/probe_*.ts). No app fica null. */
let tracer: ((label: string, detail: string) => void) | null = null;

/** Ativa o despejo de tudo que o leitor de template recorta e lê (debug offline). */
export function setTemplateTrace(fn: ((label: string, detail: string) => void) | null) {
  tracer = fn;
}

function note(label: string, detail: string) {
  tracer?.(label, detail.replace(/\s+/g, " ").trim());
}

/** Despejo das imagens recortadas (debug offline): o script decide onde salvar. */
let dumpFn: ((name: string, dataUrl: string) => void) | null = null;
let dumpSeq = 0;
export function setTemplateDump(fn: ((name: string, dataUrl: string) => void) | null) {
  dumpFn = fn;
  dumpSeq = 0;
}

export interface RegionRead {
  text: string;
  /** palavras já convertidas para FRAÇÃO DA PÁGINA */
  words: TemplateWord[];
  /** false = a região não tem uma mancha se quer (célula vazia, não ilegível) */
  ink: boolean;
}

/**
 * OCR de uma região. As palavras vêm com caixa em fração da PÁGINA (a caixa do
 * recorte é devolvida por `normalizeRegion`), então o chamador consegue dizer
 * "este 14 está na coluna M da linha Masculino" sem depender de ordem de leitura.
 */
async function ocrRegion(
  page: TemplatePage,
  ocr: OcrRegionFn,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  opts: { mode?: OcrMode; label?: string } = {}
): Promise<RegionRead> {
  const mode = opts.mode || "text";
  const label = opts.label || "";
  const norm = normalizeRegion(page, x0, x1, y0, y1, mode !== "text");
  if (!norm) {
    if (label) note(label, "«região sem tinta»");
    return { text: "", words: [], ink: false };
  }
  if (label && dumpFn) {
    dumpFn(`${String(++dumpSeq).padStart(3, "0")}_${label.replace(/[^A-Za-z0-9]+/g, "_")}`, norm.canvas.toDataURL("image/png"));
  }
  const words0 = await ocr(norm.canvas, mode);
  const bx = norm.box;
  const words: TemplateWord[] = words0.map((w) => ({
    t: w.t,
    x0: bx.x0 + w.x0 * (bx.x1 - bx.x0),
    y0: bx.y0 + w.y0 * (bx.y1 - bx.y0),
    x1: bx.x0 + w.x1 * (bx.x1 - bx.x0),
    y1: bx.y0 + w.y1 * (bx.y1 - bx.y0),
  }));
  const text = words.map((w) => w.t).join(" ").replace(/\s+/g, " ").trim();
  if (label) note(label, text || "«vazio»");
  return { text, words, ink: true };
}

/**
 * DUAS variações de pré-processamento da mesma faixa de números. Sobra de
 * cantoneado e traço fino disputam o recorte: sem filtrar as ilhas de tinta o
 * "7" de "76" é descartado como lixo; filtrando, a sobra dos cantos some e
 * "53" aparece. Devolvemos as leituras válidas e quem chama decide com um
 * critério objetivo (a soma das linhas da própria folha) — nunca "o número que
 * parece bater".
 */
async function ocrRegionVariants(
  page: TemplatePage,
  ocr: OcrRegionFn,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  label: string
): Promise<string[]> {
  const texts: string[] = [];
  for (const dropIslands of [false, true]) {
    const norm = normalizeRegion(page, x0, x1, y0, y1, true, dropIslands);
    if (!norm) {
      note(`${label} (sem recorte${dropIslands ? ", ilhas filtradas" : ""})`, "«região sem tinta»");
      continue;
    }
    if (dumpFn)
      dumpFn(`${String(++dumpSeq).padStart(3, "0")}_${label.replace(/[^A-Za-z0-9]+/g, "_")}_${dropIslands ? "ilhas" : "cru"}`, norm.canvas.toDataURL("image/png"));
    if (dumpFn) dumpFn(`${String(++dumpSeq).padStart(3, "0")}_${label.replace(/[^A-Za-z0-9]+/g, "_")}_${dropIslands ? "ilhas" : "cru"}`, norm.canvas.toDataURL("image/png"));
    const out = await ocr(norm.canvas, "digits");
    const t = digitsOnly((out || []).map((w) => w.t).join(""));
    note(`${label} [${dropIslands ? "ilhas" : "cru"}]`, t || "«vazio»");
    if (t && !texts.includes(t)) texts.push(t);
  }
  note(`${label} (variantes)`, texts.length ? texts.join(" | ") : "«vazio»");
  return texts;
}

async function ocrText(page: TemplatePage, ocr: OcrRegionFn, x0: number, x1: number, y0: number, y1: number, opts: { mode?: OcrMode; label?: string } = {}): Promise<string> {
  return (await ocrRegion(page, ocr, x0, x1, y0, y1, opts)).text;
}


/* ------------------------------------------------------------------------- dinheiro */

const digitsOnly = (s: string) => (s.match(/\d/g) || []).join("");

/** Reconstrói o valor monetário a partir das palavras OCR de uma coluna. */
export function moneyFromWords(words: TemplateWord[]): number | null {
  const numeric = words.filter((w) => /\d/.test(w.t));
  if (!numeric.length) return null;
  const text = numeric.map((w) => w.t.replace(/[R$]|\s/g, "")).join("");
  return parseMoneyToCents(text);
}

function intFromWords(words: TemplateWord[]): number | null {
  const cands = words.filter((w) => /^\d{1,4}[.,]?$/.test(w.t.trim()));
  if (!cands.length) return null;
  return Number(digitsOnly(cands[cands.length - 1].t));
}

/** Leitura majoritária de um campo repetido em todas as páginas. */
function vote<T>(values: T[], key: (v: T) => string): T | null {
  const alive = values.filter((v) => v !== null && v !== undefined);
  if (!alive.length) return null;
  const buckets = new Map<string, T[]>();
  for (const v of alive) {
    const k = key(v);
    if (!k) continue;
    const list = buckets.get(k);
    if (list) list.push(v);
    else buckets.set(k, [v]);
  }
  let best: T[] | null = null;
  for (const list of buckets.values()) if (!best || list.length > best.length) best = list;
  return best && best.length ? best[0] : null;
}

/* ------------------------------------------------------------------ linhas da tabela */

interface SummaryRow {
  numero: number;
  desc: string;
  unitCents: number | null;
  qty: number | null;
  subCents: number | null;
}

interface Columns {
  descX0: number;
  unitX0: number;
  unitX1: number;
  qtyX1: number;
  rightX0: number;
}

/** Colunas da tabela medidas no próprio cabeçalho impresso; frações do template se falhar. */
function summaryColumns(header: TemplateLine | null): Columns {
  const cols: Columns = { descX0: 0.065, unitX0: 0.505, unitX1: 0.607, qtyX1: 0.66, rightX0: 0.802 };
  if (!header) return cols;
  const ws = header.words;
  const valor = ws.find((w) => /VALOR/i.test(w.t));
  const times = ws.find((w) => /^[x×]$/i.test(w.t.trim()) && center(w).x > 0.4);
  const qtd = ws.find((w) => /QTD|QTO|0TD/i.test(w.t));
  const totals = ws.filter((w) => /TOTAL/i.test(w.t));
  if (valor) cols.unitX0 = valor.x0 - 0.008;
  if (times) cols.unitX1 = times.x1 + 0.008;
  if (qtd) cols.qtyX1 = qtd.x1 + 0.022;
  if (totals.length >= 2) cols.rightX0 = totals[totals.length - 2].x0 - 0.012;
  return cols;
}

function readSummaryRows(page: TemplatePage, cols: Columns, yTop: number, yBottom: number): SummaryRow[] {
  const band = wordsIn(page, 0, cols.rightX0, yTop, yBottom);
  const marks = band
    .filter((w) => /^\d{1,2}[).,]?$/.test(w.t.trim()) && center(w).x < 0.062 && w.x0 > 0.03)
    .sort((a, b) => a.y0 - b.y0);
  const rows: SummaryRow[] = [];
  for (const m of marks) {
    const cy = center(m).y;
    const slice = (x0: number, x1: number) =>
      band.filter((w) => {
        const c = center(w);
        return c.x >= x0 && c.x < x1 && Math.abs(c.y - cy) < 0.008;
      });
    const desc = joinWords(slice(cols.descX0, cols.unitX0).sort((a, b) => a.x0 - b.x0));
    if (!desc || /^descri[çc][ãa]o\s+do\s+produto$/i.test(desc)) continue;
    rows.push({
      numero: Number(digitsOnly(m.t)),
      desc,
      unitCents: moneyFromWords(slice(cols.unitX0, cols.unitX1)),
      qty: intFromWords(slice(cols.unitX1, cols.qtyX1)),
      subCents: moneyFromWords(slice(cols.qtyX1, cols.rightX0)),
    });
  }
  return rows;
}

/** Junta a mesma linha lida em várias páginas; empate = leitura aritmeticamente coerente. */
function mergeSummaryRows(perPage: SummaryRow[][]): SummaryRow[] {
  const maxRows = perPage.reduce((m, rows) => Math.max(m, rows.length), 0);
  const out: SummaryRow[] = [];
  const consistent = (r: SummaryRow) =>
    r.unitCents && r.qty && r.subCents !== null && r.unitCents * r.qty === r.subCents ? 2 : r.qty && r.qty > 0 ? 1 : 0;
  for (let i = 0; i < maxRows; i++) {
    const cands = perPage.map((rows) => rows[i]).filter(Boolean) as SummaryRow[];
    if (!cands.length) continue;
    const best = cands.reduce((a, b) => (consistent(b) > consistent(a) ? b : a), cands[0]);
    const pick = <T,>(get: (r: SummaryRow) => T | null, ok: (v: T | null) => boolean) => {
      const v = vote(cands.map(get) as T[], (x) => String(x));
      return ok(v) ? (v as T) : get(best);
    };
    out.push({
      numero: pick((r) => r.numero, (v) => typeof v === "number") ?? i + 1,
      desc: (pick((r) => r.desc, (v) => Boolean(v)) || best.desc).trim(),
      unitCents: pick((r) => r.unitCents, (v) => v !== null && v > 0),
      qty: pick((r) => r.qty, (v) => typeof v === "number" && v >= 0),
      subCents: pick((r) => r.subCents, (v) => v !== null && v > 0),
    });
  }
  return out;
}

/* ---------------------------------------------------------------------------- grade */

interface GradeCell {
  size: string;
  count: number;
}
interface GradeRow {
  label: string;
  cells: GradeCell[];
  printedTotal: number | null;
}
interface PageGrade {
  rows: GradeRow[];
  qty: number;
  /** caixa "Total de Peças" impressa na folha */
  boxed?: number | null;
  /** a caixa impressa bate com a soma das linhas lidas */
  boxedVerified?: boolean;
}

const ADULT_SIZES = ["PP", "P", "M", "G", "GG", "3G", "4G", "5G", "6G", "7G"];
const KID_SIZES = ["2a", "4a", "6a", "8a", "10a", "12a", "14a"];
const ADULT_CENTER0 = 0.1637;
const ADULT_STEP = 0.07157;
const KID_CENTER0 = 0.1794;
const KID_STEP = 0.10275;

function gradeColumns(page: TemplatePage, yTop: number, yBottom: number) {
  const adult = headingColumns(page, yTop, yBottom, 0.13, 0.845, ADULT_SIZES.length);
  const kid = headingColumns(page, yTop, yBottom, 0.13, 0.845, KID_SIZES.length);
  // Coluna "= N" do total impresso: a última palavra do cabeçalho ("Total") fica
  // exatamente acima dela. Medir ali evita pescar o sinal de "=" no recorte.
  const headingLine = adult?.line || kid?.line;
  let totalCenter = 0.878;
  let totalHalf = 0.014;
  if (headingLine) {
    // CUIDADO: a MESMA linha do cabeçalho traz o título da caixa "Total de
    // Peças", mais à direita. A coluna "= N" é a última palavra ANTES de 0,90.
    const before = headingLine.words.filter((w) => w.x0 < 0.9);
    const last = /total|lal|iotai/i.test((before[before.length - 1]?.t || "").trim())
      ? before[before.length - 1]
      : before[before.length - 1] || headingLine.words[headingLine.words.length - 1];
    if (last) {
      totalCenter = (last.x0 + last.x1) / 2;
      totalHalf = Math.max(0.011, (last.x1 - last.x0) * 0.75);
    }
  }
  return {
    adultCenters: adult ? adult.centers : ADULT_SIZES.map((_, i) => ADULT_CENTER0 + ADULT_STEP * i),
    kidCenters: kid ? kid.centers : KID_SIZES.map((_, i) => KID_CENTER0 + KID_STEP * i),
    adultStep: adult ? adult.step : ADULT_STEP,
    adultHeading: adult ? adult.line : null,
    kidHeading: kid ? kid.line : null,
    totalCenter,
    totalHalf,
  };
}

/**
 * Fecha a conta da linha de grade. `first` = dígitos lidos na passada 1;
 * `alts` = leituras alternativas da passada 2 por célula. Cada célula pode
 * também valer um dígito a mais/menos (o Tesseract comia o "6" de "36").
 * Só aceitamos atribuições cuja soma seja EXATAMENTE o total impresso; se
 * houver mais de uma atribuição igualmente boa, não corrigimos nada.
 */
function closeGradeRow(first: Array<number | null>, empty: boolean[], alts: Array<Array<number>>, printed: number): number[] | null {
  const cands = first.map((v, i) => {
    const set = new Set<number>();
    // Regra: valor lido na 1ª passada SÓ é substituído por outra leitura
    // CONCRETA da mesma célula (alts). As "extensões" de total de linha
    // (1 → 10, 11, ..., 15) entravam antes como candidatas em toda célula lida
    // e o DP escolhia a combinação que fechava a soma — foi assim que
    // [1, 14, 9, ?] virou [15, 1, 9, 5] e a ficha saiu com a grade trocada.
    // Extensão só faz sentido onde NÃO houve leitura alguma.
    if (v && v > 0) set.add(v);
    for (const a of alts[i] || []) if (a > 0 && a <= printed) set.add(a);
    // SEM TINTA = caixa vazia de verdade (0). COM tinta e sem leitura fica SEM
    // candidato de propósito: quem resolve essa é a dedução (uma célula cega na
    // linha = total impresso − resto), não uma varredura de números "que somam".
    if (!set.size && empty[i]) set.add(0);
    return [...set].sort((a, b) => a - b);
  });
  if (cands.some((c) => !c.length)) return null;

  const score = (i: number, v: number) => {
    const a = alts[i] || [];
    if (first[i] === v && a.includes(v)) return 3;
    if (first[i] === v) return 2;
    if (a.includes(v)) return 1;
    return 0;
  };

  // dp[sum] = { melhor pontuação, nº de empates na melhor, soma anterior }
  type St = { best: number; ways: number; from: number };
  let prev: Map<number, St> = new Map([[0, { best: 0, ways: 1, from: -1 }]]);
  const tables: Array<Map<number, St>> = [];
  for (let i = 0; i < cands.length; i++) {
    const next = new Map<number, St>();
    for (const [sum, cur] of prev) {
      for (const v of cands[i]) {
        const t = sum + v;
        if (t > printed) continue;
        const val = cur.best + score(i, v);
        const got = next.get(t);
        if (!got) next.set(t, { best: val, ways: 1, from: sum });
        else if (val > got.best) {
          got.best = val;
          got.ways = 1;
          got.from = sum;
        } else if (val === got.best) got.ways = Math.min(2, got.ways + 1);
      }
    }
    if (!next.size) return null;
    tables.push(next);
    prev = next;
  }
  const final = prev.get(printed);
  if (!final || final.ways > 1) return null;

  const out = new Array<number>(cands.length).fill(0);
  let sum = printed;
  for (let i = cands.length - 1; i >= 0; i--) {
    const st = tables[i].get(sum);
    if (!st) return null;
    const before = i === 0 ? new Map<number, St>([[0, { best: 0, ways: 1, from: -1 }]]) : tables[i - 1];
    const pick = cands[i].find((v) => {
      if (sum - v !== st.from) return false;
      const p = before.get(st.from);
      return !!p && p.best + score(i, v) === st.best;
    });
    if (pick === undefined) return null;
    out[i] = pick;
    sum -= pick;
  }
  return sum === 0 ? out : null;
}

async function readGrade(
  page: TemplatePage,
  ocr: OcrRegionFn,
  yTop: number,
  yBottom: number,
  warnings: string[],
  pageNum: number
): Promise<PageGrade> {
  const cols = gradeColumns(page, yTop, yBottom);
  const kidSplit = cols.kidHeading ? (cols.kidHeading.y0 + cols.kidHeading.y1) / 2 : yTop + (yBottom - yTop) * 0.68;
  const adultTop = cols.adultHeading ? cols.adultHeading.y1 : yTop + 0.012;
  const adultMid = (adultTop + kidSplit) / 2;
  const half = Math.min(0.026, (cols.adultStep || ADULT_STEP) * 0.34);

  // 1) Onde estão as linhas? Faixas de tinta escura (as pílulas). O cabeçalho de
  //    tamanhos ("PP P M…" / "2a 4a …") também é tinta: se não for descartado,
  //    vira uma linha de peças inventada.
  const bands = darkBands(page, 0.13, 0.845, adultTop, yBottom, 18).filter((b) => {
    for (const h of [cols.adultHeading, cols.kidHeading])
      if (h && b.y0 < h.y1 + 0.004 && b.y1 > h.y0 - 0.004) return false;
    return true;
  });
  const slots: Array<{ label: string; sizes: string[]; centers: number[]; band: Band }> = [];
  for (const band of bands) {
    const c = (band.y0 + band.y1) / 2;
    const slot = c >= kidSplit
      ? { label: "Infantil", sizes: KID_SIZES, centers: cols.kidCenters, band }
      : c <= adultMid
      ? { label: "Masc", sizes: ADULT_SIZES, centers: cols.adultCenters, band }
      : { label: "Baby look", sizes: ADULT_SIZES, centers: cols.adultCenters, band };
    if (!slots.some((sc) => sc.label === slot.label)) slots.push(slot);
  }

  const rows: GradeRow[] = [];
  for (const slot of slots) {
    // 2) passada 1: cada célula, no centro medido da coluna de tamanho.
    const raw: string[] = [];
    const ink: boolean[] = [];
    for (let i = 0; i < slot.centers.length; i++) {
      const read = await ocrRegion(page, ocr, slot.centers[i] - half, slot.centers[i] + half, slot.band.y0 - 0.003, slot.band.y1 + 0.003, {
        mode: "digits",
        label: `p${pageNum} ${slot.label}/${slot.sizes[i]}`,
      });
      raw.push(digitsOnly(read.text));
      ink.push(read.ink);
    }
    const printedRaw = digitsOnly(
      await ocrText(page, ocr, cols.totalCenter - cols.totalHalf, cols.totalCenter + cols.totalHalf, slot.band.y0 - 0.005, slot.band.y1 + 0.005, {
        mode: "digits",
        label: `p${pageNum} ${slot.label} total impresso`,
      })
    );
    const printed = printedRaw ? Number(printedRaw) : null;
    const hasPrinted = printed !== null && Number.isFinite(printed) && printed > 0;
    const toNum = (d: string) => (d && Number.isFinite(Number(d)) ? Number(d) : null);
    const first = raw.map(toNum);
    const sumOf = (vals: Array<number | null>) => vals.reduce<number>((a, v) => a + (v || 0), 0);
    let cells = slot.sizes
      .map((size, i) => ({ size, count: first[i] || 0 }))
      .filter((c) => c.count > 0);
    const sum1 = sumOf(first);

    if (hasPrinted && sum1 !== printed) {
      // 3) passada 2, com outra segmentação, e resolução ARITMÉTICA: só aceitam
      //    atribuições cuja soma é o total impresso, e só se uma delas for a
      //    melhor (sem empate). Nada aqui é chute: é a conta da própria ficha.
      const alts: Array<Array<number>> = [];
      for (let i = 0; i < slot.centers.length; i++) {
        const cellBox: [number, number, number, number] = [slot.centers[i] - half, slot.centers[i] + half, slot.band.y0 - 0.003, slot.band.y1 + 0.003];
        let d = digitsOnly(await ocrText(page, ocr, ...cellBox, { mode: "digit", label: `p${pageNum} ${slot.label}/${slot.sizes[i]} 2ª leitura` }));
        // algarismo ÚNICO dentro da pílula: PSM 8/7 às vezes devolvem vazio para
        // o glifo sozinho (o "6" e o "3" da página 5). "raw" (linha crua) lê.
        if (!d) d = digitsOnly(await ocrText(page, ocr, ...cellBox, { mode: "raw", label: `p${pageNum} ${slot.label}/${slot.sizes[i]} 2ª leitura raw` }));
        alts.push(d ? [Number(d)] : []);
      }
      // 3ª leitura só do que está em disputa ou cego (janela mais larga): quando
      // as duas primeiras passes discordam, a maioria das três decide — e é essa
      // lista de valores que a conta da linha usa em seguida.
      const third: Array<Array<number>> = alts.map(() => []);
      for (let i = 0; i < slot.centers.length; i++) {
        const disputed = ink[i] && (first[i] === null || (alts[i][0] !== undefined && alts[i][0] !== first[i]));
        if (!disputed) continue;
        const d = digitsOnly(
          await ocrText(page, ocr, slot.centers[i] - half * 1.25, slot.centers[i] + half * 1.25, slot.band.y0 - 0.004, slot.band.y1 + 0.004, {
            mode: "digits",
            label: `p${pageNum} ${slot.label}/${slot.sizes[i]} 3ª leitura`,
          })
        );
        if (d) third[i] = [Number(d)];
      }
      const pick = (i: number): number | null => {
        const votes = new Map<number, number>();
        for (const list of [first[i] !== null ? [first[i] as number] : [], alts[i], third[i]])
          for (const v of list) votes.set(v, (votes.get(v) || 0) + 1);
        let bestV: number | null = null;
        let bestN = 0;
        for (const [v, n] of votes)
          if (n > bestN || (n === bestN && bestV !== null && v === first[i])) {
            bestV = v;
            bestN = n;
          }
        return bestV;
      };
      const best: Array<number | null> = slot.sizes.map((_, i) => pick(i));
      const closed = closeGradeRow(best, raw.map((d, i) => !d && !ink[i] && !third[i].length), alts.map((a, i) => [...a, ...third[i]]), printed as number);
      let solution: number[] | null = closed;

      // e) célula COM tinta e SEM dígito lido em uma linha cujo resto fecha: o
      //    valor dela é determinado pela soma — dedução, não suposição.
      if (!solution) {
        // Dedução pelo TOTAL IMPRESSO da linha. A soma impressa na própria ficha
        // é a autoridade: se falta um tamanho e o resto está decidido, o valor
        // que falta É a conta — inclusive quando a leitura avulsa da célula
        // discorda dela (foi o "6" da pág. 3 lido como "5"). Dois níveis:
        //   0) só vale o que a 1ª passada leu;
        //   1) aceita também célula lida apenas na 2ª/3ª quando as leituras
        //      delas concordam entre si (ainda sem voto dividido).
        const unanimous = (i: number) =>
          alts[i].length > 0 && alts[i].every((a) => a === alts[i][0]) ? alts[i][0] : null;
        for (const allowAlt of [false, true]) {
          const fixed = first.map((v, i) => (v !== null ? v : allowAlt && ink[i] ? unanimous(i) : null));
          const unknown = fixed.map((v, i) => (v === null && ink[i] ? i : -1)).filter((i) => i >= 0);
          if (unknown.length !== 1) continue;
          const k = unknown[0];
          const rest = fixed.reduce<number>((a, v, i) => (i === k ? a : a + (v || 0)), 0);
          const v = (printed as number) - rest;
          if (v <= 0 || v > 99) continue;
          solution = fixed.map((x, i) => (i === k ? v : x || 0));
          const direta = alts[k].length ? alts[k][0] : null;
          warnings.push(
            `Página ${pageNum}: a célula ${slot.sizes[k]} da grade ${slot.label} não foi lida${
              direta !== null && direta !== v ? ` (a leitura direta dava ${direta}, que não fecha a soma)` : ""
            }; o valor ${v} vem do total impresso da linha (${printed}). Confira.`
          );
          break;
        }
      }
      if (solution) {
        cells = slot.sizes
          .map((size, i) => ({ size, count: solution![i] }))
          .filter((c) => c.count > 0);
        note(`p${pageNum} ${slot.label} fechada pelo total impresso`, `${JSON.stringify(first)} + ${JSON.stringify(alts)} => ${JSON.stringify(solution)} = ${printed}`);
      } else {
        warnings.push(
          `Página ${pageNum}: a grade ${slot.label} soma ${sum1}, mas a ficha imprime ${printed} — confira os tamanhos antes de exportar.`
        );
      }
    }

    rows.push({ label: slot.label, cells, printedTotal: hasPrinted ? printed : null });
  }

  const order = ["Masc", "Baby look", "Infantil"];
  rows.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));

  let qty = 0;
  for (const row of rows) qty += row.cells.reduce((a, c) => a + c.count, 0);

  // A caixa "Total de Peças" tem o título impresso COLADO em cima: recortar por
  // fração fixa arrasta o texto do rótulo para dentro do OCR (e "53" virou "6").
  // Procuramos a faixa de tinta MAIS ALTA naquela coluna — a moldura da caixa é
  // sempre maior que a linha de rótulo — e lemos só dentro dela.
  const boxBands = darkBands(page, 0.898, 0.98, adultTop - 0.012, kidSplit + 0.012, 12);
  const boxBand = boxBands.reduce<Band | null>((a, b) => (b.y1 - b.y0 > (a ? a.y1 - a.y0 : 0) ? b : a), null);
  const boxCandidates = boxBand ? await ocrRegionVariants(page, ocr, 0.898, 0.98, boxBand.y0, boxBand.y1, `p${pageNum} caixa "Total de Peças"`) : [];
  const nums = boxCandidates.map((t) => Number(t)).filter((n) => Number.isFinite(n) && n > 0);
  // gabarito: a caixa da folha deve bater com a soma das linhas lidas
  const boxed = nums.find((n) => n === qty) ?? nums[0] ?? null;
  if (boxed !== null && boxed !== qty)
    warnings.push(`Página ${pageNum}: a caixa "Total de Peças" indica ${boxed} e as linhas da grade somam ${qty}.`);
  return { rows, qty, boxed, boxedVerified: boxed !== null && boxed === qty };
}

export function formatGradeRow(row: GradeRow, prefix = ""): string {
  if (!row.cells.length) return "";
  const sum = row.cells.reduce((a, c) => a + c.count, 0);
  const parts = row.cells.map((c) => (/^\d/.test(c.size) ? `${c.count}un ${c.size}` : `${c.count}${c.size}`)).join(" · ");
  return `${prefix}${row.label} (${sum}): ${parts}`;
}

function shortModelName(modelo: string, cor: string): string {
  const base = /polo/i.test(modelo) ? "Polo" : /redonda/i.test(modelo) ? "Gola Red." : modelo.slice(0, 18);
  return cor ? `${base} ${cor}` : base;
}

/* ---------------------------------------------------------------------------- main */

const CLIENT_LABELS: Array<{ key: string; re: RegExp }> = [
  { key: "nome", re: /^SOCIAL$/i },
  { key: "doc", re: /^CPF$|^CNPJ$/i },
  { key: "vendedor", re: /^VENDEDOR$/i },
  { key: "telefone", re: /TELEFONE|TREFONE|^TEL\b/i },
  { key: "endereco", re: /ENDERE[ÇC]O|FNPER[IE]SO/i },
  { key: "cidade", re: /^cidade$|^ci[a-z]{2,4}e$/i },
  { key: "cep", re: /^cep$|^ces$/i },
];

export async function parseVooaltoFichaTemplate(input: FichaTemplateInput): Promise<AnaliseResultado | null> {
  const { filename, pages, preview, ocr } = input;
  if (input.trace) tracer = input.trace;
  const first = pages[0];
  if (!first) return null;

  const allText = (p: TemplatePage) => p.lines.map(lineText).join("\n");
  let hits = 0;
  const t0 = allText(first);
  for (const re of [/FICHA\s+T[ÉE]?CNICA\s+DE\s+PRODU/i, /D[ÁA]DOS\s+DO\s+CLIENTE/i, /INFORMA[ÇC][ÕO]ES\s+DA\s+PRODU/i, /GRADE\s+DA\s+PRODU/i, /DETALHES\s+DO\s+MODELO/i, /P[áa]gina\s*\d+\s*de\s*\d+/i])
    if (re.test(t0)) hits++;
  if (hits < 5) return null;

  const warnings: string[] = [];

  /* ------------------------------------------------------------ por página */
  interface PageData {
    pageNum: number;
    pageCount: number;
    fichaNum: string;
    details: string;
    modeloKey: string;
    grade: PageGrade;
    cor: string;
    tecido: string;
    personalizacao: string;
    mockup: string | null;
  }
  const datas: PageData[] = [];

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const txt = allText(page);
    const footer = txt.match(/Ficha\s*N?[ºo°]?\s*(\d{2,6})[^\d]{0,4}P[áa]gina\s*(\d{1,3})\s*de\s*(\d{1,3})/i);
    const detailsLine = findLine(page, /DETALHES\s+DO\s+MODELO/i);
    const gradeTitle = findLine(page, /GRADE\s+DA\s+PRODU/i);
    const details = detailsLine ? lineText(detailsLine) : "";
    const yTop = gradeTitle ? gradeTitle.y1 + 0.004 : 0.34;
    const yBottom = detailsLine ? detailsLine.y0 - 0.008 : yTop + 0.14;
    const grade = await readGrade(page, ocr, yTop, yBottom, warnings, footer ? Number(footer[2]) : i + 1);

    // "CORES DO TECIDO" e "TIPO DE TECIDO" são barras ESCURAS com letra branca:
    // não aparecem no OCR da página inteira (letra clara some no fundo escuro),
    // então são localizadas pela própria pixelagem — barra maciça de tinta — e o
    // valor de cada uma é a caixa logo abaixo dela, até a próxima barra.
    let cor = "";
    let tecido = "";
    const panelTop = detailsLine ? detailsLine.y1 + 0.004 : 0.5;
    const fields = panelFields(page, 0.03, 0.275, panelTop, panelTop + 0.14);
    for (let fi = 0; fi < fields.length; fi++) {
      const f = fields[fi];
      const name = (await ocrRegion(page, ocr, 0.03, 0.275, f.label.y0, f.label.y1, { mode: "text", label: `p${i + 1} rótulo do campo ${fi + 1}` })).text.toUpperCase();
      let value = "";
      if (f.value)
        value = (await ocrRegion(page, ocr, 0.03, 0.275, f.value.y0, Math.min(f.value.y1 + 0.002, f.value.y0 + 0.04), { mode: "text", label: `p${i + 1} valor (${name || `campo ${fi + 1}`})` })).text;
      // o rótulo é lido por cima navy (letra branca), então o texto vem
      // deformado: "COR" e "TECIDO" são reconhecidos com tolerância e, se nada
      // ajudar, vale a ordem impressa (CORES DO TECIDO sempre antes de TIPO DE
      // TECIDO).
      const isCor = /C[ÓO]R/i.test(name) || (!/TEC|FEC/i.test(name) && fi === 0);
      const isTecido = /TEC|FEC|TED/i.test(name) || (!isCor && fi === 1);
      if (isCor && !cor) cor = cleanColorPillText(value);
      else if (isTecido && !tecido) tecido = normalizeFabricName(value);
    }

    datas.push({
      pageNum: footer ? Number(footer[2]) : i + 1,
      pageCount: footer ? Number(footer[3]) : pages.length,
      fichaNum: footer ? footer[1] : "",
      details,
      modeloKey: details ? detalhesModelText(details) : "",
      grade,
      cor,
      tecido,
      personalizacao: canonicalPersonalization(details),
      mockup: page.mockup,
    });
  }

  datas.sort((a, b) => a.pageNum - b.pageNum);
  const fichaNum =
    vote(datas.map((d) => d.fichaNum), (v) => v) ||
    (findWordDigits(first) ?? "");
  const pageCount = datas[0]?.pageCount || pages.length;
  if (pageCount !== pages.length)
    warnings.push(`A ficha anuncia ${pageCount} páginas, mas o PDF tem ${pages.length}. Confira se falta alguma folha.`);

  /* ------------------------------------------------------------ cabeçalho */
  const dateWord = wordsIn(first, 0.5, 1, 0, 0.1).find((w) => /\d{2}\/\d{2}\/\d{4}/.test(w.t));
  const dataEmissao = dateWord ? (dateWord.t.match(/\d{2}\/\d{2}\/\d{4}/) || [""])[0] : "";

  const entregaLabel = findLine(first, /PREVIS[ÃA]O\s+DE\s+ENTREGA/i);
  let prazoDias = "";
  if (entregaLabel) {
    const entregaWord =
      (entregaLabel?.words || []).find((w) => /ENTREGA|ENTRFGA|R[ÄA]GA/i.test(w.t)) ||
      (entregaLabel?.words || []).slice(-1)[0] ||
      null;
    let raw = "";
    if (entregaWord) {
      raw = await ocrText(first, ocr, entregaWord.x0 - 0.12, entregaWord.x1 + 0.012, entregaWord.y1 + 0.002, entregaWord.y1 + 0.032, {
        label: "prazo ENTREGA",
      });
      if (!/\d/.test(raw))
        raw = await ocrText(first, ocr, entregaWord.x0 - 0.02, entregaWord.x1 + 0.02, entregaWord.y1 + 0.002, entregaWord.y1 + 0.055, {
          label: "prazo ENTREGA (faixa maior)",
        });
    }
    prazoDias = (raw.match(/(\d{1,3})\s*[pd]?D?I?A?S?/i) || [])[1] || "";
  }
  if (!prazoDias) prazoDias = (allText(first).match(/(\d{1,3})\s*DIAS/i) || [])[1] || "";

  /* ------------------------------------------------------------ cliente */
  const readClient = (page: TemplatePage): Record<string, string> => {
    const out: Record<string, string> = {};
    const title = findLine(page, /D[ÁA]DOS\s+DO\s+CLIENTE/i);
    const bottom = findLine(page, /INFORMA[ÇC][ÕO]ES\s+DA\s+PRODU/i);
    if (!title || !bottom) return out;
    const band = wordsIn(page, 0.02, 0.995, title.y1 + 0.002, bottom.y0 - 0.002).filter(
      (w) => !/sincroniz|p[áa]gina/i.test(w.t)
    );
    const anchors: Array<{ key: string; w: TemplateWord }> = [];
    for (const { key, re } of CLIENT_LABELS) {
      const matches = band.filter((w) => re.test(w.t.trim()));
      if (!matches.length) continue;
      // "CPF / CNPJ" são duas palavras-rótulo: a mais à direita é o fim do rótulo.
      const anchor = key === "doc" ? matches[matches.length - 1] : matches[0];
      anchors.push({ key, w: anchor });
    }
    for (const { key, w } of anchors) {
      const limit = anchors
        .filter((o) => o.w !== w && o.w.x0 > w.x1 && Math.abs(center(o.w).y - center(w).y) < 0.012)
        .sort((a, b) => a.w.x0 - b.w.x0)[0];
      const x1 = limit ? limit.w.x0 - 0.004 : 0.995;
      const labelRe = CLIENT_LABELS.map((l) => l.re);
      const value = band
        .filter((v) => {
          const c = center(v);
          return c.x > w.x1 && c.x < x1 && c.y >= w.y0 - 0.02 && c.y <= w.y1 + 0.012;
        })
        // rótulo de OUTRO campo não é valor deste: o "CPF /" do campo ao lado
        // entrava na razão social e o contrato saía com "... Tocantins CPF /".
        .filter((v) => v !== w && !labelRe.some((re) => re.test(v.t.trim())))
        // e, SÓ para a razão social, em ordem de leitura: o nome do MPTO ocupa
        // duas linhas ("... do Tocantins" / "(MPTO / Procuradoria-Geral de
        // Justiça)") e na ordem crua do PDF o segundo pedaço chegava embaralhado.
        // Endereço segue a ordem do PDF (ele é lido em colunas e embaralha).
        .sort((a, b) =>
          key !== "nome" ? 0 : Math.round(center(a).y / 0.006) - Math.round(center(b).y / 0.006) || a.x0 - b.x0
        );
      let text = joinWords(value);
      if (!text) continue;
      if (key === "doc") {
        const m = text.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}/);
        text = m && m[0].replace(/\D/g, "") !== VOOALTO_CNPJ_DIGITS ? m[0] : "";
      } else if (key === "telefone") {
        const d = digitsOnly(text);
        text = d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : "";
      } else if (key === "endereco") {
        text = text
          .replace(/(\d)\?/g, "$1")
          .split(" ")
          .filter((t) => t !== "?" && t !== "¿")
          .map(fixOcrCodeToken)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
      } else if (key === "nome") {
        text = text
          .replace(/\s*\n?\s*\/\s*$/, "")
          .replace(/\s+\/\s+\(/g, " (")
          .replace(/\)\s*\)/g, ")")
          .trim();
        if ((text.match(/\(/g) || []).length < (text.match(/\)/g) || []).length) text = text.replace(/\)$/, "").trim();
        if ((text.match(/\(/g) || []).length > (text.match(/\)/g) || []).length) text = `${text})`;
      } else if (key === "cidade") {
        text = text.replace(/\s*[-–—]\s*([A-Z]{2})$/, " - $1").trim();
        // "Palmas TO -" (traço depois da UF, como o PDF imprime) → "Palmas - TO"
        const uf = text.replace(/\s*[-–—]\s*$/, "").match(/^(.*\S)\s+([A-Z]{2})$/);
        if (uf) text = `${uf[1]} - ${uf[2]}`;
        text = text.replace(/([-–—])\s*\1/g, "$1").replace(/\s+-\s+$/, " -").trim();
      } else if (key === "cep") {
        text = (text.match(/\d{2}\.?\d{3}-\d{3}/) || [""])[0];
      } else if (key === "vendedor") {
        text = titleCasePt(text.replace(/[^A-Za-zÀ-ÿ]/g, " ").trim());
      }
      if (text) out[key] = text;
    }
    return out;
  };
  const reads = pages.map(readClient);
  const field = (key: string) => vote(reads.map((r) => r[key] || ""), (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "")) || "";
  const clienteNome = field("nome");
  const cpfCnpj = field("doc");
  const vendedor = field("vendedor");
  const telefone = field("telefone");
  const endereco = field("endereco");
  const cidade = field("cidade");
  const cep = field("cep");
  for (const [label, value] of [
    ["razão social", clienteNome],
    ["CNPJ/CPF", cpfCnpj],
    ["telefone", telefone],
    ["endereço", endereco],
    ["cidade/UF", cidade],
  ] as const)
    if (!value) warnings.push(`Campo "${label}" não foi lido na ficha; confira antes de exportar.`);
  if (!cep) warnings.push("A ficha não informa CEP. Confira ou preencha o CEP do cliente antes de enviar.");

  /* ------------------------------------------------------------ tabela comercial */
  const prodTitle = findLine(first, /INFORMA[ÇC][ÕO]ES\s+DA\s+PRODU/i);
  const gradeTitle = findLine(first, /GRADE\s+DA\s+PRODU/i);
  const summaryHeader = first.lines.find((l) => /MODELO\s*\/?\s*D[ÉE]SCRI[ÇC][ÃA]O/i.test(lineText(l))) || null;
  const cols = summaryColumns(summaryHeader);
  const rows = mergeSummaryRows(
    pages.map((p) => {
      const top = (findLine(p, /INFORMA[ÇC][ÕO]ES\s+DA\s+PRODU/i) || prodTitle)?.y1 ?? 0.216;
      const bottom = (findLine(p, /GRADE\s+DA\s+PRODU/i) || gradeTitle)?.y0 ?? top + 0.115;
      return readSummaryRows(p, cols, top + 0.004, bottom - 0.006);
    })
  );
  if (!rows.length) return null;

  const priced = rows.filter((r) => (r.unitCents ?? 0) > 0 && (r.qty ?? 0) > 0);
  const freeRows = rows.filter((r) => (r.unitCents ?? 0) === 0 && (r.qty ?? 0) > 0);
  if (!priced.length) return null;
  const lineCents = priced.reduce((a, r) => a + (r.unitCents || 0) * (r.qty || 0), 0);

  /* ------------------------------------------------------------ caixa financeira */
  const moneyRegion = async (page: TemplatePage, x0: number, x1: number, y0: number, y1: number, label = ""): Promise<number | null> => {
    const text = await ocrText(page, ocr, x0, x1, y0, y1, { label: label || "money" });
    return parseMoneyToCents(text.replace(/[^0-9.,]/g, ""));
  };
  const totalReads: Array<number | null> = [];
  const entradaReads: Array<number | null> = [];
  const restanteReads: Array<number | null> = [];
  for (let pi = 0; pi < pages.length; pi++) {
    const page = pages[pi];
    const pageNum = datas[pi]?.pageNum ?? pi + 1;
    const title = findLine(page, /INFORMA[ÇC][ÕO]ES\s+DA\s+PRODU/i);
    if (!title) continue;
    const words = wordsIn(page, cols.rightX0, 1, title.y1 + 0.004, title.y1 + 0.046);
    const fromWords = moneyFromWords(words);
    if (fromWords === null || fromWords <= 0) {
      totalReads.push(await moneyRegion(page, cols.rightX0, 0.995, title.y1 + 0.006, title.y1 + 0.044, `p${pageNum} TOTAL DA PRODUÇÃO`));
    } else {
      note(`p${pageNum} TOTAL DA PRODUÇÃO (palavras)`, String(fromWords));
      totalReads.push(fromWords);
    }
    const restante = findLine(page, /Restante/i);
    if (restante) {
      const restWords = moneyFromWords(restante.words.filter((w) => w.x0 > cols.rightX0 && /\d/.test(w.t)));
      if (restWords === null || restWords <= 0) {
        restanteReads.push(await moneyRegion(page, cols.rightX0, 0.995, restante.y0, restante.y1, `p${pageNum} RESTANTE`));
      } else {
        note(`p${pageNum} RESTANTE (palavras)`, String(restWords));
        restanteReads.push(restWords);
      }
      entradaReads.push(await moneyRegion(page, cols.rightX0, 0.995, restante.y0 - 0.03, restante.y0 - 0.004, `p${pageNum} ENTRADA`));
    }
  }
  const totalPrinted = vote(totalReads.filter((v) => v !== null && v > 0) as number[], (v) => String(v));
  const restantePrinted = vote(restanteReads.filter((v) => v !== null && v > 0) as number[], (v) => String(v));
  const entradaPrinted = vote(entradaReads.filter((v) => v !== null && v > 0) as number[], (v) => String(v));
  const totalCents = totalPrinted !== null ? totalPrinted : lineCents;
  if (totalPrinted !== null && totalPrinted !== lineCents)
    warnings.push(`Total impresso ${(totalPrinted / 100).toFixed(2)} difere da soma das linhas cobradas ${(lineCents / 100).toFixed(2)}.`);
  for (const r of priced)
    if (r.subCents !== null && r.subCents !== (r.unitCents || 0) * (r.qty || 0))
      warnings.push(`Item ${r.numero}: quantidade × valor unitário diverge do subtotal impresso (${(r.subCents / 100).toFixed(2)}).`);

  const pagamento: AnaliseResultado["pagamento"] = { entrada_percentual: null, saldo_percentual: null };
  if (entradaPrinted !== null && restantePrinted !== null) {
    pagamento.entrada_valor = formatCentsAsInput(entradaPrinted);
    pagamento.saldo_valor = formatCentsAsInput(restantePrinted);
    if (entradaPrinted + restantePrinted !== totalCents)
      warnings.push(`Entrada ${(entradaPrinted / 100).toFixed(2)} + restante ${(restantePrinted / 100).toFixed(2)} não fecham o total ${(totalCents / 100).toFixed(2)}.`);
    let exactPct = 0;
    for (let pct = 1; pct < 100; pct++) if (Math.abs(Math.round((totalCents * pct) / 100) - entradaPrinted) <= 1) exactPct = pct;
    if (exactPct) {
      pagamento.entrada_percentual = exactPct;
      pagamento.saldo_percentual = 100 - exactPct;
    }
  } else {
    warnings.push("Entrada e restante não foram lidos com segurança; confira o pagamento (não aplicar 50/50 automático).");
  }

  /* ------------------------------------------------------------ páginas ↔ linhas */
  const groups = new Map<SummaryRow, PageData[]>();
  for (const d of datas) {
    if (!d.modeloKey) continue;
    let best: SummaryRow | null = null;
    let bestScore = 0;
    for (const r of priced) {
      const s = modelMatchScore(d.modeloKey, r.desc);
      if (s > bestScore) {
        bestScore = s;
        best = r;
      }
    }
    if (!best || bestScore < 3) {
      if (d.grade.qty > 0)
        warnings.push(`Página ${d.pageNum}: o modelo "${d.modeloKey}" não corresponde a nenhuma linha cobrada da tabela; confira.`);
      continue;
    }
    if (!groups.has(best)) groups.set(best, []);
    groups.get(best)!.push(d);
  }

  /* ------------------------------------------------------------ itens */
  const itens: ItemProducao[] = [];
  const refs: AnaliseResultado["imagens_sugeridas"] = [];
  const pushItem = (it: Omit<ItemProducao, "id">) => {
    itens.push({ ...it, id: uid() });
    return itens.length - 1;
  };

  for (const row of priced) {
    const pages4row = (groups.get(row) || []).slice().sort((a, b) => a.pageNum - b.pageNum);
    const modelo = canonicalModelName(row.desc) || titleCasePt(detalhesModelText(pages4row[0]?.details || "") || row.desc);
    const unit = formatCentsAsInput(row.unitCents || 0);
    if (!pages4row.length) {
      pushItem({
        numero: String(row.numero).padStart(2, "0"),
        modelo,
        tecido: normalizeFabricName(row.desc),
        cor: "",
        personalizacao: "",
        grade: "",
        quantidade: row.qty || 0,
        valor_unitario: unit,
      });
      warnings.push(`Item ${row.numero}: nenhuma página de croqui/grade pertence a este modelo; confira.`);
      continue;
    }
    const gradeSum = pages4row.reduce((a, d) => a + d.grade.qty, 0);

    if (gradeSum === (row.qty || 0)) {
      // Grades fecham com a quantidade cobrada: um item por folha (formato
      // histórico do contrato), porque dinheiro e peças batem exatamente.
      for (const d of pages4row) {
        const lines = d.grade.rows.map((r) => formatGradeRow(r)).filter(Boolean);
        const idx = pushItem({
          numero: String(itens.length + 1).padStart(2, "0"),
          modelo,
          tecido: d.tecido || normalizeFabricName(row.desc),
          cor: d.cor,
          personalizacao: d.personalizacao,
          grade: lines.join("\n"),
          quantidade: d.grade.qty,
          valor_unitario: unit,
        });
        if (d.mockup) refs.push({ id: uid(), titulo: `${itens[idx].numero} · ${shortModelName(modelo, d.cor)} (${d.grade.qty} un.)`, data_url: d.mockup });
        else warnings.push(`Página ${d.pageNum}: croqui não encontrado; confira a arte original.`);
        if (!d.cor) warnings.push(`Página ${d.pageNum}: cor não reconhecida em "CORES DO TECIDO".`);
        if (!d.tecido) warnings.push(`Página ${d.pageNum}: tecido não reconhecido em "TIPO DE TECIDO"; usamos o da tabela.`);
      }
      continue;
    }

    // Grades NÃO fecham com a quantidade cobrada: o item é a LINHA DA TABELA, para
    // o contrato manter o valor da ficha, e as folhas viram detalhe de grade.
    const diff = gradeSum - (row.qty || 0);
    const explained = freeRows.find((f) => Math.abs((f.qty || 0) - Math.abs(diff)) <= 0);
    const gradeLines: string[] = [];
    for (const d of pages4row)
      for (const r of d.grade.rows) {
        const line = formatGradeRow(r, `${d.cor || `pág. ${d.pageNum}`} — `);
        if (line) gradeLines.push(line);
      }
    const cores = [...new Set(pages4row.map((d) => d.cor).filter(Boolean))];
    const pers = [...new Set(pages4row.map((d) => d.personalizacao).filter(Boolean))];
    const tecidos = [...new Set(pages4row.map((d) => d.tecido).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const idx = pushItem({
      numero: String(row.numero).padStart(2, "0"),
      modelo,
      tecido: tecidos[0] || normalizeFabricName(row.desc),
      cor: cores.join(", "),
      personalizacao: pers.length === 1 ? pers[0] : pers.join(" · "),
      grade: gradeLines.join("\n"),
      quantidade: row.qty || 0,
      valor_unitario: unit,
    });
    for (const d of pages4row)
      if (d.mockup)
        refs.push({ id: uid(), titulo: `${itens[idx].numero}${d.cor ? ` · ${shortModelName(modelo, d.cor)}` : ` · pág. ${d.pageNum}`} (${d.grade.qty} un.)`, data_url: d.mockup });
    warnings.push(
      `Item ${row.numero} (${modelo}): as grades das páginas ${pages4row.map((d) => d.pageNum).join(", ")} somam ${gradeSum} peças, mas a ficha cobra ${row.qty}${
        explained ? ` — a diferença de ${Math.abs(diff)} peça(s) corresponde à linha "${titleCasePt(explained.desc)}" (${explained.qty} un. sem valor)"` : ""
      }. O contrato segue a quantidade e o valor COBRADOS na tabela; confira a produção.`
    );
    if (tecidos.length > 1) warnings.push(`Item ${row.numero}: as páginas trazem tecidos diferentes (${tecidos.join(" / ")}); confirmamos "${tecidos[0]}".`);
    if (pers.length > 1) warnings.push(`Item ${row.numero}: as páginas trazem artes diferentes (${pers.join(" / ")}); confira.`);
  }

  for (const f of freeRows)
    pushItem({
      numero: String(f.numero).padStart(2, "0"),
      modelo: titleCasePt(f.desc),
      tecido: "",
      cor: "",
      personalizacao: "Sem valor (reposição/bonificação)",
      grade: "",
      quantidade: f.qty || 0,
      valor_unitario: "0.00",
    });

  const unassigned = datas.filter((d) => ![...groups.values()].some((list) => list.includes(d)));
  for (const d of unassigned)
    if (d.mockup)
      refs.push({ id: uid(), titulo: `Página ${d.pageNum} · croqui sem modelo confirmado (${d.grade.qty} un.)`, data_url: d.mockup });

  if (unassigned.some((d) => d.grade.qty > 0))
    warnings.push(`${unassigned.filter((d) => d.grade.qty > 0).length} página(s) com grade ficaram sem linha cobrada correspondente.`);

  /* ------------------------------------------------------------ texto final */
  const prazo = prazoDias ? `${prazoDias} dias${fichaNum ? ` (conforme Ficha Técnica Nº ${fichaNum})` : ""}` : "";
  if (!prazoDias) warnings.push('Prazo de entrega ("X DIAS") não lido na faixa do cabeçalho; confira.');
  if (!dataEmissao) warnings.push("Data de emissão não identificada; confira.");
  const obsParts: string[] = [];
  if (fichaNum) obsParts.push(`Ficha Técnica Nº ${fichaNum}${vendedor ? ` (Vendedor: ${vendedor})` : ""}`);
  const allSilk = itens.length > 0 && itens.every((it) => /silk/i.test(it.personalizacao || ""));
  if (allSilk && /DIVERG[ÊE]NCIAS\s+DE\s+COR/i.test(pages.map(allText).join("\n")))
    obsParts.push("Podem haver divergências de cor no silk digital.");
  const cidadeNorm = cidade.replace(/\s*[-–]\s*([A-Z]{2})$/, " - $1");
  const localData = dataEmissao ? `Goiânia - GO${cidadeNorm ? ` / ${cidadeNorm}` : ""}, ${dataEmissao}` : "";

  // FALHA ESTRUTURAL → devolvemos null para o leitor genérico assumir a folha,
  // como fazia antes: se o dinheiro não foi lido ou se falta croqui de página, a
  // ficha é de outro layout (ou está incompleta) e o resultado por zonas não é
  // melhor que o OCR da página inteira. Divergência de conta NÃO é falha
  // estrutural: aí o certo é avisar (avisos), porque a leitura é confiante.
  const estrutural =
    warnings.some((w) => /n[ãa]o foram lidos com seguran[çc]a/.test(w)) ||
    warnings.some((w) => /croqui n[ãa]o encontrado/.test(w));
  if (estrutural) {
    note("template rejeitado", warnings.filter((w) => /seguran[çc]a|croqui/.test(w)).join(" | ").slice(0, 300));
    return null;
  }

  return {
    arquivo: filename,
    itens,
    cliente: {
      nome_razao_social: clienteNome,
      cpf_cnpj: cpfCnpj,
      telefone,
      email: "",
      endereco,
      cidade_uf_cep: cidadeNorm ? `${cidadeNorm}${cep ? ` · CEP ${cep}` : ""}` : cep ? `CEP ${cep}` : "",
    },
    pagamento,
    producao: { prazo_entrega: prazo, observacoes: obsParts.join(" · ") },
    execucao: { local_data: localData },
    paginas: preview,
    imagens_sugeridas: refs,
    avisos: warnings,
    metodo: "ocr_navegador",
  };
}

/** Nº da ficha no cabeçalho (fallback do rodapé). */
function findWordDigits(page: TemplatePage): string | null {
  for (const l of page.lines)
    for (const w of l.words) {
      const c = center(w);
      if (c.x > 0.4 && c.x < 0.62 && c.y < 0.08 && /^\d{3,6}[.,)]?$/.test(w.t.trim())) return digitsOnly(w.t);
    }
  return null;
}
