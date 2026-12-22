import type { Player } from "../drawTeams";
import { HISTORY_LIMIT, type HistoryEntry } from "../history";
import { type PairRule, pairKey } from "../rules";
import { samplePlayers, uid } from "../utils";

/**
 * Primeira sincronização de um aparelho que já tinha dados e entra num grupo que também tem.
 * Regra (mostrada ao usuário antes de aplicar):
 *  - Jogadores com o mesmo nome (sem diferenciar maiúsculas, acentos e espaços) são a mesma
 *    pessoa: vale o cadastro do grupo. Os que só existem no aparelho são adicionados ao grupo.
 *  - Regras: união por dupla; se o grupo já tem regra para a dupla, a dele vale.
 *  - Histórico: união pelo id da pelada; nomes ligados aos mesmos jogadores do grupo.
 *  - Sorteio atual e configurações: o grupo vence, se tiver; senão sobem os do aparelho.
 *  - Uma lista que ainda é o exemplo do app é ignorada (não vira "jogadores" do grupo).
 */

export interface GroupData {
  players: Player[];
  rules: PairRule[];
  history: HistoryEntry[];
}

export interface MigrationPlan {
  /** jogadores do grupo + os novos que vieram do aparelho */
  players: Player[];
  addedPlayers: Player[];
  /** quantos jogadores do aparelho já existiam no grupo (mesmo nome) */
  matchedPlayers: number;
  rules: PairRule[];
  addedRules: PairRule[];
  history: HistoryEntry[];
  addedHistory: HistoryEntry[];
  /** id no aparelho → id final no grupo */
  idMap: Record<string, string>;
}

/** Minúsculas, sem acento, sem pontuação e com espaços únicos. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** A lista é o exemplo que o app traz de fábrica, sem nenhuma alteração de nomes? */
export function isSamplePlayers(players: readonly Player[]): boolean {
  const sample = samplePlayers().map((p) => p.name);
  if (players.length !== sample.length) return false;
  const names = new Set(players.map((p) => p.name));
  return sample.every((n) => names.has(n));
}

export function planMigration(local: GroupData, remote: GroupData): MigrationPlan {
  const idMap: Record<string, string> = {};
  const localPlayers = isSamplePlayers(local.players) ? [] : local.players;

  const remoteByName = new Map<string, Player>();
  for (const p of remote.players) {
    const k = normalizeName(p.name);
    if (k && !remoteByName.has(k)) remoteByName.set(k, p);
  }
  const takenIds = new Set(remote.players.map((p) => p.id));

  const added: Player[] = [];
  const addedByName = new Map<string, Player>();
  let matched = 0;
  for (const lp of localPlayers) {
    const k = normalizeName(lp.name);
    const hit = (k && remoteByName.get(k)) || (k && addedByName.get(k)) || undefined;
    if (hit) {
      idMap[lp.id] = hit.id;
      if (remoteByName.get(k) === hit) matched++;
      continue;
    }
    const id = takenIds.has(lp.id) ? uid() : lp.id;
    takenIds.add(id);
    idMap[lp.id] = id;
    const np: Player = { ...lp, id };
    added.push(np);
    if (k) addedByName.set(k, np);
  }
  // o anfitrião de um convidado novo é o jogador equivalente no grupo (ou ninguém)
  for (const p of added) {
    p.invitedBy = p.invitedBy ? (idMap[p.invitedBy] ?? null) : null;
  }

  const existing = new Set(remote.rules.map((r) => pairKey(r.a, r.b)));
  const addedRules: PairRule[] = [];
  const finalIds = new Set([...remote.players, ...added].map((p) => p.id));
  for (const r of local.rules) {
    const a = idMap[r.a];
    const b = idMap[r.b];
    if (!a || !b || a === b || !finalIds.has(a) || !finalIds.has(b)) continue;
    const key = pairKey(a, b);
    if (existing.has(key)) continue;
    existing.add(key);
    addedRules.push({ id: r.id, a, b, type: r.type });
  }

  const remoteIds = new Set(remote.history.map((h) => h.id));
  const addedHistory = local.history
    .filter((h) => !remoteIds.has(h.id))
    .map((h) => ({
      ...h,
      teams: h.teams.map((t) => t.map((m) => (m.joker ? m : { ...m, id: idMap[m.id] ?? m.id }))),
    }));
  const history = [...remote.history, ...addedHistory]
    .sort((a, b) => (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0))
    .slice(0, HISTORY_LIMIT);

  return {
    players: [...remote.players, ...added],
    addedPlayers: added,
    matchedPlayers: matched,
    rules: [...remote.rules, ...addedRules],
    addedRules,
    history,
    addedHistory: addedHistory.filter((h) => history.some((x) => x.id === h.id)),
    idMap,
  };
}

/** O aparelho tem algo que valha juntar (não é só o exemplo do app)? */
export function hasLocalData(local: GroupData): boolean {
  return (
    (local.players.length > 0 && !isSamplePlayers(local.players)) ||
    local.rules.length > 0 ||
    local.history.length > 0
  );
}

export function isEmptyGroup(remote: GroupData): boolean {
  return remote.players.length === 0 && remote.rules.length === 0 && remote.history.length === 0;
}
