import { describe, expect, it } from "vitest";
import { type Match, roundRobin } from "../schedule";
import type { SavedDraw } from "../utils";
import {
  assembleDraw,
  diffMatchEvents,
  ensureDrawId,
  parseStructure,
  structureJson,
} from "./drawSync";
import { EventClock, foldMatches } from "./matchEvents";

let n = 0;
const clock = (c = "x") =>
  new EventClock(
    c,
    () => `e${n++}`,
    () => 5000,
  );
const D = "d1";
const M = (d: SavedDraw): Match[] => d.matches ?? [];

const draw = (extra: Partial<SavedDraw> = {}): SavedDraw => ({
  drawId: D,
  teams: [[], [], []],
  warnings: ["aviso"],
  matches: roundRobin(3, 0),
  ...extra,
});

/** aplica a mudança "antes → depois" via eventos e confere que o fold reproduz o "depois" */
const roundTrip = (
  before: SavedDraw,
  after: SavedDraw,
  prior: ReturnType<typeof diffMatchEvents> = [],
) => {
  const ev = [
    ...prior,
    ...diffMatchEvents(3, D, before.matches ?? [], after.matches ?? [], clock()),
  ];
  return foldMatches(3, D, ev);
};

describe("diffMatchEvents", () => {
  it("sem mudança, sem eventos", () => {
    const d = draw();
    expect(diffMatchEvents(3, D, d.matches ?? [], d.matches ?? [], clock())).toEqual([]);
  });

  it("ponto, vencedor, inversão e novo turno viram eventos que recompõem o estado", () => {
    const b = draw();
    const ms = [...roundRobin(3, 0), ...roundRobin(3, 1)];
    ms[0] = { ...ms[0], scoreA: 3, scoreB: 1, winner: ms[0].a };
    ms[1] = { ...ms[1], a: ms[1].b, b: ms[1].a, scoreA: 2, scoreB: 0 };
    const out = roundTrip(b, { ...b, matches: ms });
    expect(out).toHaveLength(ms.length);
    expect(out[0]).toMatchObject({ scoreA: 3, scoreB: 1, winner: ms[0].a });
    expect(out[1]).toMatchObject({ a: ms[1].a, b: ms[1].b, scoreA: 2, scoreB: 0 });
  });

  it("clique de +1 gera delta 1 e o de -1 gera delta -1", () => {
    const b = draw();
    const up = draw({ matches: [{ ...M(b)[0], scoreA: 1 }, ...M(b).slice(1)] });
    const e = diffMatchEvents(3, D, M(b), M(up), clock());
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ type: "point", delta: 1, team: M(b)[0].a });
    const down = diffMatchEvents(3, D, M(up), M(b), clock());
    expect(down[0]).toMatchObject({ type: "point", delta: -1 });
  });

  it("zerar vários jogos vira um evento 'reset' só e desfazer restaura os resultados", () => {
    const blank = draw();
    const withRes = draw({
      matches: M(blank).map((m, i) => (i < 2 ? { ...m, scoreA: 15, scoreB: 7, winner: m.a } : m)),
    });
    const c = clock();
    const apply = diffMatchEvents(3, D, M(blank), M(withRes), c);
    const zero = diffMatchEvents(3, D, M(withRes), M(blank), c);
    expect(zero.filter((e) => e.type === "reset")).toHaveLength(1);
    expect(foldMatches(3, D, apply)[0].winner).toBe(M(withRes)[0].a);
    const folded = foldMatches(3, D, [...apply, ...zero]);
    expect(folded.every((m) => m.winner === null && m.scoreA === undefined)).toBe(true);
    const undo = diffMatchEvents(3, D, M(blank), M(withRes), c);
    expect(foldMatches(3, D, [...apply, ...zero, ...undo])[0]).toMatchObject({
      scoreA: 15,
      scoreB: 7,
    });
  });

  it("desfazer o único resultado é ajuste pontual (não usa reset)", () => {
    const m0 = M(draw())[0];
    const one = [{ ...m0, scoreA: 1 }, ...M(draw()).slice(1)];
    const e = diffMatchEvents(3, D, one, M(draw()), clock());
    expect(e.some((x) => x.type === "reset")).toBe(false);
  });

  it("reabrir um jogo (winner → null) gera evento de vencedor nulo", () => {
    const m0 = M(draw())[0];
    const won = [{ ...m0, winner: m0.a }, ...M(draw()).slice(1)];
    const e = diffMatchEvents(3, D, won, M(draw()), clock());
    expect(e).toEqual([expect.objectContaining({ type: "winner", winner: null })]);
  });
});

describe("estrutura do sorteio", () => {
  it("ensureDrawId só cria o id quando falta", () => {
    expect(ensureDrawId({ teams: [], warnings: [] }).drawId).toBeTruthy();
    const d = draw();
    expect(ensureDrawId(d)).toBe(d);
  });

  it("structureJson não leva os jogos e parseStructure lê de volta", () => {
    const d = draw({ meta: [{ name: "Azuis", color: "#00f" }] });
    const json = structureJson(d);
    expect(json).not.toContain("matches");
    expect(parseStructure(json)).toEqual({
      drawId: D,
      teams: d.teams,
      warnings: ["aviso"],
      meta: d.meta,
    });
  });

  it("dado ruim vira null", () => {
    expect(parseStructure("{")).toBeNull();
    expect(parseStructure('{"teams":[]}')).toBeNull();
    expect(parseStructure('{"drawId":"a"}')).toBeNull();
  });

  it("assembleDraw junta estrutura e eventos; sem estrutura é null", () => {
    expect(assembleDraw(null, [])).toBeNull();
    const s = parseStructure(structureJson(draw()));
    const out = assembleDraw(s, []) as SavedDraw;
    expect(out.matches).toHaveLength(roundRobin(3, 0).length);
  });
});
