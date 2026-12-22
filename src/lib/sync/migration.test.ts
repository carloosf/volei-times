import { describe, expect, it } from "vitest";
import type { Player } from "../drawTeams";
import type { HistoryEntry } from "../history";
import { samplePlayers } from "../utils";
import {
  type GroupData,
  hasLocalData,
  isEmptyGroup,
  isSamplePlayers,
  normalizeName,
  planMigration,
} from "./migration";

const P = (id: string, name: string, over: Partial<Player> = {}): Player => ({
  id,
  name,
  isBeginner: false,
  invitedBy: null,
  present: true,
  ...over,
});
const H = (id: string, savedAt: string, ids: string[] = []): HistoryEntry => ({
  id,
  savedAt,
  teams: [ids.map((i) => ({ id: i, name: i, isBeginner: false })), []],
  matches: [],
  ranking: [],
});
const data = (over: Partial<GroupData> = {}): GroupData => ({
  players: [],
  rules: [],
  history: [],
  ...over,
});

describe("normalizeName", () => {
  it("ignora maiúsculas, acentos, pontuação e espaços extras", () => {
    expect(normalizeName("  JOÃO   Silva ")).toBe("joao silva");
    expect(normalizeName("Zé-Maria!")).toBe("ze maria");
    expect(normalizeName("")).toBe("");
  });
});

describe("lista de exemplo", () => {
  it("reconhece a lista de fábrica e deixa de reconhecer ao mudar um nome", () => {
    const s = samplePlayers();
    expect(isSamplePlayers(s)).toBe(true);
    expect(isSamplePlayers(s.map((p, i) => (i === 0 ? { ...p, name: "Ana Paula" } : p)))).toBe(
      false,
    );
    expect(isSamplePlayers(s.slice(1))).toBe(false);
    expect(isSamplePlayers([])).toBe(false);
  });

  it("hasLocalData: exemplo e listas vazias não contam", () => {
    expect(hasLocalData(data({ players: samplePlayers() }))).toBe(false);
    expect(hasLocalData(data())).toBe(false);
    expect(hasLocalData(data({ players: [P("1", "Rui")] }))).toBe(true);
    expect(hasLocalData(data({ history: [H("h", "2026-01-01")] }))).toBe(true);
  });

  it("isEmptyGroup", () => {
    expect(isEmptyGroup(data())).toBe(true);
    expect(isEmptyGroup(data({ rules: [{ id: "r", a: "1", b: "2", type: "apart" }] }))).toBe(false);
  });
});

