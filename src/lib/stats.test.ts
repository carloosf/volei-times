import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "./history";
import { playerStats } from "./stats";

const m = (id: string, name: string, joker = false) => ({
  id,
  name,
  isBeginner: false,
  ...(joker ? { joker: true } : {}),
});

const entry = (id: string, winner: number | null, names = ["Ana", "Bia"]): HistoryEntry => ({
  id,
  savedAt: "2026-12-01T10:00:00.000Z",
  teams: [[m("a", names[0]), m("j", "Coringa 1", true)], [m("b", names[1])]],
  matches: [{ id: "x", round: 1, a: 0, b: 1, winner }],
  ranking: [],
});

describe("playerStats", () => {
  it("conta presenças, vitórias e derrotas e ignora coringas", () => {
    // histórico: mais recente primeiro
    const s = playerStats([entry("2", 0), entry("1", 1)]);
    const ana = s.find((x) => x.id === "a");
    const bia = s.find((x) => x.id === "b");
    expect(s.find((x) => x.id === "j")).toBeUndefined();
    expect(ana).toMatchObject({
      peladas: 2,
      wins: 1,
      losses: 1,
      games: 2,
      winPct: 50,
      attendancePct: 100,
    });
    expect(bia).toMatchObject({ wins: 1, losses: 1 });
  });

  it("jogo sem vencedor conta presença mas não jogo", () => {
    const [ana] = playerStats([entry("1", null)]);
    expect(ana).toMatchObject({ peladas: 1, games: 0, winPct: 0 });
  });

  it("calcula frequência sobre o total de peladas e usa o nome mais recente", () => {
    const only = entry("2", 0, ["Ana Nova", "Bia"]);
    const old: HistoryEntry = { ...entry("1", 0), teams: [[m("z", "Zé")], [m("b", "Bia")]] };
    const s = playerStats([only, old]);
    expect(s.find((x) => x.id === "a")).toMatchObject({ name: "Ana Nova", attendancePct: 50 });
    expect(s.find((x) => x.id === "b")?.attendancePct).toBe(100);
  });

  it("ordena por critério e desempata por nome", () => {
    const h = [entry("1", 0)];
    expect(playerStats(h, "wins")[0].id).toBe("a");
    expect(playerStats(h, "peladas").map((x) => x.id)).toEqual(["a", "b"]);
    expect(playerStats([], "wins")).toEqual([]);
  });
});
