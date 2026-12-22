import { describe, expect, it } from "vitest";
import type { Player } from "./drawTeams";
import { formatForWhatsApp, formatPlayerList, parseNames } from "./utils";

describe("parseNames", () => {
  it("limpa marcadores, vazios e duplicados", () => {
    expect(parseNames("1. Ana\n- Bia\n\n• Ana\n  Caio  ", ["bia"])).toEqual(["Ana", "Caio"]);
  });
});

describe("formatForWhatsApp", () => {
  it("formata times com emoji", () => {
    const txt = formatForWhatsApp({
      warnings: [],
      teams: [
        [{ id: "1", name: "Ana", isBeginner: true }],
        [{ id: "2", name: "Bia", isBeginner: false }],
      ],
    });
    expect(txt).toBe("🏐 *Times da pelada*\n\n*Time 1* (1)\n• Ana 🔰\n\n*Time 2* (1)\n• Bia");
  });
});

describe("formatForWhatsApp com coringas", () => {
  it("marca coringas com 🃏", () => {
    const txt = formatForWhatsApp({
      warnings: [],
      teams: [
        [
          { id: "1", name: "Ana", isBeginner: false },
          { id: "joker-1", name: "Coringa 1", isBeginner: false, joker: true },
        ],
      ],
    });
    expect(txt).toContain("• 🃏 Coringa 1");
  });
});

describe("formatPlayerList", () => {
  const p = (name: string, o: Partial<Player> = {}): Player => ({
    id: name,
    name,
    isBeginner: false,
    invitedBy: null,
    present: true,
    ...o,
  });
  it("separa confirmados e ausentes", () => {
    const txt = formatPlayerList([
      p("Ana", { isBeginner: true }),
      p("Bia"),
      p("Caio", { present: false }),
    ]);
    expect(txt).toBe(
      "🏐 *Lista da pelada*\n\n*Confirmados (2)*\n1. Ana 🔰\n2. Bia\n\n*Ausentes (1)*\n• Caio",
    );
  });
  it("omite ausentes quando todos presentes", () => {
    expect(formatPlayerList([p("Ana")])).not.toContain("Ausentes");
  });
});
