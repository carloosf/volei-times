import { describe, expect, it } from "vitest";
import { roundRobin } from "../schedule";
import {
  EventClock,
  type MatchEvent,
  eventsFromMatches,
  foldMatches,
  withMatches,
} from "./matchEvents";

let n = 0;
const clockFor = (client: string, start = 1000) => {
  let t = start;
  return new EventClock(
    client,
    () => `e${n++}`,
    () => t++,
  );
};

const D = "draw1";
const M0 = roundRobin(3, 0)[0]; // jogo "0-0-0"

const shuffled = <T>(xs: readonly T[], seed: number): T[] => {
  const a = [...xs];
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

describe("foldMatches", () => {
  it("sem eventos devolve só a tabela do primeiro turno", () => {
    const ms = foldMatches(3, D, []);
    expect(ms.map((m) => m.id)).toEqual(roundRobin(3, 0).map((m) => m.id));
    expect(ms.every((m) => m.winner === null && m.scoreA === undefined)).toBe(true);
  });

  it("toques simultâneos de dois aparelhos somam em vez de sobrescrever", () => {
    const x = clockFor("x");
    const y = clockFor("y");
    const ev: MatchEvent[] = [
      x.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: 1 }),
      y.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: 1 }),
      x.make(D, { type: "point", matchId: M0.id, team: M0.b, delta: 1 }),
    ];
    const m = foldMatches(3, D, ev)[0];
    expect(m.scoreA).toBe(2);
    expect(m.scoreB).toBe(1);
  });

  it("o resultado não depende da ordem em que os eventos chegam", () => {
    const x = clockFor("x");
    const y = clockFor("y", 1003);
    const ev: MatchEvent[] = [
      x.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: 1 }),
      x.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: 1 }),
      y.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: -1 }),
      y.make(D, { type: "winner", matchId: M0.id, winner: M0.a }),
      x.make(D, { type: "swap", matchId: M0.id, flipped: true }),
      y.make(D, { type: "cycle", cycle: 1 }),
      x.make(D, { type: "reset" }),
      y.make(D, { type: "point", matchId: M0.id, team: M0.b, delta: 1 }),
    ];
    const ref = JSON.stringify(foldMatches(3, D, ev));
    for (let seed = 1; seed <= 25; seed++) {
      expect(JSON.stringify(foldMatches(3, D, shuffled(ev, seed)))).toBe(ref);
    }
  });

  it("ponto negativo nunca deixa o placar abaixo de zero", () => {
    const x = clockFor("x");
    const ev = [
      x.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: -1 }),
      x.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: 1 }),
    ];
    expect(foldMatches(3, D, ev)[0].scoreA).toBe(1);
  });

  it("inverter os lados leva os pontos junto (pontos são por time)", () => {
    const x = clockFor("x");
    const ev = [
      x.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: 3 }),
      x.make(D, { type: "swap", matchId: M0.id, flipped: true }),
    ];
    const m = foldMatches(3, D, ev)[0];
    expect([m.a, m.b]).toEqual([M0.b, M0.a]);
    expect([m.scoreA, m.scoreB]).toEqual([0, 3]);
    // dois aparelhos inverterem ao mesmo tempo dá o mesmo estado (não desfaz um ao outro)
    const y = clockFor("y");
    const both = [...ev, y.make(D, { type: "swap", matchId: M0.id, flipped: true })];
    expect(foldMatches(3, D, both)[0].a).toBe(M0.b);
    // e desinverter
    const back = [...ev, y.make(D, { type: "swap", matchId: M0.id, flipped: false })];
    expect(foldMatches(3, D, back)[0].a).toBe(M0.a);
  });

  it("vencedor: definir, trocar e reabrir (null)", () => {
    const x = clockFor("x");
    const set = [x.make(D, { type: "winner", matchId: M0.id, winner: M0.b })];
    expect(foldMatches(3, D, set)[0].winner).toBe(M0.b);
    const reopen = [...set, x.make(D, { type: "winner", matchId: M0.id, winner: null })];
    expect(foldMatches(3, D, reopen)[0].winner).toBeNull();
    const bogus = [x.make(D, { type: "winner", matchId: M0.id, winner: 99 })];
    expect(foldMatches(3, D, bogus)[0].winner).toBeNull();
  });

  it("zerar apaga resultados anteriores mas mantém os posteriores e a orientação", () => {
    const x = clockFor("x");
    const ev = [
      x.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: 5 }),
      x.make(D, { type: "winner", matchId: M0.id, winner: M0.a }),
      x.make(D, { type: "swap", matchId: M0.id, flipped: true }),
      x.make(D, { type: "reset" }),
      x.make(D, { type: "point", matchId: M0.id, team: M0.b, delta: 2 }),
    ];
    const m = foldMatches(3, D, ev)[0];
    expect(m.winner).toBeNull();
    expect(m.a).toBe(M0.b);
    expect([m.scoreA, m.scoreB]).toEqual([2, 0]);
  });

  it("novo turno é idempotente: dois aparelhos pedindo o mesmo turno geram um só", () => {
    const x = clockFor("x");
    const y = clockFor("y");
    const ev = [x.make(D, { type: "cycle", cycle: 1 }), y.make(D, { type: "cycle", cycle: 1 })];
    expect(foldMatches(3, D, ev)).toHaveLength(roundRobin(3, 0).length * 2);
    // pular um turno não vale
    expect(foldMatches(3, D, [x.make(D, { type: "cycle", cycle: 3 })])).toHaveLength(
      roundRobin(3, 0).length,
    );
  });

  it("ignora eventos de outro sorteio e eventos de times que não jogam aquele jogo", () => {
    const x = clockFor("x");
    const ev = [
      x.make("outro", { type: "point", matchId: M0.id, team: M0.a, delta: 4 }),
      x.make(D, { type: "point", matchId: M0.id, team: 99, delta: 4 }),
      x.make(D, { type: "point", matchId: "nao-existe", team: 0, delta: 4 }),
    ];
    expect(foldMatches(3, D, ev)[0].scoreA).toBeUndefined();
  });
});

