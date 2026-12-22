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

export interface MatchPatch {
  winner?: number | null;
  /** null apaga o placar */
  scoreA?: number | null;
  scoreB?: number | null;
}

/**
 * Corrige um jogo de uma pelada salva e recalcula o ranking.
 * Se o placar dos dois lados ficar definido e diferente (e o vencedor não foi passado),
 * o vencedor passa a ser o lado com mais pontos.
 */
export function updateEntryMatch(
  entry: HistoryEntry,
  matchId: string,
  patch: MatchPatch,
): HistoryEntry {
  const matches = entry.matches.map((m) => {
    if (m.id !== matchId) return m;
    const next: Match = { ...m };
    if (patch.scoreA !== undefined) next.scoreA = patch.scoreA ?? undefined;
    if (patch.scoreB !== undefined) next.scoreB = patch.scoreB ?? undefined;
    if (patch.winner !== undefined) {
      next.winner = patch.winner;
    } else if (
      next.scoreA !== undefined &&
      next.scoreB !== undefined &&
      next.scoreA !== next.scoreB
    ) {
      next.winner = next.scoreA > next.scoreB ? next.a : next.b;
    }
    return next;
  });
  return { ...entry, matches, ranking: standings(entry.teams.length, matches) };
}

export interface HistoryFilter {
  /** parte do nome de um jogador */
  query: string;
  /** só as peladas dos últimos N dias (null = todas) */
  days: number | null;
}

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function filterHistory(
  list: readonly HistoryEntry[],
  filter: HistoryFilter,
  now: Date = new Date(),
): HistoryEntry[] {
  const q = norm(filter.query);
  const since = filter.days === null ? null : now.getTime() - filter.days * 86_400_000;
  return list.filter((e) => {
    if (since !== null && new Date(e.savedAt).getTime() < since) return false;
    if (!q) return true;
    return e.teams.some((t) => t.some((p) => !p.joker && norm(p.name).includes(q)));
  });
}
