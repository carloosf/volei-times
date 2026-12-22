import { useEffect, useState } from "react";
import type { Player, TeamMember } from "./drawTeams";
import type { Match } from "./schedule";
import { type TeamMeta, teamName } from "./teams";

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** useState persistido em localStorage. */
export function useStored<T>(key: string, initial: () => T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      /* ignora dados corrompidos */
    }
    return initial();
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage cheio/indisponível */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

/** Aceita uma lista com um nome por linha; remove marcadores ("1.", "-", "•") e duplicados. */
export function parseNames(text: string, existing: readonly string[] = []): string[] {
  const seen = new Set(existing.map((n) => n.trim().toLowerCase()));
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const name = line.replace(/^\s*(?:\d+\s*[.)\-:]|[-*•·])\s*/, "").trim();
    const key = name.toLowerCase();
    if (name && !seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }
  return out;
}

export function samplePlayers(): Player[] {
  const mk = (name: string, o: Partial<Player> = {}): Player => ({
    id: uid(),
    name,
    isBeginner: false,
    invitedBy: null,
    present: true,
    ...o,
  });
  const ana = mk("Ana");
  const gui = mk("Gui");
  return [
    ana,
    mk("Bia (amiga da Ana)", { isBeginner: true, invitedBy: ana.id }),
    mk("Carlos"),
    mk("Duda", { isBeginner: true }),
    mk("Edu", { isBeginner: true }),
    mk("Fernanda"),
    gui,
    mk("Hugo (irmão do Gui)", { invitedBy: gui.id }),
    mk("Iara"),
    mk("João"),
    mk("Kaká"),
    mk("Lia"),
  ];
}

export interface SavedDraw {
  teams: TeamMember[][];
  warnings: string[];
  /** jogos e resultados do sorteio atual (todos contra todos) */
  matches?: Match[];
  /** nome e cor de cada time (opcional; padrão "Time N") */
  meta?: TeamMeta[];
}

export function formatForWhatsApp(draw: SavedDraw): string {
  const lines = ["🏐 *Times da pelada*", ""];
  draw.teams.forEach((team, i) => {
    lines.push(`*${teamName(draw.meta, i)}* (${team.length})`);
    for (const p of team)
      lines.push(`• ${p.joker ? "🃏 " : ""}${p.name}${p.isBeginner ? " 🔰" : ""}`);
    lines.push("");
  });
  return lines.join("\n").trim();
}

/** Lista de jogadores para compartilhar: confirmados numerados e ausentes. */
export function formatPlayerList(players: readonly Player[]): string {
  const present = players.filter((p) => p.present);
  const absent = players.filter((p) => !p.present);
  const tag = (p: Player) => `${p.name}${p.isBeginner ? " 🔰" : ""}`;
  const lines = ["🏐 *Lista da pelada*", "", `*Confirmados (${present.length})*`];
  present.forEach((p, i) => lines.push(`${i + 1}. ${tag(p)}`));
  if (absent.length) {
    lines.push("", `*Ausentes (${absent.length})*`);
    for (const p of absent) lines.push(`• ${tag(p)}`);
  }
  return lines.join("\n");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }
}
