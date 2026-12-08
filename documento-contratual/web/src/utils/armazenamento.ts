/**
 * armazenamento.ts — salvar o contrato no navegador sem mentir para o usuário.
 *
 * O estado do contrato guarda os croquis como `data_url` (base64). Uma foto de
 * celular passa fácil de 2 MB e o `localStorage` do navegador tem ~5 MB por
 * origem — e essa cota é COMPARTIDA com as chaves `vooalto_*` do shell (mesmo
 * https://…supabase.co). Antes a gravação inteira vivia dentro de um `catch` que só
 * tinha um comentário "ignore quota": quando estourava, o `setItem` não
 * gravava nada, não sobrava aviso nenhum, e o contrato inteiro voltava do nada
 * no próximo F5. Perder croqui é ruim; perder o texto digitado por trás dele é
 * pior.
 *
 * Regras desta camada:
 *   1. tenta guardar tudo;
 *   2. se a cota estourar, guarda o contrato SEM as imagens dos croquis — o
 *      texto (itens, valores, condições) continua protegido;
 *   3. nunca lança exceção: devolve um resultado que a tela sabe mostrar.
 *
 * O estado em memória nunca é modificado: o que perde imagem é só a cópia
 * gravada no disco.
 */
import type { ContratoState } from "../types";

export type NivelSalvacao = "completo" | "sem_croquis";

export type ResultadoSalvacao = {
  /** `false` não quer dizer "não salvou nada": veja `nivel`. */
  ok: boolean;
  motivo?: "quota" | "indisponivel" | "erro";
  mensagem: string;
  nivel?: NivelSalvacao;
  bytes?: number;
};

interface StorageMinimo {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
  removeItem?(chave: string): void;
}

function storageDisponivel(): StorageMinimo | null {
  try {
    const s = globalThis.localStorage as unknown as StorageMinimo | undefined;
    return s && typeof s.setItem === "function" ? s : null;
  } catch {
    // janelas em modo privado / file:// restrito lançam só de tocar no objeto
    return null;
  }
}

function erroDeCota(err: unknown): boolean {
  const nome = String((err as { name?: string })?.name || "");
  const codigo = Number((err as { code?: number })?.code || 0);
  return (
    nome === "QuotaExceededError" ||
    nome === "NS_ERROR_DOM_QUOTA_REACHED" ||
    nome === "SVError" ||
    codigo === 22 ||
    codigo === 1014
  );
}

/** Cópia do estado sem os base64 dos croquis (títulos e nomes de arquivo ficam). */
export function estadoSemCroquis(estado: ContratoState): ContratoState {
  const imagens = (estado.producao?.imagens_referencia || []).map((im) => ({
    ...im,
    data_url: "",
  }));
  return { ...estado, producao: { ...estado.producao, imagens_referencia: imagens } };
}

/**
 * Grava o estado. `null` como storage (modo privado, file:// travado) não é
 * erro de programação: devolve `indisponivel` para a tela explicar.
 */
export function salvarEstado(
  chave: string,
  estado: ContratoState,
  storage?: StorageMinimo | null
): ResultadoSalvacao {
  const alvo = storage === undefined ? storageDisponivel() : storage;
  if (!alvo) {
    return {
      ok: false,
      motivo: "indisponivel",
      mensagem:
        "Este navegador não permite guardar o rascunho (modo privado ou armazenamento bloqueado). " +
        "Baixe o contrato para não perder o que foi digitado.",
    };
  }

  try {
    const texto = JSON.stringify(estado);
    alvo.setItem(chave, texto);
    return { ok: true, nivel: "completo", bytes: texto.length, mensagem: "" };
  } catch (err) {
    if (!erroDeCota(err)) {
      return {
        ok: false,
        motivo: "erro",
        mensagem: "Não foi possível guardar o rascunho neste navegador. Baixe o contrato gerado.",
      };
    }
  }

  // Estourou a cota: o texto vale mais que as imagens.
  try {
    const leve = estadoSemCroquis(estado);
    const texto = JSON.stringify(leve);
    alvo.setItem(chave, texto);
    const quantos = estado.producao?.imagens_referencia?.length || 0;
    return {
      ok: false,
      motivo: "quota",
      mensagem:
        `O armazenamento do navegador está cheio: o rascunho foi salvo SEM as ${quantos} imagem(ns) do croqui. ` +
        "Os dados digitados estão protegidos, mas as imagens somem se você fechar a página. " +
        "Baixe o contrato (ou anexe as imagens de novo depois).",
      nivel: "sem_croquis",
      bytes: texto.length,
    };
  } catch {
    return {
      ok: false,
      motivo: "quota",
      mensagem:
        "O armazenamento do navegador está cheio e nem o texto do contrato coube. " +
        "Nada foi guardado: baixe o contrato antes de fechar a página.",
    };
  }
}

/** Quantos bytes o estado ocuparia se gravado agora. */
export function bytesDoEstado(estado: ContratoState): number {
  try {
    return JSON.stringify(estado).length;
  } catch {
    return 0;
  }
}

/** Remove o rascunho (usado depois de baixar/fechar um contrato). */
export function apagarEstado(chave: string): void {
  try {
    storageDisponivel()?.removeItem?.(chave);
  } catch {
    /* sem storage, nada a limpar */
  }
}
