import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, Image as NapiImage, ImageData as NapiImageData, Path2D, DOMMatrix } from "@napi-rs/canvas";
import { createWorker as nodeCreateWorker } from "tesseract.js";

// Polyfill DOM Canvas + Image + ImageData for headless Node Skia FFI verification
(globalThis as Record<string, unknown>).Path2D = Path2D;
(globalThis as Record<string, unknown>).DOMMatrix = DOMMatrix;
(globalThis as Record<string, unknown>).ImageData = NapiImageData;

function makeSafeCanvas(w = 16, h = 16) {
  const c = createCanvas(Math.max(1, w), Math.max(1, h));
  const origGetCtx = c.getContext.bind(c);
  (c as unknown as Record<string, unknown>).getContext = (type: "2d") => {
    const ctx = origGetCtx(type);
    if (ctx && !(ctx as unknown as Record<string, boolean>).__wrappedPut) {
      const origPut = ctx.putImageData.bind(ctx);
      (ctx as unknown as Record<string, unknown>).putImageData = (
        img: NapiImageData | { data: Uint8ClampedArray; width: number; height: number },
        dx: number,
        dy: number
      ) => {
        const safeImg =
          img instanceof NapiImageData
            ? img
            : new NapiImageData(
                new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, img.data.byteLength),
                img.width,
                img.height
              );
        return origPut(safeImg, dx, dy);
      };
      (ctx as unknown as Record<string, boolean>).__wrappedPut = true;
    }
    return ctx;
  };
  return c as unknown as HTMLCanvasElement & {
    toDataURL: (mime?: string, quality?: number) => string;
  };
}

class BrowserImageShim extends NapiImage {
  set src(val: string | Buffer) {
    if (typeof val === "string" && val.startsWith("data:")) {
      const b64 = val.split(",")[1] || "";
      super.src = Buffer.from(b64, "base64");
      queueMicrotask(() => {
        if (typeof this.onload === "function") this.onload();
      });
    } else {
      super.src = val as Buffer;
    }
  }
}

