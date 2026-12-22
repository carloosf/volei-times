import { describe, expect, it } from "vitest";
import type { Player } from "../drawTeams";
import type { HistoryEntry } from "../history";
import type { PairRule } from "../rules";
import {
  assembleList,
  assignOrds,
  diffList,
  historySpec,
  ordsOf,
  playerSpec,
  ruleSpec,
} from "./listSync";

const P = (id: string, over: Partial<Player> = {}): Player => ({
  id,
  name: id.toUpperCase(),
  isBeginner: false,
  invitedBy: null,
  present: true,
  ...over,
});

describe("assignOrds", () => {
  it("mantém as posições conhecidas e põe o novo no fim", () => {
    const known = new Map([
      ["a", 1],
      ["b", 2],
    ]);
    const out = assignOrds(["a", "b", "c"], known);
    expect(out.get("a")).toBe(1);
    expect(out.get("c")).toBe(3);
  });

  it("novo entre dois vizinhos fica no meio; vários novos se distribuem", () => {
    const known = new Map([
      ["a", 1],
      ["d", 2],
    ]);
    const out = assignOrds(["a", "b", "c", "d"], known);
    const [a, b, c, d] = ["a", "b", "c", "d"].map((i) => out.get(i) as number);
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
    expect(c).toBeLessThan(d);
  });

  it("novo no começo fica antes do primeiro; lista vazia começa em 1", () => {
    expect(assignOrds(["x", "a"], new Map([["a", 5]])).get("x")).toBeLessThan(5);
    const fresh = assignOrds(["x", "y"], new Map());
    expect(fresh.get("x")).toBe(1);
    expect(fresh.get("y")).toBe(2);
  });
});

describe("diffList (jogadores)", () => {
  const ords = () =>
    new Map([
      ["a", 1],
      ["b", 2],
    ]);

  it("sem mudança, sem operações", () => {
    const l = [P("a"), P("b")];
    expect(
      diffList(
        playerSpec,
        l,
        l.map((p) => ({ ...p })),
        ords(),
      ),
    ).toEqual([]);
  });

  it("novo jogador gera documento completo com ord", () => {
    const ops = diffList(playerSpec, [P("a"), P("b")], [P("a"), P("b"), P("c")], ords());
    expect(ops).toEqual([
      {
        id: "c",
        data: {
          name: "C",
          isBeginner: false,
          invitedBy: null,
          present: true,
          ord: 3,
          deleted: false,
        },
      },
    ]);
  });

  it("edição grava só os campos que mudaram", () => {
    const ops = diffList(
      playerSpec,
      [P("a"), P("b")],
      [P("a", { present: false }), P("b")],
      ords(),
    );
    expect(ops).toEqual([{ id: "a", data: { present: false } }]);
  });

  it("remover vira lápide e desfazer (voltar o mesmo id) revive com documento completo", () => {
    const o = ords();
    const del = diffList(playerSpec, [P("a"), P("b")], [P("a")], o);
    expect(del).toEqual([{ id: "b", data: { deleted: true } }]);
    const back = diffList(playerSpec, [P("a")], [P("a"), P("b")], o);
    expect(back[0].data).toMatchObject({ deleted: false, name: "B", ord: 2 });
  });

  it("marcar todos presentes gera uma operação por jogador alterado", () => {
    const prev = [P("a", { present: false }), P("b", { present: false }), P("c")];
    const next = prev.map((p) => ({ ...p, present: true }));
    const ops = diffList(
      playerSpec,
      prev,
      next,
      new Map([
        ["a", 1],
        ["b", 2],
        ["c", 3],
      ]),
    );
    expect(ops.map((o) => o.id)).toEqual(["a", "b"]);
  });

  it("dois aparelhos mudando campos diferentes do mesmo jogador não se sobrescrevem", () => {
    const base = P("a");
    const o1 = diffList(playerSpec, [base], [{ ...base, name: "Aninha" }], new Map([["a", 1]]));
    const o2 = diffList(playerSpec, [base], [{ ...base, isBeginner: true }], new Map([["a", 1]]));
    expect(o1[0].data).toEqual({ name: "Aninha" });
    expect(o2[0].data).toEqual({ isBeginner: true });
  });
});

