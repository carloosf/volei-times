import { type PairRule, activeRules, pairKey } from "./rules";

/** Configuração do sorteio: por quantidade de times ou por jogadores por time. */
export interface DrawConfig {
  mode: "teams" | "perTeam";
  value: number;
}

export interface Player {
  id: string;
  name: string;
  isBeginner: boolean;
  /** id do anfitrião (null = não é convidado de ninguém) */
  invitedBy: string | null;
  present: boolean;
}

export interface DrawResult {
  teams: Player[][];
  warnings: string[];
}

export type Rng = () => number;

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Agrupa presentes em blocos indivisíveis: anfitrião + convidados. */
export function buildBlocks(
  players: readonly Player[],
  rules: readonly PairRule[] = [],
): Player[][] {
  const present = players.filter((p) => p.present);
  const byId = new Map(present.map((p) => [p.id, p]));

  const rootOf = (p: Player): string => {
    const seen = new Set<string>();
    let cur = p;
    while (cur.invitedBy && byId.has(cur.invitedBy) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = byId.get(cur.invitedBy) as Player;
    }
    return cur.id;
  };

  const groups = new Map<string, Player[]>();
  for (const p of present) {
    const root = rootOf(p);
    const list = groups.get(root);
    if (list) list.push(p);
    else groups.set(root, [p]);
  }
  // anfitrião sempre primeiro no bloco
  let blocks = [...groups.entries()].map(([root, list]) =>
    [...list].sort((a, b) => Number(b.id === root) - Number(a.id === root)),
  );

  // regras "juntos": une os blocos dos dois jogadores
  for (const r of activeRules(
    rules.filter((x) => x.type === "together"),
    new Set(byId.keys()),
  )) {
    const ia = blocks.findIndex((b) => b.some((p) => p.id === r.a));
    const ib = blocks.findIndex((b) => b.some((p) => p.id === r.b));
    if (ia === ib || ia < 0 || ib < 0) continue;
    const merged = [...blocks[ia], ...blocks[ib]];
    blocks = blocks.filter((_, i) => i !== ia && i !== ib);
    blocks.push(merged);
  }
  return blocks;
}

const beginnersIn = (block: readonly Player[]) => block.filter((p) => p.isBeginner).length;

