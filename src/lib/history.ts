import type { TeamMember } from "./drawTeams";
import { type Match, type Standing, standings } from "./schedule";
import { type TeamMeta, teamName } from "./teams";

export const HISTORY_LIMIT = 50;

export interface HistoryEntry {
  id: string;
  /** data/hora ISO do encerramento */
  savedAt: string;
  teams: TeamMember[][];
  matches: Match[];
  ranking: Standing[];
  /** nome e cor dos times (ausente em peladas antigas) */
  meta?: TeamMeta[];
}

export function makeEntry(
  id: string,
  teams: TeamMember[][],
  matches: Match[],
  now: Date = new Date(),
  meta?: TeamMeta[],
): HistoryEntry {
  return {
    id,
    savedAt: now.toISOString(),
    teams,
    matches,
    ranking: standings(teams.length, matches),
    ...(meta?.length ? { meta } : {}),
  };
}

/** Insere no topo (mais recente primeiro) e mantém só as últimas HISTORY_LIMIT. */
export function addEntry(list: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...list].slice(0, HISTORY_LIMIT);
}

const pad = (n: number) => String(n).padStart(2, "0");

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const MEDALS = ["🥇", "🥈", "🥉"];

/** Resumo para WhatsApp: ranking + times. */
export function formatHistorySummary(entry: HistoryEntry): string {
  const lines = [`🏐 *Pelada de ${formatDateTime(entry.savedAt)}*`, ""];
  if (entry.ranking.some((r) => r.played > 0)) {
    lines.push("🏆 *Ranking*");
    entry.ranking.forEach((r, i) => {
      const diff = r.pf - r.pa;
      const saldo = r.pf + r.pa > 0 ? ` (saldo ${diff > 0 ? "+" : ""}${diff})` : "";
      lines.push(
        `${MEDALS[i] ?? `${i + 1}º`} ${teamName(entry.meta, r.team)} — ${r.wins}V ${r.losses}D${saldo}`,
      );
    });
    lines.push("");
  }
  entry.teams.forEach((team, i) => {
    lines.push(`*${teamName(entry.meta, i)}* (${team.length})`);
    for (const p of team)
      lines.push(`• ${p.joker ? "🃏 " : ""}${p.name}${p.isBeginner ? " 🔰" : ""}`);
    lines.push("");
  });
  return lines.join("\n").trim();
}
