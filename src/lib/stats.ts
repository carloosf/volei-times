import type { HistoryEntry } from "./history";

export interface PlayerStat {
  id: string;
  name: string;
  /** peladas em que esteve em algum time */
  peladas: number;
  /** % das peladas do período em que esteve presente */
  attendancePct: number;
  /** jogos disputados (só os que têm vencedor) */
  games: number;
  wins: number;
  losses: number;
  /** vitórias / jogos (0 se não jogou) */
  winPct: number;
}

export type StatSort = "wins" | "winPct" | "peladas";

/**
 * Estatísticas por jogador a partir das peladas salvas (coringas não contam).
 * Os jogadores são identificados pelo id; o nome mostrado é o da pelada mais recente
 * (o histórico vem do mais novo para o mais antigo).
 */
export function playerStats(
  history: readonly HistoryEntry[],
  sort: StatSort = "wins",
): PlayerStat[] {
  const map = new Map<string, PlayerStat>();
  const get = (id: string, name: string): PlayerStat => {
    let s = map.get(id);
    if (!s) {
      s = { id, name, peladas: 0, attendancePct: 0, games: 0, wins: 0, losses: 0, winPct: 0 };
      map.set(id, s);
    }
    return s;
  };

  for (const e of history) {
    for (const team of e.teams) {
      for (const p of team) if (!p.joker) get(p.id, p.name).peladas++;
    }
    for (const m of e.matches) {
      if (m.winner === null) continue;
      const loser = m.winner === m.a ? m.b : m.a;
      for (const p of e.teams[m.winner] ?? []) if (!p.joker) get(p.id, p.name).wins++;
      for (const p of e.teams[loser] ?? []) if (!p.joker) get(p.id, p.name).losses++;
    }
  }

  const total = history.length;
  const rows = [...map.values()].map((s) => {
    const games = s.wins + s.losses;
    return {
      ...s,
      games,
      attendancePct: total ? Math.round((s.peladas / total) * 100) : 0,
      winPct: games ? Math.round((s.wins / games) * 100) : 0,
    };
  });

  const by: Record<StatSort, (s: PlayerStat) => number[]> = {
    wins: (s) => [s.wins, s.winPct, s.peladas],
    winPct: (s) => [s.winPct, s.games, s.wins],
    peladas: (s) => [s.peladas, s.wins, s.winPct],
  };
  return rows.sort((a, b) => {
    const ka = by[sort](a);
    const kb = by[sort](b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return a.name.localeCompare(b.name, "pt-BR");
  });
}
