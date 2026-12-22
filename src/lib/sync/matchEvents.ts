import { type Match, roundRobin } from "../schedule";
import type { SavedDraw } from "../utils";

/**
 * Placar por eventos: em vez de gravar o número final, cada ação vira um evento. Dois toques
 * ao mesmo tempo em celulares diferentes viram dois eventos e somam, em vez de um sobrescrever
 * o outro.
 *
 * Os pontos são guardados por TIME (não por lado esquerdo/direito), então inverter os lados de
 * um jogo não bagunça o placar de ninguém.
 */
export type MatchEventType = "point" | "winner" | "swap" | "reset" | "cycle";

export interface MatchEvent {
  id: string;
  /** a que sorteio o evento pertence (um novo sorteio ignora os eventos antigos) */
  drawId: string;
  type: MatchEventType;
  matchId?: string;
  /** point: time que marcou */
  team?: number;
  /** point: +1 ou -1 */
  delta?: number;
  /** winner: time vencedor, ou null para reabrir o jogo */
  winner?: number | null;
  /** swap: orientação final do jogo (true = lados invertidos) */
  flipped?: boolean;
  /** cycle: índice do turno adicionado (1, 2, …); repetido = ignorado */
  cycle?: number;
  /** relógio lógico: sempre maior que qualquer evento que este aparelho já viu */
  ts: number;
  /** aparelho que criou o evento e nº sequencial dele (desempate estável) */
  client: string;
  seq: number;
}

/** Ordem total e igual em todos os aparelhos. */
export function compareEvents(a: MatchEvent, b: MatchEvent): number {
  return a.ts - b.ts || (a.client < b.client ? -1 : a.client > b.client ? 1 : 0) || a.seq - b.seq;
}

interface MatchState {
  base: Match;
  flipped: boolean;
  pts: Record<number, number>;
  winner: number | null;
}

/**
 * Calcula os jogos a partir da estrutura do sorteio + eventos. Função pura e determinística:
 * os mesmos eventos, em qualquer ordem de chegada, dão sempre o mesmo resultado.
 */
export function foldMatches(
  teamCount: number,
  drawId: string,
  events: readonly MatchEvent[],
): Match[] {
  const order: string[] = [];
  const state = new Map<string, MatchState>();
  const addCycle = (cycle: number) => {
    for (const m of roundRobin(teamCount, cycle)) {
      order.push(m.id);
      state.set(m.id, { base: m, flipped: false, pts: {}, winner: null });
    }
  };
  addCycle(0);
  const cycles = new Set<number>([0]);

  const mine = events.filter((e) => e.drawId === drawId).sort(compareEvents);
  for (const e of mine) {
    if (e.type === "cycle") {
      const c = e.cycle;
      if (c !== undefined && c >= 1 && !cycles.has(c) && cycles.has(c - 1)) {
        cycles.add(c);
        addCycle(c);
      }
      continue;
    }
    if (e.type === "reset") {
      for (const s of state.values()) {
        s.pts = {};
        s.winner = null;
      }
      continue;
    }
    const s = e.matchId ? state.get(e.matchId) : undefined;
    if (!s) continue;
    if (e.type === "point" && e.team !== undefined && e.delta) {
      if (e.team !== s.base.a && e.team !== s.base.b) continue;
      s.pts[e.team] = Math.max(0, (s.pts[e.team] ?? 0) + e.delta);
    } else if (e.type === "winner") {
      const w = e.winner ?? null;
      s.winner = w === null || w === s.base.a || w === s.base.b ? w : s.winner;
    } else if (e.type === "swap") {
      s.flipped = !!e.flipped;
    }
  }

  return order.map((id) => {
    const s = state.get(id) as MatchState;
    const a = s.flipped ? s.base.b : s.base.a;
    const b = s.flipped ? s.base.a : s.base.b;
    const m: Match = { id, round: s.base.round, a, b, winner: s.winner };
    const hasPts = s.pts[a] !== undefined || s.pts[b] !== undefined;
    if (hasPts) {
      m.scoreA = s.pts[a] ?? 0;
      m.scoreB = s.pts[b] ?? 0;
    }
    return m;
  });
}

/** Sorteio com os jogos já calculados (o que as telas usam). */
export function withMatches(
  draw: SavedDraw | null,
  events: readonly MatchEvent[],
): SavedDraw | null {
  if (!draw) return null;
  if (!draw.drawId) return draw;
  return { ...draw, matches: foldMatches(draw.teams.length, draw.drawId, events) };
}

/** Gerador de eventos de um aparelho: relógio lógico + nº de sequência. */
export class EventClock {
  private seq = 0;
  private last = 0;
  constructor(
    private client: string,
    private newId: () => string,
    private now: () => number = Date.now,
  ) {}

  /** Registra eventos vistos (de outros aparelhos) para que os novos sempre venham depois. */
  observe(events: readonly MatchEvent[]): void {
    for (const e of events) if (e.ts > this.last) this.last = e.ts;
  }

  make(
    drawId: string,
    body: Omit<MatchEvent, "id" | "drawId" | "ts" | "client" | "seq">,
  ): MatchEvent {
    const ts = Math.max(this.now(), this.last + 1);
    this.last = ts;
    return { ...body, id: this.newId(), drawId, ts, client: this.client, seq: ++this.seq };
  }
}

/** Resultados já lançados num sorteio antigo (sem eventos) viram eventos equivalentes. */
export function eventsFromMatches(
  drawId: string,
  matches: readonly Match[],
  clock: EventClock,
): MatchEvent[] {
  const out: MatchEvent[] = [];
  const cycles = Math.max(0, ...matches.map((m) => Number(m.id.split("-")[0])));
  for (let c = 1; c <= cycles; c++) out.push(clock.make(drawId, { type: "cycle", cycle: c }));
  for (const m of matches) {
    const hasA = m.scoreA !== undefined;
    const hasB = m.scoreB !== undefined;
    if (hasA) out.push(...points(clock, drawId, m.id, m.a, m.scoreA as number));
    if (hasB) out.push(...points(clock, drawId, m.id, m.b, m.scoreB as number));
    if (m.winner !== null)
      out.push(clock.make(drawId, { type: "winner", matchId: m.id, winner: m.winner }));
  }
  return out;
}

function points(clock: EventClock, drawId: string, matchId: string, team: number, n: number) {
  // um único evento com o total: o fold aceita delta > 1
  return n > 0 ? [clock.make(drawId, { type: "point", matchId, team, delta: n })] : [];
}
