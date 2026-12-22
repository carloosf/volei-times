import { describe, expect, it } from "vitest";
import type { Match } from "./schedule";
import { addPoint, finishMatch, reopenMatch, sideOf, swapSides, toggleWinner } from "./scoring";

const M = (over: Partial<Match> = {}): Match => ({
  id: "m1",
  round: 1,
  a: 0,
  b: 1,
  winner: null,
  ...over,
});

describe("addPoint", () => {
  it("soma por lado e não deixa passar de zero", () => {
    let ms = [M(), M({ id: "m2" })];
    ms = addPoint(ms, "m1", "A", 1);
    ms = addPoint(ms, "m1", "A", 1);
    ms = addPoint(ms, "m1", "B", 1);
    expect(ms[0]).toMatchObject({ scoreA: 2, scoreB: 1 });
    expect(ms[1].scoreA).toBeUndefined();
    ms = addPoint(ms, "m1", "B", -5);
    expect(ms[0].scoreB).toBe(0);
  });

  it("jogo inexistente não muda nada e não altera o original", () => {
    const ms = [M()];
    expect(addPoint(ms, "x", "A", 1)).toEqual(ms);
    addPoint(ms, "m1", "A", 1);
    expect(ms[0].scoreA).toBeUndefined();
  });
});

describe("swapSides", () => {
  it("troca os times e leva os pontos junto", () => {
    const [m] = swapSides([M({ scoreA: 3, scoreB: 0, a: 2, b: 0 })], "m1");
    expect(m).toMatchObject({ a: 0, b: 2, scoreA: 0, scoreB: 3 });
  });
});

describe("finishMatch", () => {
  it("encerra com o líder como vencedor", () => {
    expect(finishMatch([M({ scoreA: 15, scoreB: 9 })], "m1")?.[0]).toMatchObject({ winner: 0 });
    expect(finishMatch([M({ scoreA: 3, scoreB: 9 })], "m1")?.[0]).toMatchObject({ winner: 1 });
  });
  it("empate (ou sem pontos) não encerra", () => {
    expect(finishMatch([M({ scoreA: 5, scoreB: 5 })], "m1")).toBeNull();
    expect(finishMatch([M()], "m1")).toBeNull();
    expect(finishMatch([M()], "nada")).toBeNull();
  });
});

describe("vencedor", () => {
  it("toggleWinner marca e desmarca", () => {
    let ms = toggleWinner([M()], "m1", 1);
    expect(ms[0].winner).toBe(1);
    ms = toggleWinner(ms, "m1", 0);
    expect(ms[0].winner).toBe(0);
    ms = toggleWinner(ms, "m1", 0);
    expect(ms[0].winner).toBeNull();
  });
  it("reopenMatch mantém o placar", () => {
    const [m] = reopenMatch([M({ winner: 0, scoreA: 15, scoreB: 3 })], "m1");
    expect(m).toMatchObject({ winner: null, scoreA: 15, scoreB: 3 });
  });
  it("sideOf", () => {
    expect(sideOf(M(), 0)).toBe("A");
    expect(sideOf(M(), 1)).toBe("B");
    expect(sideOf(M(), 7)).toBeNull();
  });
});
