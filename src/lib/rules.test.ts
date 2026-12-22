import { describe, expect, it } from "vitest";
import { activeRules, addRule, pairKey, removeRule } from "./rules";

describe("rules", () => {
  it("pairKey não depende da ordem", () => {
    expect(pairKey("a", "b")).toBe(pairKey("b", "a"));
  });

  it("uma dupla tem uma única regra (a nova substitui a antiga)", () => {
    let r = addRule([], { id: "1", a: "x", b: "y", type: "together" });
    r = addRule(r, { id: "2", a: "y", b: "x", type: "apart" });
    expect(r).toEqual([{ id: "2", a: "y", b: "x", type: "apart" }]);
  });

  it("ignora regra de um jogador com ele mesmo e remove por id", () => {
    expect(addRule([], { id: "1", a: "x", b: "x", type: "apart" })).toEqual([]);
    const r = addRule([], { id: "1", a: "x", b: "y", type: "apart" });
    expect(removeRule(r, "1")).toEqual([]);
  });

  it("activeRules mantém só regras entre presentes", () => {
    const r = [
      { id: "1", a: "x", b: "y", type: "apart" as const },
      { id: "2", a: "x", b: "z", type: "together" as const },
    ];
    expect(activeRules(r, new Set(["x", "y"]))).toEqual([r[0]]);
  });
});
