export interface Match {
  id: string;
  /** rodada (1-based, contínua entre turnos) */
  round: number;
  a: number;
  b: number;
  /** índice do time vencedor, ou null se ainda não jogou */
  winner: number | null;
  /** placar (modo placar): pontos do time `a` e do time `b` */
  scoreA?: number;
  scoreB?: number;
}

export interface Standing {
  team: number;
  played: number;
  wins: number;
  losses: number;
  /** pontos marcados / sofridos (só em jogos com placar) */
  pf: number;
  pa: number;
}

/** Alguém atingiu (ou passou) a meta. É só uma referência: nunca bloqueia o placar. */
export function isSetWon(scoreA: number, scoreB: number, target: number): boolean {
  return Math.max(scoreA, scoreB) >= target;
}

/**
 * Jogo "ao vivo": o escolhido (se ainda estiver em aberto) ou o próximo pendente.
 * Retorna undefined quando todos os jogos terminaram.
 */
export function liveMatch(matches: readonly Match[], activeId: string | null): Match | undefined {
  const pending = matches.filter((m) => m.winner === null);
  return pending.find((m) => m.id === activeId) ?? pending[0];
}

/** Já há algum vencedor ou placar lançado? */
export function hasResults(matches: readonly Match[]): boolean {
  return matches.some((m) => m.winner !== null || (m.scoreA ?? 0) > 0 || (m.scoreB ?? 0) > 0);
}

/** Nº de rodadas de um turno completo (todos contra todos). */
export function roundsPerCycle(teamCount: number): number {
  if (teamCount < 2) return 0;
  return teamCount % 2 === 0 ? teamCount - 1 : teamCount;
}

/**
 * Um turno "todos contra todos" (método do círculo).
 * Cada time joga no máximo uma vez por rodada; com nº ímpar de times,
 * um time folga por rodada, então todos terminam o turno com o mesmo nº de jogos.
 * `cycle` (0, 1, 2…) numera os turnos seguintes e alterna mandante/visitante.
 */
export function roundRobin(teamCount: number, cycle = 0): Match[] {
  if (teamCount < 2) return [];
  const slots: number[] = Array.from({ length: teamCount }, (_, i) => i);
  if (slots.length % 2) slots.push(-1); // folga
  const m = slots.length;
  const perCycle = m - 1;
  const matches: Match[] = [];

  for (let r = 0; r < perCycle; r++) {
    for (let i = 0; i < m / 2; i++) {
      const x = slots[i];
      const y = slots[m - 1 - i];
      if (x < 0 || y < 0) continue;
      const flip = (cycle + i + r) % 2 === 1;
      matches.push({
        id: `${cycle}-${r}-${i}`,
        round: cycle * perCycle + r + 1,
        a: flip ? y : x,
        b: flip ? x : y,
        winner: null,
      });
    }
    // gira todos menos o primeiro
    slots.splice(1, 0, slots.pop() as number);
  }
  return matches;
}

/** Quantos turnos completos já foram gerados. */
export function cyclesGenerated(teamCount: number, matches: readonly Match[]): number {
  const per = roundsPerCycle(teamCount);
  if (!per || !matches.length) return 0;
  return Math.ceil(Math.max(...matches.map((m) => m.round)) / per);
}

export function standings(teamCount: number, matches: readonly Match[]): Standing[] {
  const rows: Standing[] = Array.from({ length: teamCount }, (_, team) => ({
    team,
    played: 0,
    wins: 0,
    losses: 0,
    pf: 0,
    pa: 0,
  }));
  for (const m of matches) {
    if (m.winner === null) continue;
    const loser = m.winner === m.a ? m.b : m.a;
    rows[m.winner].played++;
    rows[m.winner].wins++;
    rows[loser].played++;
    rows[loser].losses++;
    if (m.scoreA !== undefined && m.scoreB !== undefined) {
      rows[m.a].pf += m.scoreA;
      rows[m.a].pa += m.scoreB;
      rows[m.b].pf += m.scoreB;
      rows[m.b].pa += m.scoreA;
    }
  }
  const pct = (s: Standing) => (s.played ? s.wins / s.played : 0);
  const diff = (s: Standing) => s.pf - s.pa;
  return rows.sort(
    (x, y) =>
      y.wins - x.wins ||
      pct(y) - pct(x) ||
      diff(y) - diff(x) ||
      x.losses - y.losses ||
      x.team - y.team,
  );
}
