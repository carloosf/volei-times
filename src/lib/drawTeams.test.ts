import { describe, expect, it } from "vitest";
import {
  type Player,
  type TeamMember,
  buildBlocks,
  checkTeams,
  drawTeams,
  fillWithJokers,
  jokerTargetSize,
  moveMember,
  teamCountFromSize,
  toMember,
} from "./drawTeams";

let n = 0;
const mk = (name: string, o: Partial<Player> = {}): Player => ({
  id: `${name}-${n++}`,
  name,
  isBeginner: false,
  invitedBy: null,
  present: true,
  ...o,
});

const RUNS = 200;
const teamOf = (teams: Player[][], p: Player) => teams.findIndex((t) => t.includes(p));

describe("drawTeams", () => {
  it("sorteia apenas presentes", () => {
    const a = mk("A");
    const b = mk("B", { present: false });
    const c = mk("C");
    const { teams } = drawTeams([a, b, c], 2);
    const all = teams.flat();
    expect(all).toHaveLength(2);
    expect(all).not.toContain(b);
  });

  it("Regra 1: convidado sempre no mesmo time do anfitrião", () => {
    const host = mk("Host");
    const g1 = mk("G1", { invitedBy: host.id });
    const g2 = mk("G2", { invitedBy: host.id });
    const host2 = mk("Host2");
    const g3 = mk("G3", { invitedBy: host2.id });
    const others = ["a", "b", "c", "d", "e", "f"].map((x) => mk(x));
    const all = [host, g1, g2, host2, g3, ...others];
    for (let i = 0; i < RUNS; i++) {
      const { teams } = drawTeams(all, 3);
      expect(teamOf(teams, g1)).toBe(teamOf(teams, host));
      expect(teamOf(teams, g2)).toBe(teamOf(teams, host));
      expect(teamOf(teams, g3)).toBe(teamOf(teams, host2));
    }
  });

  it("convidado cujo anfitrião está ausente joga como bloco avulso", () => {
    const host = mk("Host", { present: false });
    const g = mk("G", { invitedBy: host.id });
    expect(buildBlocks([host, g])).toEqual([[g]]);
  });

  it("Regra 2: iniciantes em times distintos quando iniciantes <= times", () => {
    const b1 = mk("b1", { isBeginner: true });
    const b2 = mk("b2", { isBeginner: true });
    const b3 = mk("b3", { isBeginner: true });
    const host = mk("Host");
    const g = mk("G", { invitedBy: host.id, isBeginner: true }); // bloco com iniciante
    const others = ["a", "b", "c", "d", "e", "f", "g", "h"].map((x) => mk(x));
    const all = [b1, b2, b3, host, g, ...others];
    for (let i = 0; i < RUNS; i++) {
      const { teams, warnings } = drawTeams(all, 4);
      const counts = teams.map((t) => t.filter((p) => p.isBeginner).length);
      expect(Math.max(...counts)).toBeLessThanOrEqual(1);
      expect(warnings).toEqual([]);
    }
  });

  it("borda: mais iniciantes que times distribui no melhor cenário e avisa", () => {
    const beginners = Array.from({ length: 5 }, (_, i) => mk(`b${i}`, { isBeginner: true }));
    const others = Array.from({ length: 7 }, (_, i) => mk(`o${i}`));
    for (let i = 0; i < RUNS; i++) {
      const { teams, warnings } = drawTeams([...beginners, ...others], 3);
      const counts = teams.map((t) => t.filter((p) => p.isBeginner).length);
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
      expect(warnings.some((w) => w.includes("iniciantes"))).toBe(true);
    }
  });

  it("borda: anfitrião iniciante + convidado iniciante ficam juntos e avisa", () => {
    const host = mk("Host", { isBeginner: true });
    const g = mk("G", { isBeginner: true, invitedBy: host.id });
    const others = ["a", "b", "c", "d"].map((x) => mk(x));
    for (let i = 0; i < RUNS; i++) {
      const { teams, warnings } = drawTeams([host, g, ...others], 2);
      expect(teamOf(teams, g)).toBe(teamOf(teams, host));
      expect(warnings.some((w) => w.includes("convidado"))).toBe(true);
    }
  });

  it("equilibra tamanhos dos times", () => {
    const players = Array.from({ length: 13 }, (_, i) => mk(`p${i}`));
    for (let i = 0; i < 50; i++) {
      const sizes = drawTeams(players, 3).teams.map((t) => t.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it("sem presentes retorna vazio e limita times ao nº de jogadores", () => {
    expect(drawTeams([], 3).teams).toEqual([]);
    expect(drawTeams([mk("A"), mk("B")], 5).teams).toHaveLength(2);
  });
});

describe("coringas", () => {
  const m = (id: string): TeamMember => ({ id, name: id, isBeginner: false });

  it("completa até o tamanho com numeração contínua entre times", () => {
    const filled = fillWithJokers(
      [[m("a"), m("b"), m("c"), m("d")], [m("e"), m("f"), m("g")], [m("h")]],
      4,
    );
    expect(filled.map((t) => t.length)).toEqual([4, 4, 4]);
    expect(filled[1][filled[1].length - 1]).toMatchObject({ name: "Coringa 1", joker: true });
    expect(filled[2].slice(1).map((p) => p.name)).toEqual(["Coringa 2", "Coringa 3", "Coringa 4"]);
  });

  it("não altera os times originais nem times já completos", () => {
    const orig = [[m("a")], [m("b"), m("c")]];
    const filled = fillWithJokers(orig, 2);
    expect(orig[0]).toHaveLength(1);
    expect(filled[1].every((p) => !p.joker)).toBe(true);
  });

  it("tamanho alvo: por tamanho usa o valor; por qtd. de times usa o maior time", () => {
    const teams = [[1, 2, 3, 4, 5], [1, 2, 3], [1]];
    expect(jokerTargetSize("perTeam", 6, teams)).toBe(6);
    expect(jokerTargetSize("teams", 3, teams)).toBe(5);
    expect(jokerTargetSize("teams", 3, [])).toBe(0);
  });

  it("coringas não entram no sorteio (só jogadores presentes)", () => {
    const players = Array.from({ length: 5 }, (_, i) => mk(`p${i}`));
    const { teams } = drawTeams(players, 2);
    const filled = fillWithJokers(
      teams.map((t) => t.map(toMember)),
      4,
    );
    expect(filled.flat().filter((p) => !p.joker)).toHaveLength(5);
  });
});

describe("teamCountFromSize", () => {
  it("arredonda para cima", () => {
    expect(teamCountFromSize(12, 6)).toBe(2);
    expect(teamCountFromSize(13, 4)).toBe(4);
    expect(teamCountFromSize(0, 4)).toBe(1);
  });
});

describe("moveMember", () => {
  const m = (id: string): TeamMember => ({ id, name: id, isBeginner: false });
  const teams = [[m("a"), m("b")], [m("c")]];

  it("move para outro time sem mutar o original", () => {
    const out = moveMember(teams, { team: 0, index: 0 }, 1);
    expect(out.map((t) => t.map((x) => x.id))).toEqual([["b"], ["c", "a"]]);
    expect(teams[0]).toHaveLength(2);
  });

  it("troca dois jogadores de lugar", () => {
    const out = moveMember(teams, { team: 0, index: 1 }, 1, { team: 1, index: 0 });
    expect(out.map((t) => t.map((x) => x.id))).toEqual([["a", "c"], ["b"]]);
  });

  it("ignora posições inválidas", () => {
    expect(moveMember(teams, { team: 5, index: 0 }, 1)).toEqual(teams);
    expect(moveMember(teams, { team: 0, index: 0 }, 9)).toEqual(teams);
  });
});

describe("checkTeams", () => {
  const p = (id: string, o: Partial<Player> = {}): Player => ({
    id,
    name: id,
    isBeginner: false,
    invitedBy: null,
    present: true,
    ...o,
  });
  it("avisa quando convidado e anfitrião ficam separados ou há 2 iniciantes juntos", () => {
    const players = [
      p("ana"),
      p("bia", { invitedBy: "ana" }),
      p("x", { isBeginner: true }),
      p("y", { isBeginner: true }),
    ];
    const teams: TeamMember[][] = [
      [
        { id: "ana", name: "ana", isBeginner: false },
        { id: "x", name: "x", isBeginner: true },
        { id: "y", name: "y", isBeginner: true },
      ],
      [{ id: "bia", name: "bia", isBeginner: false }],
    ];
    const w = checkTeams(teams, players);
    expect(w).toHaveLength(2);
    expect(w[0]).toContain("bia");
    expect(w[1]).toContain("2 iniciantes");
    expect(checkTeams([[teams[0][0], teams[1][0]]], players)).toEqual([]);
  });
});

describe("regras entre jogadores", () => {
  const group = () => ["A", "B", "C", "D", "E", "F", "G", "H"].map((x) => mk(x));

  it("juntos: os dois sempre caem no mesmo time", () => {
    const ps = group();
    const rules = [{ id: "r", a: ps[0].id, b: ps[5].id, type: "together" as const }];
    for (let i = 0; i < RUNS; i++) {
      const { teams, warnings } = drawTeams(ps, 4, Math.random, rules);
      expect(teamOf(teams, ps[0])).toBe(teamOf(teams, ps[5]));
      expect(warnings).toEqual([]);
    }
  });

  it("separados: nunca caem no mesmo time quando é possível", () => {
    const ps = group();
    const rules = [
      { id: "r1", a: ps[0].id, b: ps[1].id, type: "apart" as const },
      { id: "r2", a: ps[2].id, b: ps[3].id, type: "apart" as const },
    ];
    for (let i = 0; i < RUNS; i++) {
      const { teams, warnings } = drawTeams(ps, 2, Math.random, rules);
      expect(teamOf(teams, ps[0])).not.toBe(teamOf(teams, ps[1]));
      expect(teamOf(teams, ps[2])).not.toBe(teamOf(teams, ps[3]));
      expect(warnings).toEqual([]);
    }
  });

  it("avisa quando as regras são impossíveis (separar jogadores que ficam juntos)", () => {
    const [a, b, ...rest] = group();
    const rules = [
      { id: "r1", a: a.id, b: b.id, type: "together" as const },
      { id: "r2", a: a.id, b: b.id, type: "apart" as const },
    ];
    const { warnings } = drawTeams([a, b, ...rest], 2, Math.random, rules);
    expect(warnings.some((w) => w.includes("separar"))).toBe(true);
  });

  it("ignora regras com jogador ausente", () => {
    const [a, b, c] = group();
    b.present = false;
    const rules = [{ id: "r", a: a.id, b: b.id, type: "together" as const }];
    const { teams, warnings } = drawTeams([a, b, c], 2, Math.random, rules);
    expect(teams.flat()).toHaveLength(2);
    expect(warnings).toEqual([]);
  });

  it("buildBlocks une o anfitrião com o 'juntos' em um bloco só", () => {
    const [a, b, c, d] = group();
    const guest = mk("Conv", { invitedBy: a.id });
    const rules = [{ id: "r", a: guest.id, b: c.id, type: "together" as const }];
    const blocks = buildBlocks([a, b, c, d, guest], rules);
    const big = blocks.find((bl) => bl.includes(a));
    expect(big?.map((p) => p.name).sort()).toEqual(["A", "C", "Conv"]);
  });
});
