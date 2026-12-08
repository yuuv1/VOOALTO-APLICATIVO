/**
 * Probe: roda o pipeline de leitura do contrato sobre uma Ficha Técnica real qualquer
 * e imprime o resultado bruto (sem asserts). Uso:
 *   npx tsx scripts/probe_ficha.ts <caminho.pdf>
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, Image as NapiImage, ImageData as NapiImageData, Path2D, DOMMatrix } from "@napi-rs/canvas";
// IMPORTANTE: carregar tesseract.js ANTES de globalThis.document existir faz o
// resolvePaths interno escolher o caminho Node (senão ele trata tudo como browser).
import * as _tesseract from "tesseract.js";
void _tesseract;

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
  return c as unknown as HTMLCanvasElement & { toDataURL: (mime?: string, quality?: number) => string };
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
    if (tag === "canvas") return makeSafeCanvas(16, 16);
    return {};
  },
};

const raf = (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 0);
const caf = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
(globalThis as Record<string, unknown>).requestAnimationFrame = raf;
(globalThis as Record<string, unknown>).cancelAnimationFrame = caf;
(globalThis as Record<string, unknown>).window = {
  location: { protocol: "http:", href: "http://offline.local/index.html" },
  atob: (b64: string) => Buffer.from(b64, "base64").toString("binary"),
  requestAnimationFrame: raf,
  cancelAnimationFrame: caf,
};

async function main() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDir = path.resolve(__dirname, "..");
  const target = process.argv[2];
  if (!target) throw new Error("informe o PDF");

  globalThis.fetch = async (input: RequestInfo | URL) => {
    const u = String(input);
    if (u.includes("por.traineddata.gz")) {
      const buf = fs.readFileSync(path.join(webDir, "public/ocr/por.traineddata.gz"));
      return new Response(buf, { status: 200 });
    }
    throw new Error(`Offline probe blocked external fetch: ${u}`);
  };

  const sdk = await import("../src/sdk.js");
  if (process.env.FICHA_DEBUG) {
    const tpl = await import("../src/utils/fichaTemplate.js");
    tpl.setTemplateTrace((label, detail) => console.log(`    [${label}] ${JSON.stringify(detail)}`));
    if (process.env.FICHA_DUMP) {
      fs.mkdirSync("/tmp/ficha_dump", { recursive: true });
      tpl.setTemplateDump((name, dataUrl) => {
        fs.writeFileSync(`/tmp/ficha_dump/${name}.png`, Buffer.from(dataUrl.split(",")[1] || "", "base64"));
      });
    }
  }
  const bytes = fs.readFileSync(target);
  const file = new File([bytes], path.basename(target), { type: "application/pdf" });
  const t0 = Date.now();
  const res = await sdk.analyzeUploadedFile(file, false, "", (m) => console.log("  [progress]", m));
  console.log(`\n==== ${(Date.now() - t0) / 1000}s ====`);
  console.log(JSON.stringify({
    metodo: res.metodo,
    arquivo: res.arquivo,
    cliente: res.cliente,
    pagamento: res.pagamento,
    producao: res.producao,
    execucao: res.execucao,
    itens: res.itens,
    refs: res.imagens_sugeridas.map((r) => r.titulo),
    avisos: res.avisos,
  }, null, 2));

  const state = sdk.applyAnalysisToState(sdk.createDefaultState(), res);
  const sum = sdk.computeContractSummary(state);
  console.log("\n==== RESUMO DO CONTRATO ====");
  console.log(JSON.stringify({
    countDisplay: sum.countDisplay,
    totalDisplay: sum.totalDisplay,
    advanceLabel: sum.advanceLabel,
    advanceDisplay: sum.advanceDisplay,
    balanceLabel: sum.balanceLabel,
    balanceDisplay: sum.balanceDisplay,
    rows: sum.rows.map((r) => ({ n: r.numero, modelo: r.modelo, detalhes: r.detalhes, grade: r.grade, qtd: r.quantidade, unit: r.unitario, sub: r.subtotal })),
  }, null, 2));

  if (process.env.PROBE_DUMP_OCR) {
    fs.mkdirSync("/tmp/probe_ocr", { recursive: true });
    for (let i = 0; i < res.paginas.length; i++) {
      const p = res.paginas[i];
      fs.writeFileSync(`/tmp/probe_ocr/pag${i + 1}.jpg`, Buffer.from(p.data_url.split(",")[1] || "", "base64"));
    }
  }
  if (process.env.PROBE_DUMP_REFS) {
    fs.mkdirSync("/tmp/probe_refs", { recursive: true });
    res.imagens_sugeridas.forEach((r, i) => {
      fs.writeFileSync(`/tmp/probe_refs/ref${i + 1}.jpg`, Buffer.from(r.data_url.split(",")[1] || "", "base64"));
    });
  }
}

main().then(
  () => {
    // os workers do tesseract/PDF.js seguram o event loop; saímos na mão.
    setTimeout(() => process.exit(0), 500).unref();
  },
  (e) => {
    console.error(e);
    process.exit(1);
  }
);