function pickRandom<T>(items: T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

/** Índices dos times que minimizam a chave dada (empates mantidos). */
function argminTeams(
  count: number,
  key: (i: number) => [number, number],
  allowed: (i: number) => boolean = () => true,
): number[] {
  let best: number[] = [];
  let bestKey: [number, number] | null = null;
  for (let i = 0; i < count; i++) {
    if (!allowed(i)) continue;
    const k = key(i);
    if (!bestKey || k[0] < bestKey[0] || (k[0] === bestKey[0] && k[1] < bestKey[1])) {
      bestKey = k;
      best = [i];
    } else if (k[0] === bestKey[0] && k[1] === bestKey[1]) {
      best.push(i);
    }
  }
  return best;
}

export function drawTeams(
  players: readonly Player[],
  teamCount: number,
  rng: Rng = Math.random,
  rules: readonly PairRule[] = [],
): DrawResult {
  const blocks = buildBlocks(players, rules);
  const total = blocks.reduce((s, b) => s + b.length, 0);
  const warnings: string[] = [];
  if (total === 0) return { teams: [], warnings };

  const k = Math.max(1, Math.min(Math.floor(teamCount) || 1, total));
  const teams: Player[][] = Array.from({ length: k }, () => []);
  const teamBeginners: number[] = Array.from({ length: k }, () => 0);

  // regras "separados": um bloco não entra num time que já tem alguém separado dele
  const apart = new Set(rules.filter((r) => r.type === "apart").map((r) => pairKey(r.a, r.b)));
  const clashes = (t: number, block: readonly Player[]) =>
    apart.size > 0 && teams[t].some((x) => block.some((y) => apart.has(pairKey(x.id, y.id))));
  // sem time livre de conflito, cai no critério normal (e o aviso final avisa)
  const choose = (block: readonly Player[], key: (i: number) => [number, number]) => {
    const free = argminTeams(k, key, (i) => !clashes(i, block));
    return pickRandom(free.length ? free : argminTeams(k, key), rng);
  };

  // 1) Blocos com iniciante: embaralha, depois os que têm mais iniciantes vão primeiro.
  const withBeginner = shuffle(
    blocks.filter((b) => beginnersIn(b) > 0),
    rng,
  ).sort((a, b) => beginnersIn(b) - beginnersIn(a));

  for (const block of withBeginner) {
    const t = choose(block, (i) => [teamBeginners[i], teams[i].length]);
    teams[t].push(...block);
    teamBeginners[t] += beginnersIn(block);
  }

  // 2) Demais blocos: maior → menor (embaralhado entre iguais), no time mais vazio.
  const rest = shuffle(
    blocks.filter((b) => beginnersIn(b) === 0),
    rng,
  ).sort((a, b) => b.length - a.length);

  for (const block of rest) {
    teams[choose(block, (i) => [teams[i].length, 0])].push(...block);
  }

  // Avisos
  const totalBeginners = players.filter((p) => p.present && p.isBeginner).length;
  if (totalBeginners > k) {
    warnings.push(
      `Há ${totalBeginners} iniciantes para ${k} times: alguns times terão mais de um iniciante.`,
    );
  }
  if (blocks.some((b) => beginnersIn(b) > 1)) {
    warnings.push("Anfitrião e convidado iniciantes ficam juntos (convidado tem prioridade).");
  }

  warnings.push(
    ...ruleWarnings(
      teams.map((t) => t.map(toMember)),
      players,
      rules,
    ),
  );

  return { teams, warnings };
}

/** Avisos das regras "juntos"/"separados" que não foram cumpridas nos times montados. */
export function ruleWarnings(
  teams: readonly TeamMember[][],
  players: readonly Player[],
  rules: readonly PairRule[],
): string[] {
  const teamOf = new Map<string, number>();
  teams.forEach((t, i) => {
    for (const m of t) teamOf.set(m.id, i);
  });
  const nameById = new Map(players.map((p) => [p.id, p.name]));
  const out: string[] = [];
  for (const r of rules) {
    const a = teamOf.get(r.a);
    const b = teamOf.get(r.b);
    if (a === undefined || b === undefined) continue;
    const names = `${nameById.get(r.a)} e ${nameById.get(r.b)}`;
    if (r.type === "apart" && a === b) out.push(`Não foi possível separar ${names}.`);
    if (r.type === "together" && a !== b) out.push(`${names} deveriam ficar juntos.`);
  }
  return out;
}

/** Integrante de um time já sorteado (jogador real ou coringa). */
export interface TeamMember {
  id: string;
  name: string;
  isBeginner: boolean;
  joker?: boolean;
}

export const toMember = (p: Player): TeamMember => ({
  id: p.id,
  name: p.name,
  isBeginner: p.isBeginner,
});

/**
 * Completa times menores que `size` com "Coringa 1", "Coringa 2"…
 * (numeração contínua entre todos os times). Não altera os times originais.
 */
export function fillWithJokers(teams: readonly TeamMember[][], size: number): TeamMember[][] {
  let n = 0;
  return teams.map((team) => {
    const filled = [...team];
    while (filled.length < size) {
      n++;
      filled.push({ id: `joker-${n}`, name: `Coringa ${n}`, isBeginner: false, joker: true });
    }
    return filled;
  });
}

/** Tamanho alvo dos times: o configurado (por tamanho) ou o do maior time (por qtd. de times). */
export function jokerTargetSize(
  mode: "teams" | "perTeam",
  value: number,
  teams: readonly unknown[][],
): number {
  return mode === "perTeam" ? value : Math.max(0, ...teams.map((t) => t.length));
}

/** Converte "jogadores por time" em quantidade de times. */
export function teamCountFromSize(presentCount: number, perTeam: number): number {
  return Math.max(1, Math.ceil(presentCount / Math.max(1, perTeam)));
}

/** Posição de um integrante dentro dos times. */
export interface MemberRef {
  team: number;
  index: number;
}

/**
 * Move o integrante `from` para o time `toTeam`. Se `swapWith` for dado, troca de lugar com
 * aquele integrante (os dois times mantêm o tamanho). Não altera o original.
 */
export function moveMember(
  teams: readonly TeamMember[][],
  from: MemberRef,
  toTeam: number,
  swapWith?: MemberRef,
): TeamMember[][] {
  const out = teams.map((t) => [...t]);
  const member = out[from.team]?.[from.index];
  if (!member || !out[toTeam]) return out;
  if (swapWith) {
    const other = out[swapWith.team]?.[swapWith.index];
    if (!other) return out;
    out[from.team][from.index] = other;
    out[swapWith.team][swapWith.index] = member;
    return out;
  }
  if (from.team === toTeam) return out;
  out[from.team].splice(from.index, 1);
  out[toTeam].push(member);
  return out;
}

/** Avisos sobre convidados separados do anfitrião e iniciantes juntos, para times já montados. */
export function checkTeams(
  teams: readonly TeamMember[][],
  players: readonly Player[],
  rules: readonly PairRule[] = [],
): string[] {
  const warnings: string[] = [];
  const teamOf = new Map<string, number>();
  teams.forEach((t, i) => {
    for (const m of t) teamOf.set(m.id, i);
  });
  const nameById = new Map(players.map((p) => [p.id, p.name]));
  for (const p of players) {
    if (!p.invitedBy) continue;
    const a = teamOf.get(p.id);
    const b = teamOf.get(p.invitedBy);
    if (a !== undefined && b !== undefined && a !== b) {
      warnings.push(`${p.name} está em outro time que ${nameById.get(p.invitedBy)} (anfitrião).`);
    }
  }
  teams.forEach((t, i) => {
    const n = t.filter((m) => m.isBeginner && !m.joker).length;
    if (n > 1) warnings.push(`Time ${i + 1} tem ${n} iniciantes.`);
  });
  warnings.push(...ruleWarnings(teams, players, rules));
  return warnings;
}
