import type { Player } from "../drawTeams";
import type { HistoryEntry } from "../history";
import type { PairRule } from "../rules";
import { sameValue } from "./stable";

/**
 * Listas compartilhadas (jogadores, regras, histórico): um documento por item. Apagar vira
 * `deleted: true` (lápide), então "apagou aqui" não se confunde com "ainda não chegou aqui" e
 * dois aparelhos editando itens diferentes nunca se sobrescrevem. Editar grava só os campos que
 * mudaram, então dois aparelhos mudando campos diferentes do mesmo item também se somam.
 */

export type Doc = Record<string, unknown>;

export interface DocOp {
  id: string;
  data: Doc;
}

/** Contrato de uma lista: como virar documento, o que mudou e como ler de volta. */
export interface ListSpec<T> {
  /** coleção no Firestore (dentro do grupo) */
  coll: string;
  id(item: T): string;
  /** documento completo de um item novo (ou que voltou depois de apagado) */
  toDoc(item: T, ord: number): Doc;
  /** só os campos que mudaram entre dois estados do mesmo item (null = nada mudou) */
  changes(prev: T, next: T): Doc | null;
  /** lê um documento; null se estiver apagado ou inválido */
  fromDoc(id: string, data: Doc): T | null;
  /** ordem de exibição, se não for a da posição (`ord`) */
  compare?(a: T, b: T): number;
}

/** Calcula as operações de gravação para ir da lista `prev` à `next`. */
export function diffList<T>(
  spec: ListSpec<T>,
  prev: readonly T[],
  next: readonly T[],
  ords: Map<string, number>,
): DocOp[] {
  const ops: DocOp[] = [];
  const before = new Map(prev.map((i) => [spec.id(i), i]));
  const nextIds = new Set(next.map(spec.id));
  const newOrds = assignOrds(next.map(spec.id), ords);

  for (const item of next) {
    const id = spec.id(item);
    const old = before.get(id);
    if (!old) {
      ops.push({ id, data: spec.toDoc(item, newOrds.get(id) as number) });
    } else {
      const ch = spec.changes(old, item);
      if (ch) ops.push({ id, data: ch });
    }
  }
  for (const [id] of before) if (!nextIds.has(id)) ops.push({ id, data: { deleted: true } });
  for (const [id, ord] of newOrds) ords.set(id, ord);
  return ops;
}

/**
 * Ordem estável sem reescrever a lista toda: quem já tem posição conhecida a mantém; quem é novo
 * recebe um número entre os vizinhos (ou depois do último). Ex.: entre 1 e 2 vira 1.5.
 */
export function assignOrds(
  ids: readonly string[],
  known: ReadonlyMap<string, number>,
): Map<string, number> {
  const out = new Map<string, number>();
  let i = 0;
  while (i < ids.length) {
    const k = known.get(ids[i]);
    if (k !== undefined) {
      out.set(ids[i], k);
      i++;
      continue;
    }
    let j = i;
    while (j < ids.length && known.get(ids[j]) === undefined) j++;
    const lo = i > 0 ? (out.get(ids[i - 1]) as number) : undefined;
    const hi = j < ids.length ? (known.get(ids[j]) as number) : undefined;
    const count = j - i;
    for (let n = 0; n < count; n++) {
      let v: number;
      if (lo !== undefined && hi !== undefined) v = lo + ((hi - lo) * (n + 1)) / (count + 1);
      else if (lo !== undefined) v = lo + n + 1;
      else if (hi !== undefined) v = hi - (count - n);
      else v = n + 1;
      out.set(ids[i + n], v);
    }
    i = j;
  }
  return out;
}

export interface RemoteDoc {
  id: string;
  data: Doc;
}

/** Monta a lista a partir dos documentos (ignora apagados e inválidos), na ordem de `ord`. */
export function assembleList<T>(spec: ListSpec<T>, docs: readonly RemoteDoc[]): T[] {
  const rows: { item: T; ord: number; id: string }[] = [];
  for (const d of docs) {
    const item = spec.fromDoc(d.id, d.data);
    if (item === null) continue;
    const ord = typeof d.data.ord === "number" ? d.data.ord : Number.MAX_SAFE_INTEGER;
    rows.push({ item, ord, id: d.id });
  }
  const { compare } = spec;
  rows.sort(
    (a, b) =>
      (compare ? compare(a.item, b.item) : 0) ||
      a.ord - b.ord ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  return rows.map((r) => r.item);
}

export function ordsOf(docs: readonly RemoteDoc[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const d of docs) if (typeof d.data.ord === "number") m.set(d.id, d.data.ord);
  return m;
}

// --- Jogadores ---------------------------------------------------------------------------------

const isStr = (v: unknown): v is string => typeof v === "string";

export const playerSpec: ListSpec<Player> = {
  coll: "players",
  id: (p) => p.id,
  toDoc: (p, ord) => ({
    name: p.name,
    isBeginner: p.isBeginner,
    invitedBy: p.invitedBy,
    present: p.present,
    ord,
    deleted: false,
  }),
  changes(prev, next) {
    const ch: Doc = {};
    if (prev.name !== next.name) ch.name = next.name;
    if (prev.isBeginner !== next.isBeginner) ch.isBeginner = next.isBeginner;
    if (prev.invitedBy !== next.invitedBy) ch.invitedBy = next.invitedBy;
    if (prev.present !== next.present) ch.present = next.present;
    return Object.keys(ch).length ? ch : null;
  },
  fromDoc(id, d) {
    if (d.deleted === true || !isStr(d.name)) return null;
    return {
      id,
      name: d.name,
      isBeginner: d.isBeginner === true,
      invitedBy: isStr(d.invitedBy) ? d.invitedBy : null,
      present: d.present !== false,
    };
  },
};

// --- Regras entre jogadores --------------------------------------------------------------------

export const ruleSpec: ListSpec<PairRule> = {
  coll: "rules",
  id: (r) => r.id,
  toDoc: (r) => ({ a: r.a, b: r.b, type: r.type, deleted: false }),
  changes(prev, next) {
    return sameValue(prev, next) ? null : { a: next.a, b: next.b, type: next.type };
  },
  fromDoc(id, d) {
    if (d.deleted === true || !isStr(d.a) || !isStr(d.b)) return null;
    if (d.type !== "together" && d.type !== "apart") return null;
    return { id, a: d.a, b: d.b, type: d.type };
  },
};

// --- Histórico ---------------------------------------------------------------------------------

/** Uma pelada por documento, com o conteúdo em JSON (o Firestore não aceita listas de listas). */
export const historySpec: ListSpec<HistoryEntry> = {
  coll: "history",
  id: (h) => h.id,
  toDoc: (h) => ({ json: JSON.stringify(h), savedAt: h.savedAt, deleted: false }),
  changes(prev, next) {
    return sameValue(prev, next) ? null : { json: JSON.stringify(next), savedAt: next.savedAt };
  },
  fromDoc(id, d) {
    if (d.deleted === true || !isStr(d.json)) return null;
    try {
      const h = JSON.parse(d.json) as Partial<HistoryEntry>;
      if (!h || !isStr(h.savedAt) || !Array.isArray(h.teams) || !Array.isArray(h.matches)) {
        return null;
      }
      return { ...(h as HistoryEntry), id };
    } catch {
      return null;
    }
  },
  /** mais recente primeiro */
  compare: (a, b) => (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0),
};