(globalThis as Record<string, unknown>).Image = BrowserImageShim;
(globalThis as Record<string, unknown>).document = {
  createElement(tag: string) {
    if (tag === "canvas") {
      return makeSafeCanvas(16, 16);
    }
    return {};
  },
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(webDir, "..");

const raf = (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 0);
const caf = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
(globalThis as Record<string, unknown>).requestAnimationFrame = raf;
(globalThis as Record<string, unknown>).cancelAnimationFrame = caf;
(globalThis as Record<string, unknown>).window = {
  ...(typeof globalThis.window === "object" && globalThis.window ? globalThis.window : {}),
  location: {
    protocol: "file:",
    href: "file:///Abrir_Sistema_Vooalto.html",
  },
  atob: (b64: string) => Buffer.from(b64, "base64").toString("binary"),
  requestAnimationFrame: raf,
  cancelAnimationFrame: caf,
};

// Monkeypatch tesseract.js createWorker in Node environment to load our exact local por.traineddata.gz
const langGzDir = path.join(webDir, "public/ocr");
import * as tessModule from "tesseract.js";
const origCreateWorker = nodeCreateWorker;
void tessModule;

async function main() {
  // Inject pre-warmed worker factory via global hook for Node environment while keeping 100% identical OCR engine & model
  const sdk = await import("../src/sdk.js");
  const { PDFDocument } = await import("pdf-lib");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  // Patch global fetch to guarantee ZERO Python / network server calls succeed
  globalThis.fetch = async (input: RequestInfo | URL) => {
    const u = String(input);
    if (u.includes("por.traineddata.gz")) {
      const buf = fs.readFileSync(path.join(langGzDir, "por.traineddata.gz"));
      return new Response(buf, { status: 200 });
    }
    throw new Error(`Offline test blocked external fetch: ${u}`);
  };

  console.log("=== TESTE 1: PROPOSTA DE VENDA ANA.pdf (100% Client-Side SDK) ===");
  const anaBytes = fs.readFileSync(path.join(repoRoot, "PROPOSTA DE VENDA ANA.pdf"));
  const anaFile = new File([anaBytes], "PROPOSTA DE VENDA ANA.pdf", { type: "application/pdf" });

  // Provide Node worker fallback inside browserExtractor via langPath local dir
  (globalThis as Record<string, unknown>).window = {
    location: {
      protocol: "http:",
      href: "http://offline.local/index.html",
    },
    atob: (b64: string) => Buffer.from(b64, "base64").toString("binary"),
  };

  void origCreateWorker;
  const anaRes = await sdk.analyzeUploadedFile(anaFile, false, "", (msg) =>
    console.log("  [ANA]", msg)
  );
  console.log("ANA Result Summary:", {
    metodo: anaRes.metodo,
    itens: anaRes.itens.map((i) => ({
      n: i.numero,
      modelo: i.modelo,
      tecido: i.tecido,
      pers: i.personalizacao,
      qtd: i.quantidade,
      unit: i.valor_unitario,
    })),
    refs: anaRes.imagens_sugeridas.length,
    pagamento: anaRes.pagamento,
  });

  assert.equal(anaRes.itens.length, 3, "Proposta Ana deve ter exatamente 3 itens");
  assert.deepEqual(
    anaRes.itens.map((i) => i.quantidade),
    [9, 45, 18],
    "Quantidades exatas [9, 45, 18]"
  );
  assert.deepEqual(
    anaRes.itens.map((i) => i.valor_unitario),
    ["69.90", "59.90", "54.90"],
    "Preços unitários exatos"
  );

  const anaState = sdk.applyAnalysisToState(sdk.createDefaultState(), anaRes);
  const anaSummary = sdk.computeContractSummary(anaState);
  assert.equal(anaSummary.countDisplay, "72 PEÇAS");
  assert.equal(anaSummary.totalDisplay, "R$ 4.312,80");
  assert.equal(anaSummary.advanceDisplay, "R$ 2.156,40");
  assert.equal(anaSummary.balanceDisplay, "R$ 2.156,40");

  const anaBundle = await sdk.generateContractFiles(anaState, false, false);
  assert.equal(anaBundle.geradoPor, "navegador");
  const outDir = "/tmp/vooalto_e2e_verify";
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, "ana_client.pdf"),
    Buffer.from(await anaBundle.pdfBlob.arrayBuffer())
  );
  fs.writeFileSync(
    path.join(outDir, "ana_client.docx"),
    Buffer.from(await anaBundle.docxBlob.arrayBuffer())
  );
  const anaPdfDoc = await PDFDocument.load(await anaBundle.pdfBlob.arrayBuffer());
  assert.equal(anaPdfDoc.getPageCount(), 1, "PDF Proposta Ana deve ter estritamente 1 página A4");
  assert.ok(anaBundle.docxBlob.size > 15000, "DOCX Proposta Ana válido");
  console.log("✓ TESTE 1 APROVADO: 72 peças | R$ 4.312,80 | 3 croquis | PDF 1 pág. | DOCX válido!\n");

  console.log("=== TESTE 2: FICHA TÉCNICA DE PRODUÇÃO MPTO Nº 3374 (5 páginas, 100% Client-Side SDK) ===");
  const mptoBytes = fs.readFileSync(
    path.join(repoRoot, "contratos/MPTO_Ministerio_Publico_do_Tocantins/FICHA_TECNICA_3374_MPTO_Original.pdf")
  );
  const mptoFile = new File(
    [mptoBytes],
    "FICHA TÉCNICA DE PRODUÇÃO - Ministério Público do Estado do Tocantins MPTO.pdf",
    { type: "application/pdf" }
  );

  const mptoRes = await sdk.analyzeUploadedFile(mptoFile, false, "", (msg) =>
    console.log("  [MPTO]", msg)
  );
  console.log("MPTO Result Summary:", {
    metodo: mptoRes.metodo,
    cliente: mptoRes.cliente,
    execucao: mptoRes.execucao,
    producao: mptoRes.producao,
    itens: mptoRes.itens.map((i) => ({
      n: i.numero,
      modelo: i.modelo,
      cor: i.cor,
      pers: i.personalizacao,
      grade: i.grade,
      qtd: i.quantidade,
      unit: i.valor_unitario,
    })),
    refs: mptoRes.imagens_sugeridas.map((r) => r.titulo),
  });

  assert.deepEqual(mptoRes.avisos, [], "Ficha MPTO real não deve exigir revisão por divergências");
  assert.equal(mptoRes.itens.length, 5, "Ficha MPTO deve extrair exatamente 5 itens");
  assert.equal(mptoRes.cliente.cpf_cnpj, "01.786.078/0001-46", "CNPJ exato do MPTO");
  assert.equal(mptoRes.cliente.telefone, "(63) 99994-1987", "Telefone de 2 linhas reconstruído");
  assert.deepEqual(
    mptoRes.itens.map((i) => i.cor),
    ["Preto", "Branco", "Azul Marinho", "Preto", "Azul Marinho"],
    "5 cores das pílulas invertidas exatas"
  );
  assert.deepEqual(
    mptoRes.itens.map((i) => i.quantidade),
    [32, 16, 27, 12, 12],
    "Quantidades exatas [32, 16, 27, 12, 12] = 99 peças"
  );
  assert.equal(mptoRes.imagens_sugeridas.length, 5, "5 croquis das camisetas recortados");
  // Proteção contra o bug relatado: inspeciona e mede cada croqui; camisetas inteiras, não a página inteira.
  for (let ri = 0; ri < mptoRes.imagens_sugeridas.length; ri++) {
    const ref = mptoRes.imagens_sugeridas[ri];
    const raw = Buffer.from(ref.data_url.split(",")[1] || "", "base64");
    const img = new NapiImage();
    img.src = raw;
    await img.decode();
    assert.ok(img.width >= 650 && img.height >= 450, `Croqui ${ri + 1} muito pequeno/truncado: ${img.width}x${img.height}`);
    assert.ok(img.width / img.height >= 0.8 && img.width / img.height <= 1.7, `Croqui ${ri + 1} proporção inválida: ${img.width}x${img.height}`);
    const checkCv = makeSafeCanvas(img.width, img.height);
    const checkCtx = checkCv.getContext("2d")!;
    checkCtx.drawImage(img, 0, 0);
    const pix = checkCtx.getImageData(0, 0, img.width, img.height).data;
    const bg = [pix[0], pix[1], pix[2]];
    for (const [region, fromY, toY] of [["cabeçalho da arte", 0.02, 0.16], ["parte de baixo das camisetas", 0.64, 0.86]] as const) {
      let dark = 0, samples = 0;
      for (let y = Math.floor(img.height * fromY); y < img.height * toY; y += 6) {
        for (let x = Math.floor(img.width * 0.05); x < img.width * 0.95; x += 6) {
          const off = (y * img.width + x) * 4;
          if (Math.max(Math.abs(pix[off] - bg[0]), Math.abs(pix[off + 1] - bg[1]), Math.abs(pix[off + 2] - bg[2])) > 35) dark++;
          samples++;
        }
      }
      assert.ok(dark / samples > 0.09, `Croqui ${ri + 1}: ${region} cortada (fração de contraste ${(dark / samples).toFixed(3)})`);
    }
    fs.writeFileSync(path.join(outDir, `mpto_mockup_${ri + 1}.jpg`), raw);
  }

  const mptoState = sdk.createDefaultState();
  mptoState.cliente = {
    nome_razao_social: mptoRes.cliente.nome_razao_social || "",
    cpf_cnpj: mptoRes.cliente.cpf_cnpj || "",
    telefone: mptoRes.cliente.telefone || "",
    email: mptoRes.cliente.email || "",
    endereco: mptoRes.cliente.endereco || "",
    cidade_uf_cep: mptoRes.cliente.cidade_uf_cep || "",
  };
  mptoState.producao = {
    itens: mptoRes.itens,
    prazo_entrega: mptoRes.producao.prazo_entrega || "",
    observacoes: mptoRes.producao.observacoes || "",
    imagens_referencia: mptoRes.imagens_sugeridas,
  };
  mptoState.execucao.local_data = mptoRes.execucao?.local_data || "";

  const mptoSummary = sdk.computeContractSummary(mptoState);
  assert.equal(mptoSummary.countDisplay, "99 PEÇAS");
  assert.equal(mptoSummary.totalDisplay, "R$ 5.540,10");
  assert.equal(mptoSummary.advanceDisplay, "R$ 2.770,05");
  assert.equal(mptoSummary.balanceDisplay, "R$ 2.770,05");

  const mptoBundle = await sdk.generateContractFiles(mptoState, false, false);
  assert.equal(mptoBundle.geradoPor, "navegador");
  fs.writeFileSync(
    path.join(outDir, "mpto_client.pdf"),
    Buffer.from(await mptoBundle.pdfBlob.arrayBuffer())
  );
  fs.writeFileSync(
    path.join(outDir, "mpto_client.docx"),
    Buffer.from(await mptoBundle.docxBlob.arrayBuffer())
  );
  const mptoPdfDoc = await PDFDocument.load(await mptoBundle.pdfBlob.arrayBuffer());
  assert.equal(mptoPdfDoc.getPageCount(), 1, "PDF 5 itens MPTO deve ter estritamente 1 página A4");
  assert.ok(mptoBundle.docxBlob.size > 30000, "DOCX 5 itens MPTO válido com 5 imagens");
  const mptoGenerated = await pdfjs.getDocument({ data: new Uint8Array(await mptoBundle.pdfBlob.arrayBuffer()) }).promise;
  const mptoText = (await (await mptoGenerated.getPage(1)).getTextContent()).items
    .map((it) => "str" in it ? it.str : "").join(" ");
  assert.ok(mptoText.indexOf("GRADE DE TAMANHOS POR MODELO") > mptoText.indexOf("VALOR TOTAL"), "PDF deve mostrar grade em seção independente após total");
  assert.ok(mptoText.indexOf("CROQUIS / IMAGENS") > mptoText.indexOf("GRADE DE TAMANHOS"), "Croquis devem vir após grade separada");
  assert.match(mptoText, /11M.*9G.*5GG/, "Grade MPTO completa no PDF, sem corte horizontal");
  const mptoDocXml = await (await import("jszip")).default.loadAsync(await mptoBundle.docxBlob.arrayBuffer());
  const mptoTables = ((await mptoDocXml.file("word/document.xml")!.async("string")).match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []);
  const productionTable = mptoTables.find((x) => x.includes("MODELO / TECIDO / COR / PERSONALIZAÇÃO"));
  const gradeTable = mptoTables.find((x) => x.includes("GRADE / TAMANHOS"));
  assert.ok(productionTable && gradeTable && productionTable !== gradeTable, "Word deve ter quadro de grade separado do quadro de itens");
  assert.ok(!productionTable.includes("GRADE / TAMANHOS") && gradeTable.includes("11M") && gradeTable.includes("5GG"));

  console.log("✓ TESTE 2 APROVADO: 99 peças | R$ 5.540,10 | 5 croquis completos | grade separada no PDF/DOCX!");

  console.log("\n=== TESTE 3: FICHA ALTERNATIVE Nº 3371 (duas páginas com texto posicionado) ===");
  const alternativeBytes = fs.readFileSync(path.join(webDir, "tests/fixtures/Ficha_Tecnica_ALTERNATIVE_3371.pdf"));
  const alternativeRes = await sdk.analyzeUploadedFile(
    new File([alternativeBytes], "Ficha_Tecnica_ALTERNATIVE_3371.pdf", { type: "application/pdf" }),
    false, "", (msg) => console.log("  [ALTERNATIVE]", msg)
  );
  assert.equal(alternativeRes.metodo, "navegador_local");
  assert.equal(alternativeRes.paginas.length, 2);
  assert.equal(alternativeRes.itens.length, 2, "Resumo repetido na página 2 não cria itens duplicados; linha 3 é placeholder");
  assert.deepEqual(alternativeRes.itens.map((it) => it.modelo), ["Camiseta gola polo manga curta", "Camiseta gola redonda manga curta"]);
  assert.deepEqual(alternativeRes.itens.map((it) => it.quantidade), [10, 10]);
  assert.deepEqual(alternativeRes.itens.map((it) => it.valor_unitario), ["59.90", "49.90"]);
  assert.deepEqual(alternativeRes.itens.map((it) => it.cor), ["Preto", "Preto"]);
  assert.deepEqual(alternativeRes.itens.map((it) => it.tecido), ["Malha fria PV", "Malha fria PV"]);
  for (const item of alternativeRes.itens) {
    assert.match(item.grade, /Masc \(6\): 2M · 2G · 1GG · 1un 3G/);
    assert.match(item.grade, /Baby look \(4\): 4PP/);
    assert.match(item.personalizacao, /Silk digital/i);
  }
  assert.equal(alternativeRes.cliente.nome_razao_social, "ALTERNATIVE COMÉRCIO E SERVIÇOS TECNOLÓGICOS LTDA");
  assert.equal(alternativeRes.cliente.cpf_cnpj, "33.952.032/0001-46");
  assert.equal(alternativeRes.cliente.telefone, "(62) 9163-8486");
  assert.equal(alternativeRes.cliente.endereco, "Avenida C4, nº 931, Qd. 49, Lts. 01/14, Salas 701A e 1702A, 17º Pavimento, Edifício Terra Office, Jardim América");
  assert.equal(alternativeRes.cliente.cidade_uf_cep, "Goiânia, Goiás");
  assert.equal(alternativeRes.execucao?.local_data, "Goiânia - GO, 16/10/2026");
  assert.match(alternativeRes.producao.prazo_entrega || "", /30 dias.*3371/);
  assert.deepEqual(alternativeRes.pagamento, { entrada_percentual: 100, saldo_percentual: 0 });
  assert.deepEqual(alternativeRes.avisos, ["A ficha não informa CEP. Confira ou preencha o CEP do cliente antes de enviar."]);
  assert.equal(alternativeRes.imagens_sugeridas.length, 2, "Cada modelo deve conservar seu próprio croqui completo");
  assert.notEqual(alternativeRes.imagens_sugeridas[0].data_url, alternativeRes.imagens_sugeridas[1].data_url, "Polo e gola redonda devem conservar artes distintas");
  for (let i = 0; i < 2; i++) {
    const img = new NapiImage();
    img.src = Buffer.from(alternativeRes.imagens_sugeridas[i].data_url.split(",")[1], "base64");
    await img.decode();
    assert.ok(img.width >= 1300 && img.height >= 1300, `Croqui ALTERNATIVE ${i + 1} truncado: ${img.width}×${img.height}`);
    fs.writeFileSync(path.join(outDir, `alternative_mockup_${i + 1}.jpg`), Buffer.from(alternativeRes.imagens_sugeridas[i].data_url.split(",")[1], "base64"));
  }
  const alternativeState = sdk.applyAnalysisToState(sdk.createDefaultState(), alternativeRes);
  const alternativeSummary = sdk.computeContractSummary(alternativeState);
  assert.equal(alternativeSummary.countDisplay, "20 PEÇAS");
  assert.equal(alternativeSummary.totalDisplay, "R$ 1.098,00");
  assert.equal(alternativeSummary.advanceDisplay, "R$ 1.098,00");
  assert.equal(alternativeSummary.balanceDisplay, "R$ 0,00");
  const alternativeBundle = await sdk.generateContractFiles(alternativeState, false, false);
  const alternativePdf = await PDFDocument.load(await alternativeBundle.pdfBlob.arrayBuffer());
  assert.ok(alternativePdf.getPageCount() >= 1, "PDF ALTERNATIVE deve ser válido");
  assert.ok(alternativeBundle.docxBlob.size > 30000, "DOCX ALTERNATIVE com dois croquis");
  const alternativeDocx = await (await import("jszip")).default.loadAsync(await alternativeBundle.docxBlob.arrayBuffer());
  const alternativeXml = await alternativeDocx.file("word/document.xml")!.async("string");
  assert.ok((alternativeXml.match(/<w:drawing>/g) || []).length >= 4, "DOCX deve conter os dois croquis, logo e assinatura");
  // Pagamento ilegível/divergente não pode assumir o padrão 50/50 ao aplicar no editor.
  const { parseNativeFicha } = await import("../src/utils/browserNativeFicha");
  const nativePdf = await pdfjs.getDocument({ data: new Uint8Array(alternativeBytes) }).promise;
  const nativePages = [];
  for (let pi = 1; pi <= nativePdf.numPages; pi++) {
    const pg = await nativePdf.getPage(pi);
    const size = pg.getViewport({ scale: 1 });
    const spans = (await pg.getTextContent()).items.filter((it) => "str" in it && "transform" in it && it.str.trim())
      .map((it) => {
        if (!("str" in it) || !("transform" in it)) throw new Error("Unexpected text span");
        return { text: it.str.trim(), x: it.transform[4], y: size.height - it.transform[5], width: it.width };
      });
    nativePages.push({ width: size.width, height: size.height, spans });
  }
  const wrongEntry = nativePages[0].spans.find((s) => s.text === "1.098,00" && s.x > 530);
  assert.ok(wrongEntry);
  wrongEntry.text = "100,00";
  const uncertain = parseNativeFicha("divergent.pdf", nativePages, alternativeRes.paginas, alternativeRes.imagens_sugeridas.map((r) => r.data_url));
  assert.ok(uncertain);
  assert.equal(uncertain.pagamento.entrada_percentual, null);
  assert.equal(uncertain.pagamento.saldo_percentual, null);
  assert.match(uncertain.avisos?.join(" ") || "", /não foram reconciliados/);
  const uncertainState = sdk.applyAnalysisToState(sdk.createDefaultState(), uncertain);
  assert.equal(uncertainState.pagamento.entrada_percentual, null);
  assert.equal(sdk.computeContractSummary(uncertainState).advanceDisplay, "");

  // Variação rara da mesma ficha: cinco linhas numeradas, resumo continuado na pág. 2,
  // porém apenas dois croquis/grades. Mantém os cinco preços sem associar a arte errada.
  const fivePages = nativePages.map((pg) => ({ ...pg, spans: pg.spans.map((s) => ({ ...s })) }));
  const addRow = (pg: typeof fivePages[number], y: number, n: number, qty: number) => {
    pg.spans.push(
      { text: String(n), x: 28.9, y, width: 4 },
      { text: `MODELO EXTRA ${n}`, x: 41.8, y, width: 92 },
      { text: "39,90", x: 328.8, y, width: 18 },
      { text: String(qty), x: 368, y, width: 10 },
      { text: `R$ ${(qty * 39.9).toFixed(2).replace(".", ",")}`, x: 411, y, width: 40 },
    );
  };
  for (const pg of fivePages) pg.spans = pg.spans.filter((s) => !(s.x < 470 && s.y > 259 && s.y < 268));
  addRow(fivePages[0], 262.5, 3, 3);
  addRow(fivePages[1], 262.5, 4, 4);
  addRow(fivePages[1], 280, 5, 5);
  const fiveNative = parseNativeFicha("cinco-modelos.pdf", fivePages, alternativeRes.paginas, alternativeRes.imagens_sugeridas.map((r) => r.data_url));
  assert.ok(fiveNative);
  assert.deepEqual(fiveNative.itens.map((it) => it.numero), ["01", "02", "03", "04", "05"]);
  assert.deepEqual(fiveNative.itens.map((it) => it.quantidade), [10, 10, 3, 4, 5]);
  assert.deepEqual(fiveNative.itens.map((it) => it.valor_unitario), ["59.90", "49.90", "39.90", "39.90", "39.90"]);
  assert.ok(fiveNative.itens.every((it) => !it.grade), "Não atribuir grade repetida/ambígua a cinco modelos");
  assert.equal(fiveNative.imagens_sugeridas.length, 2, "Conservar artes mesmo sem associação segura");
  assert.match(fiveNative.avisos?.join(" ") || "", /sem associação inequívoca/);
  console.log("✓ TESTE 3 APROVADO: 2 modelos, 20 peças, R$ 1.098,00, entrada 100%, 2 croquis completos; pagamento incerto sinalizado.\n");

  // Regressão multipágina: 12 variações/12 croquis, sem limite artificial de 6 imagens.
  console.log("\n=== TESTE 4: 12 itens / 12 croquis — paginação automática PDF + DOCX ===");
  const extendedState = sdk.createDefaultState();
  extendedState.producao.itens = Array.from({ length: 12 }, (_, i) => ({
    ...mptoRes.itens[i % 5],
    id: `extra-${i}`,
    numero: String(i + 1).padStart(2, "0"),
  }));
  extendedState.producao.imagens_referencia = Array.from({ length: 12 }, (_, i) => ({
    ...mptoRes.imagens_sugeridas[i % 5],
    id: `extra-ref-${i}`,
    titulo: `Ref. ${String(i + 1).padStart(2, "0")} — Camiseta`,
  }));
  const extendedBundle = await sdk.generateContractFiles(extendedState, false, false);
  const extendedPdfBytes = await extendedBundle.pdfBlob.arrayBuffer();
  const extendedPdf = await PDFDocument.load(extendedPdfBytes);
  assert.ok(extendedPdf.getPageCount() >= 2, "Pedido de 12 itens/12 croquis precisa paginar, nunca sobrepor textos ou perder croquis");
  assert.ok(extendedPdf.getPages().every((pg) => Math.abs(pg.getWidth() - 595.28) < 0.1), "Todas as páginas do PDF A4");
  const zipModule = await import("jszip");
  const docxZip = await zipModule.default.loadAsync(await extendedBundle.docxBlob.arrayBuffer());
  const mediaCount = Object.keys(docxZip.files).filter((n) => /^word\/media\//.test(n) && !n.endsWith("/")).length;
  const documentXml = await docxZip.file("word/document.xml")!.async("string");
  const drawingCount = (documentXml.match(/<w:drawing>/g) || []).length;
  assert.ok(mediaCount >= 7, `DOCX deve conter os 5 croquis únicos + logo + assinatura; contém ${mediaCount}`);
  assert.ok(drawingCount >= 14, `DOCX deve inserir os 12 croquis + logo + assinatura, só há ${drawingCount} desenhos`);
  fs.writeFileSync(path.join(outDir, "multi_12_items.pdf"), Buffer.from(extendedPdfBytes));
  fs.writeFileSync(path.join(outDir, "multi_12_items.docx"), Buffer.from(await extendedBundle.docxBlob.arrayBuffer()));
  console.log(`✓ TESTE 4 APROVADO: ${extendedPdf.getPageCount()} páginas A4 PDF | ${drawingCount} desenhos no DOCX | 12/12 croquis!`);

  console.log("\n=== TESTE 5: cinco modelos com grades atípicas/multilinha e ZIP ===");
  const unusualState = sdk.applyAnalysisToState(sdk.createDefaultState(), mptoRes);
  unusualState.producao.itens = unusualState.producao.itens.map((item, i) => ({
    ...item,
    grade: `${item.grade}\nInfantil / juvenil ${i + 1}: 1un 2a · 2un 4a · 3un 6a · 4un 8a · 5un 10a · 6un 12a · 7un 14a\nTamanhos especiais: 1un 3G · 1un 4G · 1un 5G · 1un 6G`,
  }));
  const unusualBundle = await sdk.generateContractFiles(unusualState, false, false);
  const unusualDoc = await pdfjs.getDocument({ data: new Uint8Array(await unusualBundle.pdfBlob.arrayBuffer()) }).promise;
  const unusualTexts: string[] = [];
  for (let n = 1; n <= unusualDoc.numPages; n++) {
    unusualTexts.push((await (await unusualDoc.getPage(n)).getTextContent()).items.map((it) => "str" in it ? it.str : "").join(" "));
  }
  const unusualText = unusualTexts.join(" ");
  assert.equal((unusualText.match(/GRADE DE TAMANHOS POR MODELO/g) || []).length, 1);
  assert.equal((unusualText.match(/Infantil \/ juvenil/g) || []).length, 5, "Todas as 5 grades completas devem constar no PDF");
  assert.equal((unusualText.match(/Tamanhos especiais/g) || []).length, 5);
  assert.match(unusualText, /1un 6G/, "Tamanhos especiais não devem ser truncados");
  assert.match(unusualTexts.at(-1) || "", /Assinatura do\(a\) Contratante/, "Assinaturas permanecem no final mesmo com várias páginas");
  const unusualDocx = await zipModule.default.loadAsync(await unusualBundle.docxBlob.arrayBuffer());
  const unusualXml = await unusualDocx.file("word/document.xml")!.async("string");
  const footerXml = await unusualDocx.file("word/footer1.xml")!.async("string");
  assert.match(footerXml, /<w:instrText[^>]*>PAGE<\/w:instrText>/);
  assert.match(footerXml, /<w:instrText[^>]*>NUMPAGES<\/w:instrText>/);
  assert.equal((unusualXml.match(/Infantil \/ juvenil/g) || []).length, 5);
  assert.equal((unusualXml.match(/Tamanhos especiais/g) || []).length, 5);
  const unusualZip = await zipModule.default.loadAsync(await unusualBundle.zipBlob.arrayBuffer());
  assert.ok(unusualZip.file(`${unusualBundle.nomeBase}.pdf`) && unusualZip.file(`${unusualBundle.nomeBase}.docx`), "ZIP inclui PDF e Word completos");
  fs.writeFileSync(path.join(outDir, "unusual_5_items.pdf"), Buffer.from(await unusualBundle.pdfBlob.arrayBuffer()));
  console.log(`✓ TESTE 5 APROVADO: 5 grades atípicas completas em ${unusualDoc.numPages} página(s), PDF/DOCX/ZIP.`);

  // Regressão de transbordo: uma ficha grande o bastante para NÃO caber em uma
  // folha. O contrato tem de continuar nas folhas seguintes com tudo que a ficha
  // tem — nada de texto desenhado fora da página ou conteúdo perdido.
  console.log("\n=== TESTE 6: ficha grande (8 itens, grades longas, 8 croquis) — transbordo para as folhas seguintes ===");
  const bigState = sdk.applyAnalysisToState(sdk.createDefaultState(), mptoRes);
  bigState.producao.itens = Array.from({ length: 8 }, (_, i) => ({
    ...mptoRes.itens[i % 5],
    id: `grande-${i}`,
    numero: String(i + 1).padStart(2, "0"),
    modelo: `Camiseta gola polo manga curta — conjunto ${i + 1}`,
    grade: Array.from({ length: 12 }, (_, c) =>
      `Cor ${String.fromCharCode(65 + c)} - Masc (9): 1PP · 2P · 3M · 2G · 1GG`).join("\n"),
    quantidade: 108,
    valor_unitario: "57.90",
  }));
  bigState.producao.imagens_referencia = Array.from({ length: 8 }, (_, i) => ({
    ...mptoRes.imagens_sugeridas[i % 5],
    id: `grande-ref-${i}`,
    titulo: `0${i + 1} · Conjunto ${i + 1} (108 un.)`,
  }));
  bigState.pagamento.entrada_percentual = null;
  bigState.pagamento.saldo_percentual = null;
  bigState.pagamento.entrada_valor = "6604.20";
  bigState.pagamento.saldo_valor = "6720.00";

  const bigBundle = await sdk.generateContractFiles(bigState, false, false);
  // pdfjs transfere o ArrayBuffer para o worker: grave o arquivo ANTES de ler.
  const bigBytes = new Uint8Array(await bigBundle.pdfBlob.arrayBuffer());
  fs.writeFileSync(path.join(outDir, "grande_8_itens.pdf"), Buffer.from(bigBytes));
  const bigDoc = await pdfjs.getDocument({ data: bigBytes }).promise;
  const bigPages: string[] = [];
  const foraDaFolha: string[] = [];
  for (let n = 1; n <= bigDoc.numPages; n++) {
    const pg = await bigDoc.getPage(n);
    const itensTexto = (await pg.getTextContent()).items.filter((it) => "str" in it && String(it.str).trim());
    bigPages.push(itensTexto.map((it) => String((it as { str: string }).str)).join(" "));
    // pdf-lib usa origem no canto inferior esquerdo: texto com y < 20 (rodapé)
    // ou y > 822 (acima da margem) foi desenhado fora da área útil da folha.
    for (const it of itensTexto) {
      const str = String((it as { str: string }).str);
      // O próprio rodapé vive abaixo da linha de 28 pt: não é conteúdo perdido.
      if (/^\d+ \/ \d+$/.test(str) || str.startsWith("VOOALTO UNIFORMES · Contrato")) continue;
      const transform = (it as { transform: number[] }).transform;
      const x = transform[4], yy = transform[5];
      if (yy < 30 || yy > 828 || x < 5 || x > 590) foraDaFolha.push(`fl.${n} (${x.toFixed(0)},${yy.toFixed(0)}) ${str.slice(0, 40)}`);
    }
  }
  const bigText = bigPages.join(" ");
  assert.ok(bigDoc.numPages >= 3, `Ficha de 8 itens × 12 cores precisa de várias folhas (saiu com ${bigDoc.numPages})`);
  assert.equal(foraDaFolha.length, 0, `Nenhum texto pode sair da área útil da folha: ${foraDaFolha.slice(0, 6).join(" | ")}`);
  for (let i = 1; i <= 8; i++) {
    assert.ok(bigText.includes(`conjunto ${i}`), `Item 0${i} do pedido grande sumiu do contrato`);
  }
  for (const letra of "ABCDEFGHIJKL") {
    assert.equal((bigText.match(new RegExp(`Cor ${letra} - Masc`, "g")) || []).length, 8, `Cor ${letra} de cada um dos 8 itens`);
  }
  // pdfSafe troca travessão por hífen na hora de desenhar o PDF.
  // cada modelo aparece 2x: no quadro de itens e no quadro de grades
  assert.equal((bigText.match(/Camiseta gola polo manga curta - conjunto/g) || []).length, 16, "Os 8 modelos aparecem no contrato (itens + grades)");
  assert.equal((bigText.match(/GRADE DE TAMANHOS POR MODELO/g) || []).length, 1, "Quadro de grades tem um único título, mesmo paginado");
  assert.equal((bigText.match(/CONTINUAÇÃO/g) || []).length, bigDoc.numPages - 1, "Toda folha extra se identifica como continuação");
  assert.equal((bigText.match(/3\. CONDIÇÕES DE PAGAMENTO/g) || []).length, 1);
  assert.match(bigPages.at(-1) || "", /Assinatura do\(a\) Contratante/, "Fechamento (pagamento + assinaturas) termina na última folha");
  assert.ok(bigText.includes("R$ 6.604,20") && bigText.includes("R$ 6.720,00"), "Entrada e saldo saem como moeda (R$), não como número solto");
  assert.ok(!/\b6604\.20\b|\b6720\.00\b/.test(bigText), "Nenhum valor cru aparece no contrato");
  assert.equal((bigText.match(/TOTAL DE PEÇAS:/g) || []).length, 1);
  assert.match(bigText, /864 PEÇAS/, "864 peças do pedido grande fecham no total");
  console.log(`✓ TESTE 6 APROVADO: ${bigDoc.numPages} folhas, 8 itens + grades de 12 cores completos, nada fora da área útil.`);

  // ── TESTE 7 ─────────────────────────────────────────────────────────────
  // O autosave engolia o erro de cota do localStorage. Com alguns croquis de
  // celular o contrato digitado parava de ser gravado SEM AVISO e o F5
  // devolvia tudo em branco. A nova camada tem de: guardar o texto quando não
  // couber a imagem, não riscar o estado em memória e falar a verdade.
  console.log("\n=== TESTE 7: autosave com cota estourada não perde o contrato ===");
  const { salvarEstado, estadoSemCroquis } = await import("../src/utils/armazenamento.js");

  function storageFake(limiteBytes: number) {
    const mapa = new Map<string, string>();
    let usado = 0;
    return {
      mapa,
      getItem: (k: string) => mapa.get(k) ?? null,
      setItem: (k: string, v: string) => {
        const novo = usado - (mapa.get(k)?.length || 0) + v.length;
        if (novo > limiteBytes) {
          const err = new Error("quota") as Error & { name: string; code: number };
          err.name = "QuotaExceededError";
          err.code = 22;
          throw err;
        }
        usado = novo;
        mapa.set(k, v);
      },
    };
  }

  const baseState = sdk.createDefaultState();
  baseState.cliente.nome_razao_social = "PREFEITURA DE APARECIDA DE GOIÂNIA";
  baseState.producao.itens[0] = {
    ...baseState.producao.itens[0],
    modelo: "CAMISETA GOLA V MASC",
    quantidade: 243,
    valor_unitario: "54,80",
  };
  const croqueGrande = "data:image/jpeg;base64," + "A".repeat(2_000_000);
  const stateCheio = {
    ...baseState,
    producao: {
      ...baseState.producao,
      imagens_referencia: Array.from({ length: 4 }, (_, i) => ({
        id: `img-${i}`,
        titulo: `Frente ${i + 1}`,
        data_url: croqueGrande,
      })),
    },
  };

  // (a) cabe tudo → salva completo
  const folgadao = storageFake(50_000_000);
  const r1 = salvarEstado("vooalto_contrato_state_v2", stateCheio, folgadao);
  assert.equal(r1.ok, true, "com espaço de sobra o salvamento tem de ser completo");
  assert.equal(r1.nivel, "completo");
  assert.match(folgadao.getItem("vooalto_contrato_state_v2") || "", /data:image\/jpeg/);

  // (b) 5 MB de cota para ~8 MB de imagem → salva sem os croquis
  const apertado = storageFake(5 * 1024 * 1024);
  const r2 = salvarEstado("vooalto_contrato_state_v2", stateCheio, apertado);
  assert.equal(r2.ok, false, "não coube: tem de reportar, não fingir que salvou");
  assert.equal(r2.motivo, "quota");
  assert.equal(r2.nivel, "sem_croquis");
  const gravado = apertado.getItem("vooalto_contrato_state_v2") || "";
  assert.ok(gravado.length > 0, "o rascunho tem de existir, ainda sem imagens");
  assert.ok(!gravado.includes("data:image"), "as imagens não cabidas não podem ser gravadas");
  assert.match(gravado, /PREFEITURA DE APARECIDA DE GOI\u00c2NIA|PREFEITURA DE APARECIDA DE GOIÂNIA/);
  assert.match(gravado, /CAMISETA GOLA V MASC/);
  assert.match(gravado, /243/);
  assert.match(r2.mensagem, /SEM as 4 imagem/, "o aviso diz quantas imagens ficaram de fora");

  // (c) o estado em memória não pode ser mutilado pelo salvamento
  assert.equal(stateCheio.producao.imagens_referencia[0].data_url.length, croqueGrande.length,
    "salvar sem imagem não pode apagar a imagem da tela");
  assert.deepEqual(
    estadoSemCroquis(stateCheio).producao.imagens_referencia[0].data_url,
    "",
    "estadoSemCroquis zera só o base64"
  );
  assert.equal(estadoSemCroquis(stateCheio).producao.imagens_referencia[0].titulo, "Frente 1");

  // (d) nem o texto coube → diz que nada foi guardado
  const semNada = storageFake(200);
  const r3 = salvarEstado("k", stateCheio, semNada);
  assert.equal(r3.ok, false);
  assert.match(r3.mensagem, /Nada foi guardado/);

  // (e) navegador sem localStorage (modo privado)
  const r4 = salvarEstado("k", stateCheio, null);
  assert.equal(r4.motivo, "indisponivel");
  assert.match(r4.mensagem, /Baixe o contrato/);

  // (f) regressão: a gravação não pode voltar a viver num catch silencioso
  const appSrc = fs.readFileSync(path.join(repoRoot, "web/src/App.tsx"), "utf8");
  assert.match(appSrc, /salvarEstado\(STORAGE_STATE_KEY/, "o autosave tem de usar a camada de armazenamento");
  assert.ok(!/ignore quota if large images/.test(appSrc), "o catch silencioso voltou");

  console.log("✓ TESTE 7 APROVADO: cota estourada salva o texto, avisa o que ficou de fora e não mexe na tela.");

  // Verificação opcional com uma ficha REAL fora do repositório (não é teste:
  // serve para ver se o contrato do cliente cabe em 1 folha ou passa para as
  // seguintes com tudo que a ficha tem).  FICHA=/caminho.pdf npm test
  if (process.env.FICHA) {
    console.log(`\n=== FICHA REAL (${path.basename(process.env.FICHA)}): análise → contrato ===`);
    const fbytes = fs.readFileSync(process.env.FICHA);
    const ffile = new File([fbytes], path.basename(process.env.FICHA), { type: "application/pdf" });
    const fres = await sdk.analyzeUploadedFile(ffile, false, "", (m) => console.log("  [ficha]", m));
    console.log(
      JSON.stringify(
        {
          itens: fres.itens.map((i) => ({
            n: i.numero,
            modelo: i.modelo,
            cor: i.cor,
            qtd: i.quantidade,
            unit: i.valor_unitario,
            linhasGrade: i.grade ? i.grade.split("\n").length : 0,
          })),
          refs: fres.imagens_sugeridas.length,
          avisos: fres.avisos,
        },
        null,
        2
      )
    );
    const fstate = sdk.applyAnalysisToState(sdk.createDefaultState(), fres);
    const fsum = sdk.computeContractSummary(fstate);
    console.log({ countDisplay: fsum.countDisplay, totalDisplay: fsum.totalDisplay, advance: fsum.advanceDisplay, saldo: fsum.balanceDisplay });
    const fbundle = await sdk.generateContractFiles(fstate, false, false);
    const fpdf = new Uint8Array(await fbundle.pdfBlob.arrayBuffer());
    fs.writeFileSync("/tmp/contrato_ficha_real.pdf", Buffer.from(fpdf));
    const fdoc = await pdfjs.getDocument({ data: fpdf }).promise;
    console.log(`\nCONTRATO: ${fdoc.numPages} folha(s) | PDF ${(fpdf.length / 1024).toFixed(0)} KB | DOCX ${(fbundle.docxBlob.size / 1024).toFixed(0)} KB`);
    for (let n = 1; n <= fdoc.numPages; n++) {
      const pg = await fdoc.getPage(n);
      const parts = (await pg.getTextContent()).items.map((it) => ("str" in it ? it.str : "")).filter((s) => s.trim());
      console.log(`\n--- folha ${n} (${parts.length} trechos) ---\n${parts.join(" ").slice(0, 1400)}`);
    }
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("FALHA E2E:", err);
  process.exit(1);
});
