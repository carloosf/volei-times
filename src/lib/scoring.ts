import type { Match } from "./schedule";

/** Operações puras sobre os jogos, usadas pelos botões, pelo teclado e pela tela cheia. */

export type Side = "A" | "B";

const patch = (matches: readonly Match[], id: string, p: Partial<Match>): Match[] =>
  matches.map((m) => (m.id === id ? { ...m, ...p } : m));

/** Soma (ou tira, com delta negativo) pontos de um lado; nunca fica abaixo de zero. */
export function addPoint(
  matches: readonly Match[],
  id: string,
  side: Side,
  delta: number,
): Match[] {
  const m = matches.find((x) => x.id === id);
  if (!m) return [...matches];
  const key = side === "A" ? "scoreA" : "scoreB";
  return patch(matches, id, { [key]: Math.max(0, (m[key] ?? 0) + delta) });
}

/** Inverte os lados do jogo, levando os pontos junto. */
export function swapSides(matches: readonly Match[], id: string): Match[] {
  const m = matches.find((x) => x.id === id);
  if (!m) return [...matches];
  return patch(matches, id, { a: m.b, b: m.a, scoreA: m.scoreB, scoreB: m.scoreA });
}

/** Encerra o jogo pelo placar; empate não encerra (devolve null). */
export function finishMatch(matches: readonly Match[], id: string): Match[] | null {
  const m = matches.find((x) => x.id === id);
  if (!m) return null;
  const a = m.scoreA ?? 0;
  const b = m.scoreB ?? 0;
  if (a === b) return null;
  return patch(matches, id, { scoreA: a, scoreB: b, winner: a > b ? m.a : m.b });
}

/** Marca o vencedor; tocar de novo no mesmo time desfaz. */
export function toggleWinner(matches: readonly Match[], id: string, team: number): Match[] {
  const m = matches.find((x) => x.id === id);
  if (!m) return [...matches];
  return patch(matches, id, { winner: m.winner === team ? null : team });
}

/** Reabre um jogo encerrado, mantendo o placar. */
export function reopenMatch(matches: readonly Match[], id: string): Match[] {
  return patch(matches, id, { winner: null });
}

/** Lado (A/B) do time dentro do jogo, ou null se o time não joga nele. */
export function sideOf(m: Match, team: number): Side | null {
  return m.a === team ? "A" : m.b === team ? "B" : null;
}