describe("EventClock", () => {
  it("eventos novos sempre vêm depois de tudo que o aparelho já viu (relógio atrasado)", () => {
    const fast = clockFor("fast", 10_000);
    const slow = clockFor("slow", 1); // relógio do celular atrasado
    const seen = fast.make(D, { type: "reset" });
    slow.observe([seen]);
    const mine = slow.make(D, { type: "point", matchId: M0.id, team: M0.a, delta: 1 });
    expect(mine.ts).toBeGreaterThan(seen.ts);
    const next = slow.make(D, { type: "reset" });
    expect(next.ts).toBeGreaterThan(mine.ts);
    expect(next.seq).toBe(mine.seq + 1);
  });
});

describe("withMatches / eventsFromMatches", () => {
  const base = { teams: [[], [], []], warnings: [] };

  it("sorteio sem drawId (antigo) fica como está", () => {
    const d = { ...base, matches: roundRobin(3, 0) };
    expect(withMatches(d, [])).toBe(d);
    expect(withMatches(null, [])).toBeNull();
  });

  it("converte resultados já lançados em eventos e recompõe o mesmo estado", () => {
    const ms = [...roundRobin(3, 0), ...roundRobin(3, 1)];
    ms[0].winner = ms[0].a;
    ms[0].scoreA = 15;
    ms[0].scoreB = 9;
    ms[1].winner = ms[1].b;
    const ev = eventsFromMatches(D, ms, clockFor("m"));
    const out = foldMatches(3, D, ev);
    expect(out).toHaveLength(ms.length);
    expect(out[0]).toMatchObject({ winner: ms[0].a, scoreA: 15, scoreB: 9 });
    expect(out[1]).toMatchObject({ winner: ms[1].b });
    expect(out[1].scoreA).toBeUndefined();
  });
});