describe("planMigration: jogadores", () => {
  it("mesmo nome = mesma pessoa (vale o cadastro do grupo); nomes novos são adicionados", () => {
    const remote = data({ players: [P("r1", "Ana", { isBeginner: true }), P("r2", "Bia")] });
    const local = data({ players: [P("l1", "ana"), P("l2", "Carlos"), P("l3", "BIA ")] });
    const plan = planMigration(local, remote);
    expect(plan.matchedPlayers).toBe(2);
    expect(plan.addedPlayers.map((p) => p.name)).toEqual(["Carlos"]);
    expect(plan.players.map((p) => p.id)).toEqual(["r1", "r2", "l2"]);
    expect(plan.players[0].isBeginner).toBe(true); // cadastro do grupo preservado
    expect(plan.idMap).toEqual({ l1: "r1", l2: "l2", l3: "r2" });
  });

  it("duplicados locais com o mesmo nome viram um só", () => {
    const plan = planMigration(data({ players: [P("a", "Rui"), P("b", "rui")] }), data());
    expect(plan.addedPlayers).toHaveLength(1);
    expect(plan.idMap).toEqual({ a: "a", b: "a" });
  });

  it("convidado novo passa a apontar para o anfitrião equivalente no grupo", () => {
    const remote = data({ players: [P("r1", "Ana")] });
    const local = data({
      players: [
        P("l1", "Ana"),
        P("l2", "Bia (amiga da Ana)", { invitedBy: "l1" }),
        P("l3", "Zé", { invitedBy: "sumiu" }),
      ],
    });
    const plan = planMigration(local, remote);
    const bia = plan.addedPlayers.find((p) => p.name.startsWith("Bia"));
    const ze = plan.addedPlayers.find((p) => p.name === "Zé");
    expect(bia?.invitedBy).toBe("r1");
    expect(ze?.invitedBy).toBeNull();
  });

  it("id do aparelho que colide com id do grupo ganha outro id", () => {
    const plan = planMigration(
      data({ players: [P("x", "Novo")] }),
      data({ players: [P("x", "Outro")] }),
    );
    expect(plan.addedPlayers[0].id).not.toBe("x");
    expect(plan.idMap.x).toBe(plan.addedPlayers[0].id);
  });

  it("a lista de exemplo do aparelho é ignorada", () => {
    const plan = planMigration(
      data({ players: samplePlayers() }),
      data({ players: [P("r", "Rui")] }),
    );
    expect(plan.addedPlayers).toEqual([]);
    expect(plan.players.map((p) => p.id)).toEqual(["r"]);
  });

  it("é idempotente: aplicar de novo sobre o resultado não adiciona nada", () => {
    const remote = data({ players: [P("r1", "Ana")], rules: [] });
    const local = data({
      players: [P("l1", "Ana"), P("l2", "Carlos")],
      rules: [{ id: "x", a: "l1", b: "l2", type: "apart" }],
    });
    const once = planMigration(local, remote);
    const again = planMigration(local, {
      players: once.players,
      rules: once.rules,
      history: once.history,
    });
    expect(again.addedPlayers).toEqual([]);
    expect(again.addedRules).toEqual([]);
    expect(again.addedHistory).toEqual([]);
  });
});

describe("planMigration: regras e histórico", () => {
  it("regras: mapeia os ids, une por dupla e o grupo vence quando já há regra da dupla", () => {
    const remote = data({
      players: [P("r1", "Ana"), P("r2", "Bia")],
      rules: [{ id: "g1", a: "r1", b: "r2", type: "apart" }],
    });
    const local = data({
      players: [P("l1", "Ana"), P("l2", "Bia"), P("l3", "Cris")],
      rules: [
        { id: "x1", a: "l1", b: "l2", type: "together" }, // dupla já tem regra no grupo
        { id: "x2", a: "l1", b: "l3", type: "together" },
        { id: "x3", a: "l1", b: "fantasma", type: "apart" }, // jogador inexistente
      ],
    });
    const plan = planMigration(local, remote);
    expect(plan.addedRules).toEqual([{ id: "x2", a: "r1", b: "l3", type: "together" }]);
    expect(plan.rules.find((r) => r.id === "g1")?.type).toBe("apart");
  });

  it("histórico: união por id, mais recente primeiro, com os jogadores ligados aos do grupo", () => {
    const remote = data({
      players: [P("r1", "Ana")],
      history: [H("h1", "2026-03-01T10:00:00Z", ["r1"])],
    });
    const local = data({
      players: [P("l1", "Ana")],
      history: [
        H("h1", "2026-03-01T10:00:00Z", ["l1"]), // já está no grupo
        H("h0", "2026-02-01T10:00:00Z", ["l1"]),
      ],
    });
    const plan = planMigration(local, remote);
    expect(plan.history.map((h) => h.id)).toEqual(["h1", "h0"]);
    expect(plan.addedHistory.map((h) => h.id)).toEqual(["h0"]);
    expect(plan.addedHistory[0].teams[0][0].id).toBe("r1");
  });

  it("coringas do histórico não têm o id trocado", () => {
    const entry = H("h", "2026-01-01T00:00:00Z");
    entry.teams[0] = [{ id: "joker-1", name: "Coringa", isBeginner: false, joker: true }];
    const plan = planMigration(data({ history: [entry] }), data());
    expect(plan.addedHistory[0].teams[0][0].id).toBe("joker-1");
  });
});
