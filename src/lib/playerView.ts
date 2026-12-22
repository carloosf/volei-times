import type { Player } from "./drawTeams";

/** Busca e ordenação da tabela de jogadores (versão de computador). */

export type PlayerSort = "order" | "name" | "present";
export type SortDir = "asc" | "desc";

/** Minúsculas e sem acento, para "joao" achar "João". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function filterPlayers(players: readonly Player[], query: string): Player[] {
  const q = fold(query);
  if (!q) return [...players];
  const nameOf = new Map(players.map((p) => [p.id, p.name]));
  return players.filter((p) => {
    if (fold(p.name).includes(q)) return true;
    // achar o convidado pelo nome do anfitrião também
    const host = p.invitedBy ? nameOf.get(p.invitedBy) : undefined;
    return host ? fold(host).includes(q) : false;
  });
}

export function sortPlayers(
  players: readonly Player[],
  by: PlayerSort,
  dir: SortDir = "asc",
): Player[] {
  const list = [...players];
  if (by === "name") {
    list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
  } else if (by === "present") {
    // presentes primeiro; dentro de cada grupo, a ordem de cadastro
    list.sort((a, b) => Number(b.present) - Number(a.present));
  }
  return dir === "desc" && by !== "order" ? list.reverse() : list;
}

/** Próximo clique no cabeçalho: mesma coluna inverte; coluna nova começa crescente. */
export function nextSort(
  cur: { by: PlayerSort; dir: SortDir },
  clicked: PlayerSort,
): { by: PlayerSort; dir: SortDir } {
  if (cur.by !== clicked) return { by: clicked, dir: "asc" };
  if (cur.dir === "asc") return { by: clicked, dir: "desc" };
  return { by: "order", dir: "asc" }; // terceiro clique volta à ordem de cadastro
}
