import { describe, expect, it } from "vitest";
import { K } from "./keys";

describe("chaves de dados", () => {
  it("mantém as chaves do localStorage de antes (dados existentes continuam valendo)", () => {
    expect(
      Object.values(K)
        .map((k) => k.key)
        .sort(),
    ).toEqual(
      [
        "vt.config",
        "vt.draw",
        "vt.history",
        "vt.jokers",
        "vt.players",
        "vt.rules",
        "vt.scoreMode",
        "vt.target",
        "vt.theme",
      ].sort(),
    );
  });

  it("separa o que é do grupo do que é preferência do aparelho", () => {
    const shared = Object.values(K)
      .filter((k) => k.scope === "shared")
      .map((k) => k.key);
    expect(shared.sort()).toEqual(
      ["vt.config", "vt.draw", "vt.history", "vt.jokers", "vt.players", "vt.rules"].sort(),
    );
    expect(K.theme.scope).toBe("device");
    expect(K.scoreMode.scope).toBe("device");
    expect(K.target.scope).toBe("device");
  });

  it("valores iniciais são os de antes", () => {
    expect(K.config.initial()).toEqual({ mode: "perTeam", value: 4 });
    expect(K.jokers.initial()).toBe(true);
    expect(K.theme.initial()).toBe("dark");
    expect(K.target.initial()).toBe(15);
    expect(K.draw.initial()).toBeNull();
    expect(K.players.initial().length).toBe(12);
  });
});
