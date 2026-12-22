import type { Side } from "./scoring";

/** Atalhos de teclado do placar (versão de computador). Só lógica pura: o React fica no App. */

export type ScoreAction =
  | { type: "point"; side: Side; delta: 1 | -1 }
  | { type: "undo" }
  | { type: "finish" }
  | { type: "swap" }
  | { type: "fullscreen" }
  | { type: "help" }
  | { type: "close" };

export interface KeyLike {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

/** Traduz uma tecla em ação do placar; null se a tecla não é um atalho. */
export function scoreAction(e: KeyLike): ScoreAction | null {
  if (e.altKey) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (key === "z") return { type: "undo" }; // com ou sem Ctrl/Cmd
  if (e.ctrlKey || e.metaKey) return null;
  switch (key) {
    case "ArrowLeft":
      return { type: "point", side: "A", delta: e.shiftKey ? -1 : 1 };
    case "ArrowRight":
      return { type: "point", side: "B", delta: e.shiftKey ? -1 : 1 };
    case " ":
      return { type: "finish" };
    case "i":
      return { type: "swap" };
    case "f":
      return { type: "fullscreen" };
    case "?":
      return { type: "help" };
    case "Escape":
      return { type: "close" };
    default:
      return null;
  }
}

/** Elementos em que digitar (ou apertar espaço/setas) não pode virar atalho. */
export function isTypingTarget(
  el: { tagName?: string; isContentEditable?: boolean } | null,
): boolean {
  if (!el?.tagName) return false;
  const tag = el.tagName.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

/** Elementos em que Espaço/Enter já "clicam" (botão, link): não roubamos a tecla. */
export function isActivatable(el: { tagName?: string } | null): boolean {
  const tag = el?.tagName?.toUpperCase();
  return tag === "BUTTON" || tag === "A" || tag === "SUMMARY";
}

export interface PointLogEntry {
  matchId: string;
  side: Side;
}

const MAX_LOG = 200;

/** Registra um ponto (ou a retirada de um) para o "desfazer" do teclado. */
export function logPoint(
  log: readonly PointLogEntry[],
  matchId: string,
  side: Side,
  delta: number,
): PointLogEntry[] {
  if (delta > 0) return [...log, { matchId, side }].slice(-MAX_LOG);
  // ponto tirado à mão: some da lista (o mais recente daquele lado), para o Z não tirar de novo
  const i = log.map((e) => `${e.matchId}${e.side}`).lastIndexOf(`${matchId}${side}`);
  return i < 0 ? [...log] : [...log.slice(0, i), ...log.slice(i + 1)];
}

/**
 * Próximo ponto a desfazer: o último registrado cujo jogo ainda está em aberto.
 * Devolve a entrada e a lista já sem ela (e sem entradas de jogos encerrados).
 */
export function popUndo(
  log: readonly PointLogEntry[],
  isOpen: (matchId: string) => boolean,
): { entry: PointLogEntry | null; log: PointLogEntry[] } {
  const rest = log.filter((e) => isOpen(e.matchId));
  const entry = rest[rest.length - 1] ?? null;
  return { entry, log: entry ? rest.slice(0, -1) : rest };
}
