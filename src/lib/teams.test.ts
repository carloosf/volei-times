import { describe, expect, it } from "vitest";
import { MAX_TEAM_NAME, TEAM_COLORS, carryMeta, setTeamMeta, teamInfo } from "./teams";

describe("teamInfo", () => {
  it("usa Time N e a cor da paleta por padrão", () => {
    expect(teamInfo(undefined, 0)).toEqual({ name: "Time 1", color: TEAM_COLORS[0] });
    expect(teamInfo([], 9)).toEqual({
      name: "Time 10",
      color: TEAM_COLORS[9 % TEAM_COLORS.length],
    });
  });

  it("usa nome e cor personalizados e ignora nome em branco", () => {
    const meta = [{ name: "  Azuis ", color: "#123456" }, { name: "   " }];
    expect(teamInfo(meta, 0)).toEqual({ name: "Azuis", color: "#123456" });
    expect(teamInfo(meta, 1).name).toBe("Time 2");
  });
});

describe("setTeamMeta", () => {
  it("altera só o time pedido, sem mutar o original", () => {
    const base = [{ name: "A" }];
    const out = setTeamMeta(base, 2, { color: "#000000" });
    expect(base).toEqual([{ name: "A" }]);
    expect(out).toEqual([{ name: "A" }, {}, { color: "#000000" }]);
  });

  it("limita o tamanho do nome", () => {
    const out = setTeamMeta(undefined, 0, { name: "x".repeat(50) });
    expect(out[0].name).toHaveLength(MAX_TEAM_NAME);
  });
});

describe("carryMeta", () => {
  it("devolve undefined sem personalização e ajusta ao nº de times", () => {
    expect(carryMeta(undefined, 3)).toBeUndefined();
    expect(carryMeta([{ name: "A" }, { name: "B" }], 3)).toEqual([
      { name: "A" },
      { name: "B" },
      {},
    ]);
    expect(carryMeta([{ name: "A" }, { name: "B" }], 1)).toEqual([{ name: "A" }]);
  });
});
