import { describe, expect, it } from "vitest";
import type { Player } from "./drawTeams";
import { filterPlayers, fold, nextSort, sortPlayers } from "./playerView";

const P = (id: string, name: string, over: Partial<Player> = {}): Player => ({
  id,
  name,
  isBeginner: false,
  invitedBy: null,
  present: true,
  ...over,
});
const list = [
  P("1", "Zeca"),
  P("2", "João", { present: false }),
  P("3", "Ana"),
  P("4", "Bia (amiga da Ana)", { invitedBy: "3" }),
];

describe("busca", () => {
  it("ignora acento e maiúsculas", () => {
    expect(fold("  JOÃO ")).toBe("joao");
    expect(filterPlayers(list, "joao").map((p) => p.id)).toEqual(["2"]);
    expect(filterPlayers(list, "ZE").map((p) => p.id)).toEqual(["1"]);
  });
  it("busca vazia devolve todos; o convidado aparece pela busca do anfitrião", () => {
    expect(filterPlayers(list, "  ")).toHaveLength(4);
    expect(filterPlayers(list, "ana").map((p) => p.id)).toEqual(["3", "4"]);
    expect(filterPlayers(list, "xyz")).toEqual([]);
  });
  it("não altera a lista original", () => {
    const copy = [...list];
    filterPlayers(list, "a");
    expect(list).toEqual(copy);
  });
});

describe("ordenação", () => {
  it("por nome, com acento e nos dois sentidos", () => {
    expect(sortPlayers(list, "name").map((p) => p.name)).toEqual([
      "Ana",
      "Bia (amiga da Ana)",
      "João",
      "Zeca",
    ]);
    expect(sortPlayers(list, "name", "desc")[0].name).toBe("Zeca");
  });
  it("por presença: presentes primeiro, mantendo a ordem de cadastro", () => {
    expect(sortPlayers(list, "present").map((p) => p.id)).toEqual(["1", "3", "4", "2"]);
    expect(sortPlayers(list, "present", "desc").map((p) => p.id)[0]).toBe("2");
  });
  it("ordem de cadastro ignora a direção", () => {
    expect(sortPlayers(list, "order", "desc").map((p) => p.id)).toEqual(["1", "2", "3", "4"]);
  });
  it("cliques no cabeçalho: crescente, decrescente e volta ao cadastro", () => {
    let s = { by: "order", dir: "asc" } as ReturnType<typeof nextSort>;
    s = nextSort(s, "name");
    expect(s).toEqual({ by: "name", dir: "asc" });
    s = nextSort(s, "name");
    expect(s).toEqual({ by: "name", dir: "desc" });
    s = nextSort(s, "name");
    expect(s).toEqual({ by: "order", dir: "asc" });
    expect(nextSort({ by: "name", dir: "desc" }, "present")).toEqual({ by: "present", dir: "asc" });
  });
});
