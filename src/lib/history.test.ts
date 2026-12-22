import { describe, expect, it } from "vitest";
import {
  HISTORY_LIMIT,
  addEntry,
  formatDateTime,
  formatHistorySummary,
  makeEntry,
} from "./history";
import { roundRobin } from "./schedule";

const teams = [
  [{ id: "a", name: "Ana", isBeginner: true }],
  [
    { id: "b", name: "Bia", isBeginner: false },
    { id: "joker-1", name: "Coringa 1", isBeginner: false, joker: true },
  ],
];

describe("makeEntry", () => {
  it("calcula o ranking final", () => {
    const ms = roundRobin(2);
    ms[0].winner = ms[0].b;
    ms[0].scoreA = 10;
    ms[0].scoreB = 15;
    const e = makeEntry("x", teams, ms, new Date(2026, 11, 21, 20, 5));
    expect(e.ranking[0]).toMatchObject({ team: ms[0].b, wins: 1, pf: 15, pa: 10 });
    expect(formatDateTime(e.savedAt)).toBe("21/12/2026 20:05");
  });
});

describe("addEntry", () => {
  it("põe a mais recente primeiro e limita o tamanho", () => {
    let list = [] as ReturnType<typeof makeEntry>[];
    for (let i = 0; i < HISTORY_LIMIT + 5; i++)
      list = addEntry(list, makeEntry(`id${i}`, teams, []));
    expect(list).toHaveLength(HISTORY_LIMIT);
    expect(list[0].id).toBe(`id${HISTORY_LIMIT + 4}`);
  });
});

describe("formatHistorySummary", () => {
  it("inclui ranking e times (com coringa)", () => {
    const ms = roundRobin(2);
    ms[0].winner = ms[0].a;
    const txt = formatHistorySummary(makeEntry("x", teams, ms, new Date(2026, 11, 21, 20, 5)));
    expect(txt).toContain("*Pelada de 21/12/2026 20:05*");
    expect(txt).toContain("🥇 Time");
    expect(txt).toContain("1V 0D");
    expect(txt).toContain("• 🃏 Coringa 1");
    expect(txt).toContain("• Ana 🔰");
  });

  it("sem jogos finalizados omite o ranking", () => {
    const txt = formatHistorySummary(makeEntry("x", teams, roundRobin(2)));
    expect(txt).not.toContain("Ranking");
  });
});

describe("nomes de time", () => {
  it("usa o nome personalizado no resumo e guarda no histórico", () => {
    const ms = roundRobin(2);
    ms[0].winner = ms[0].a;
    const meta = [{ name: "Azuis" }, { name: "Verdes" }];
    const e = makeEntry("x", teams, ms, new Date(2026, 11, 21, 20, 5), meta);
    expect(e.meta).toEqual(meta);
    const txt = formatHistorySummary(e);
    expect(txt).toContain("Azuis");
    expect(txt).toContain("*Verdes* (2)");
    expect(txt).not.toContain("Time 1");
  });

  it("sem personalização mantém Time N e não grava meta", () => {
    const e = makeEntry("x", teams, [], new Date());
    expect(e.meta).toBeUndefined();
    expect(formatHistorySummary(e)).toContain("*Time 1* (1)");
  });
});
