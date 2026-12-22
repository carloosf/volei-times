import { describe, expect, it } from "vitest";
import {
  cyclesGenerated,
  hasResults,
  isSetWon,
  roundRobin,
  roundsPerCycle,
  standings,
} from "./schedule";

const pairKey = (a: number, b: number) => [a, b].sort().join("-");

describe("roundRobin", () => {
  for (const n of [2, 3, 4, 5, 6, 7]) {
    it(`${n} times: todos contra todos, cada confronto uma vez`, () => {
      const ms = roundRobin(n);
      expect(ms).toHaveLength((n * (n - 1)) / 2);
      expect(new Set(ms.map((m) => pairKey(m.a, m.b))).size).toBe(ms.length);
    });

    it(`${n} times: mesma quantidade de jogos por time`, () => {
      const games = new Array(n).fill(0);
      for (const m of roundRobin(n)) {
        games[m.a]++;
        games[m.b]++;
      }
      expect(new Set(games).size).toBe(1);
    });

    it(`${n} times: ninguém joga duas vezes na mesma rodada`, () => {
      const byRound = new Map<number, number[]>();
      for (const m of roundRobin(n))
        byRound.set(m.round, [...(byRound.get(m.round) ?? []), m.a, m.b]);
      for (const teams of byRound.values()) expect(new Set(teams).size).toBe(teams.length);
    });
  }

  it("segundo turno continua a numeração das rodadas e também é completo", () => {
    const first = roundRobin(5, 0);
    const second = roundRobin(5, 1);
    expect(Math.min(...second.map((m) => m.round))).toBe(roundsPerCycle(5) + 1);
    expect(second).toHaveLength(first.length);
    expect(cyclesGenerated(5, [...first, ...second])).toBe(2);
  });

  it("menos de 2 times não gera jogos", () => {
    expect(roundRobin(1)).toEqual([]);
    expect(roundRobin(0)).toEqual([]);
  });
});

describe("standings", () => {
  it("ordena por vitórias e conta jogos", () => {
    const ms = roundRobin(3);
    // time 2 vence todos, time 0 vence 1
    for (const m of ms) {
      if (m.a === 2 || m.b === 2) m.winner = 2;
      else m.winner = 0;
    }
    const rank = standings(3, ms);
    expect(rank.map((r) => r.team)).toEqual([2, 0, 1]);
    expect(rank[0]).toMatchObject({ played: 2, wins: 2, losses: 0 });
    expect(rank[2]).toMatchObject({ played: 2, wins: 0, losses: 2 });
  });

  it("desempata por saldo de pontos e soma pontos pró/contra", () => {
    // 3 times, cada um vence 1 e perde 1: o saldo decide
    const ms = roundRobin(3);
    const set = (a: number, b: number, sa: number, sb: number) => {
      const m = ms.find((x) => [x.a, x.b].sort().join() === [a, b].sort().join()) as (typeof ms)[0];
      m.winner = sa > sb ? a : b;
      if (m.a === a) {
        m.scoreA = sa;
        m.scoreB = sb;
      } else {
        m.scoreA = sb;
        m.scoreB = sa;
      }
    };
    set(0, 1, 25, 10); // 0 vence 1
    set(1, 2, 25, 20); // 1 vence 2
    set(2, 0, 25, 24); // 2 vence 0
    const rank = standings(3, ms);
    // saldos: time 0 = +14, time 2 = -4, time 1 = -10
    expect(rank.map((r) => r.team)).toEqual([0, 2, 1]);
    const t0 = rank.find((r) => r.team === 0);
    expect(t0).toMatchObject({ pf: 49, pa: 35 });
  });

  it("isSetWon só exige atingir ou passar a meta (sem diferença mínima)", () => {
    expect(isSetWon(15, 14, 15)).toBe(true);
    expect(isSetWon(17, 3, 15)).toBe(true);
    expect(isSetWon(14, 10, 15)).toBe(false);
    expect(isSetWon(10, 20, 20)).toBe(true);
  });

  it("hasResults detecta vencedor ou placar lançado", () => {
    const ms = roundRobin(3);
    expect(hasResults(ms)).toBe(false);
    ms[0].scoreA = 0;
    ms[0].scoreB = 0;
    expect(hasResults(ms)).toBe(false);
    ms[1].scoreB = 3;
    expect(hasResults(ms)).toBe(true);
    ms[1].scoreB = 0;
    ms[2].winner = ms[2].a;
    expect(hasResults(ms)).toBe(true);
  });

  it("ignora partidas sem vencedor", () => {
    const rank = standings(2, roundRobin(2));
    expect(rank.every((r) => r.played === 0)).toBe(true);
  });
});

describe("liveMatch", () => {
  it("usa o jogo escolhido se estiver aberto, senão o próximo pendente", async () => {
    const { liveMatch } = await import("./schedule");
    const ms = roundRobin(3);
    expect(liveMatch(ms, null)?.id).toBe(ms[0].id);
    expect(liveMatch(ms, ms[2].id)?.id).toBe(ms[2].id);
    ms[2].winner = ms[2].a;
    expect(liveMatch(ms, ms[2].id)?.id).toBe(ms[0].id);
    for (const m of ms) m.winner = m.a;
    expect(liveMatch(ms, null)).toBeUndefined();
  });
});