describe("assembleList", () => {
  const doc = (id: string, data: Record<string, unknown>) => ({ id, data });

  it("ignora apagados, inválidos e ordena por ord (desempate pelo id)", () => {
    const list = assembleList(playerSpec, [
      doc("c", { name: "C", ord: 3, deleted: false }),
      doc("a", { name: "A", ord: 1, deleted: false }),
      doc("x", { name: "X", ord: 2, deleted: true }),
      doc("y", { ord: 2, deleted: false }), // sem nome
      doc("b", { name: "B", ord: 1, deleted: false }),
    ]);
    expect(list.map((p) => p.id)).toEqual(["a", "b", "c"]);
  });

  it("campos ausentes viram padrão (presente = true)", () => {
    const [p] = assembleList(playerSpec, [doc("a", { name: "A", ord: 1 })]);
    expect(p).toEqual({ id: "a", name: "A", isBeginner: false, invitedBy: null, present: true });
  });

  it("ordsOf lê só as posições numéricas", () => {
    const m = ordsOf([doc("a", { ord: 2 }), doc("b", {})]);
    expect([...m]).toEqual([["a", 2]]);
  });
});

describe("regras entre jogadores", () => {
  const R = (id: string, type: "together" | "apart" = "together"): PairRule => ({
    id,
    a: "x",
    b: "y",
    type,
  });

  it("cria, troca o tipo e remove", () => {
    const c = diffList(ruleSpec, [], [R("r1")], new Map());
    expect(c[0].data).toEqual({ a: "x", b: "y", type: "together", deleted: false });
    const t = diffList(ruleSpec, [R("r1")], [R("r1", "apart")], new Map([["r1", 1]]));
    expect(t[0].data).toEqual({ a: "x", b: "y", type: "apart" });
    const d = diffList(ruleSpec, [R("r1")], [], new Map([["r1", 1]]));
    expect(d).toEqual([{ id: "r1", data: { deleted: true } }]);
  });

  it("lê de volta e ignora tipo inválido ou apagada", () => {
    const list = assembleList(ruleSpec, [
      { id: "1", data: { a: "x", b: "y", type: "apart", deleted: false } },
      { id: "2", data: { a: "x", b: "y", type: "inimigos", deleted: false } },
      { id: "3", data: { a: "x", b: "y", type: "apart", deleted: true } },
    ]);
    expect(list).toEqual([{ id: "1", a: "x", b: "y", type: "apart" }]);
  });
});

describe("histórico", () => {
  const H = (id: string, savedAt: string, over: Partial<HistoryEntry> = {}): HistoryEntry => ({
    id,
    savedAt,
    teams: [[{ id: "p1", name: "Ana", isBeginner: false }], []],
    matches: [],
    ranking: [],
    ...over,
  });

  it("pelada nova vira documento com o JSON; sem mudança não gera nada", () => {
    const h = H("h1", "2026-03-01T10:00:00.000Z");
    const [op] = diffList(historySpec, [], [h], new Map());
    expect(op.id).toBe("h1");
    expect(op.data).toMatchObject({ savedAt: h.savedAt, deleted: false });
    expect(JSON.parse(op.data.json as string)).toEqual(h);
    expect(diffList(historySpec, [h], [{ ...h }], new Map())).toEqual([]);
  });

  it("editar um jogo grava o JSON novo; apagar vira lápide e desfazer revive", () => {
    const a = H("h1", "2026-03-01T10:00:00.000Z");
    const edited = H("h1", a.savedAt, {
      matches: [{ id: "0-0-0", round: 1, a: 0, b: 1, winner: 0 }],
    });
    const [ed] = diffList(historySpec, [a], [edited], new Map());
    expect(JSON.parse(ed.data.json as string).matches).toHaveLength(1);
    expect(diffList(historySpec, [a], [], new Map())).toEqual([
      { id: "h1", data: { deleted: true } },
    ]);
    const [back] = diffList(historySpec, [], [a], new Map());
    expect(back.data.deleted).toBe(false);
  });

  it("lê de volta com o mais recente primeiro; ignora apagados e JSON ruim", () => {
    const mk = (id: string, savedAt: string) => ({
      id,
      data: { json: JSON.stringify(H(id, savedAt)), savedAt, deleted: false },
    });
    const list = assembleList(historySpec, [
      mk("old", "2026-01-01T00:00:00.000Z"),
      mk("new", "2026-03-01T00:00:00.000Z"),
      { id: "gone", data: { json: "{}", savedAt: "x", deleted: true } },
      { id: "bad", data: { json: "{quebrado", savedAt: "x", deleted: false } },
      {
        id: "semtimes",
        data: { json: '{"savedAt":"2026-02-01T00:00:00.000Z"}', savedAt: "x", deleted: false },
      },
    ]);
    expect(list.map((h) => h.id)).toEqual(["new", "old"]);
  });
});
