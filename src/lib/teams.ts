/** Cores de identificação dos times (cores de sistema do iOS). */
export const TEAM_COLORS = [
  "#007aff",
  "#34c759",
  "#ff9500",
  "#ff3b30",
  "#af52de",
  "#5ac8fa",
  "#ffcc00",
  "#ff2d55",
] as const;

export const MAX_TEAM_NAME = 20;

/** Personalização de um time. Campos ausentes caem nos valores padrão. */
export interface TeamMeta {
  name?: string;
  color?: string;
}

export interface TeamInfo {
  name: string;
  color: string;
}

/** Nome e cor efetivos do time `i` (0-based), com padrão "Time N" e cor da paleta. */
export function teamInfo(meta: readonly (TeamMeta | undefined)[] | undefined, i: number): TeamInfo {
  const m = meta?.[i];
  const name = m?.name?.trim();
  return {
    name: name ? name : `Time ${i + 1}`,
    color: m?.color || TEAM_COLORS[i % TEAM_COLORS.length],
  };
}

export const teamName = (meta: readonly (TeamMeta | undefined)[] | undefined, i: number) =>
  teamInfo(meta, i).name;

/** Devolve uma cópia de `meta` com o time `i` alterado (preenche lacunas com {}). */
export function setTeamMeta(
  meta: readonly (TeamMeta | undefined)[] | undefined,
  i: number,
  patch: TeamMeta,
): TeamMeta[] {
  const out: TeamMeta[] = Array.from({ length: Math.max(meta?.length ?? 0, i + 1) }, (_, k) => ({
    ...(meta?.[k] ?? {}),
  }));
  const next = { ...out[i], ...patch };
  if (next.name !== undefined) next.name = next.name.slice(0, MAX_TEAM_NAME);
  out[i] = next;
  return out;
}

/** Mantém a personalização ao sortear de novo, ajustando ao novo nº de times. */
export function carryMeta(
  meta: readonly (TeamMeta | undefined)[] | undefined,
  teamCount: number,
): TeamMeta[] | undefined {
  if (!meta?.length) return undefined;
  return Array.from({ length: teamCount }, (_, i) => ({ ...(meta[i] ?? {}) }));
}
