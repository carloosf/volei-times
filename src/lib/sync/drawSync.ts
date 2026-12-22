import type { Match } from "../schedule";
import { roundRobin } from "../schedule";
import { type SavedDraw, uid } from "../utils";
import { type EventClock, type MatchEvent, withMatches } from "./matchEvents";

/**
 * O sorteio atual é guardado em dois pedaços na nuvem:
 *  - a ESTRUTURA (times, avisos, nome e cor dos times) num documento só, a última gravação vence;
 *  - o PLACAR como eventos (ver `matchEvents.ts`), que somam em vez de se sobrescrever.
 * O resto do app continua vendo um `SavedDraw` normal, com `matches` calculado dos eventos.
 */

export function newDrawId(): string {
  return uid();
}

/** Garante que o sorteio tenha `drawId` (sorteios criados antes da sincronização não têm). */
export function ensureDrawId(draw: SavedDraw): SavedDraw {
  return draw.drawId ? draw : { ...draw, drawId: newDrawId() };
}

/** JSON da estrutura (tudo menos os jogos). Estável: a mesma estrutura gera o mesmo texto. */
export function structureJson(draw: SavedDraw): string {
  const { drawId, teams, warnings, meta } = draw;
  return JSON.stringify({ drawId, teams, warnings, ...(meta ? { meta } : {}) });
}

export type DrawStructure = Omit<SavedDraw, "matches"> & { drawId: string };

/** Lê o JSON da nuvem com cuidado: dado ruim vira `null` em vez de derrubar o app. */
export function parseStructure(json: string): DrawStructure | null {
  try {
    const d = JSON.parse(json) as Partial<DrawStructure>;
    if (!d || typeof d.drawId !== "string" || !Array.isArray(d.teams)) return null;
    return {
      drawId: d.drawId,
      teams: d.teams,
      warnings: Array.isArray(d.warnings) ? d.warnings : [],
      ...(d.meta ? { meta: d.meta } : {}),
    };
  } catch {
    return null;
  }
}

export function assembleDraw(
  structure: DrawStructure | null,
  events: readonly MatchEvent[],
): SavedDraw | null {
  return structure ? withMatches(structure, events) : null;
}

const cycleOf = (m: Match) => Number(m.id.split("-")[0]);

const totalCycles = (ms: readonly Match[]) => (ms.length ? Math.max(...ms.map(cycleOf)) + 1 : 0);

const scoreOf = (m: Match | undefined, team: number): number => {
  if (!m) return 0;
  return (m.a === team ? m.scoreA : m.b === team ? m.scoreB : 0) ?? 0;
};

const hasResult = (m: Match) => m.winner !== null || (m.scoreA ?? 0) > 0 || (m.scoreB ?? 0) > 0;
const hasAnyResult = (ms: readonly Match[]) => ms.some(hasResult);

/**
 * Compara os jogos antes e depois de uma ação na tela e devolve os eventos equivalentes.
 * Assim as telas continuam gravando "o novo estado" e a camada de dados cuida de transformar
 * isso em eventos que somam entre aparelhos.
 */
export function diffMatchEvents(
  teamCount: number,
  drawId: string,
  before: readonly Match[],
  after: readonly Match[],
  clock: EventClock,
): MatchEvent[] {
  const out: MatchEvent[] = [];
  const mk = (body: Parameters<EventClock["make"]>[1]) => out.push(clock.make(drawId, body));

  const cyclesBefore = Math.max(1, totalCycles(before));
  for (let c = cyclesBefore; c < totalCycles(after); c++) mk({ type: "cycle", cycle: c });

  // "zerar": um evento só, que apaga tudo o que veio antes dele. Só vale quando vários jogos
  // tinham resultado; desfazer um único ponto/vencedor continua sendo um ajuste pontual e não
  // pode apagar o que outro aparelho lançou ao mesmo tempo.
  const reset = before.filter(hasResult).length >= 2 && !hasAnyResult(after);
  if (reset) mk({ type: "reset" });

  const old = new Map(before.map((m) => [m.id, m]));
  for (const m of after) {
    const o = old.get(m.id);
    const base = roundRobin(teamCount, cycleOf(m)).find((x) => x.id === m.id);
    if (base) {
      const was = o ? o.a !== base.a : false;
      const now = m.a !== base.a;
      if (was !== now) mk({ type: "swap", matchId: m.id, flipped: now });
    }
    if (reset) continue;
    for (const team of [m.a, m.b]) {
      const delta = scoreOf(m, team) - scoreOf(o, team);
      if (delta !== 0) mk({ type: "point", matchId: m.id, team, delta });
    }
    if ((o?.winner ?? null) !== m.winner) {
      mk({ type: "winner", matchId: m.id, winner: m.winner });
    }
  }
  return out;
}
