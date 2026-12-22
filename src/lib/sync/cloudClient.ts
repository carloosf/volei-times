import { useSyncExternalStore } from "react";
import { uid } from "../utils";
import { type BackupData, type BackupInfo, dailyId, dayKey, extraId, hasDaily } from "./backup";
import type { CloudSync } from "./cloud";
import { cloudAvailable, firebaseConfig } from "./firebase";
import { type GroupState, generateGroupCode, isValidCode, readGroup, writeGroup } from "./group";
import { getLocalStore } from "./index";
import { K } from "./keys";
import {
  type GroupData,
  type MigrationPlan,
  hasLocalData,
  isEmptyGroup,
  planMigration,
} from "./migration";

/**
 * Liga e desliga a sincronização deste aparelho. O código do Firebase (grande) só é baixado
 * quando há grupo: sem grupo o app abre e funciona como antes, 100% local.
 */

export interface CloudState {
  group: GroupState;
  /** conectando / criando / entrando */
  busy: boolean;
  error: string | null;
}

let state: CloudState = { group: readGroup(), busy: false, error: null };
const listeners = new Set<() => void>();
let sync: CloudSync | null = null;
let dbPromise: Promise<import("firebase/firestore").Firestore> | null = null;

function set(patch: Partial<CloudState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function getCloudState(): CloudState {
  return state;
}

export function subscribeCloud(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useCloud(): CloudState {
  return useSyncExternalStore(subscribeCloud, getCloudState);
}

/** Último erro de comunicação com a nuvem (ex.: permissão negada), para mostrar na tela. */
export function cloudError(): string | null {
  return sync?.error ?? null;
}

function clientId(): string {
  try {
    let id = localStorage.getItem("vt.clientId");
    if (!id) {
      id = uid();
      localStorage.setItem("vt.clientId", id);
    }
    return id;
  } catch {
    return uid();
  }
}

async function db() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const cfg = firebaseConfig(import.meta.env as Record<string, string | undefined>);
      if (!cfg) throw new Error("sincronização indisponível nesta versão");
      const mod = await import("./cloud");
      return mod.openFirestore(cfg);
    })();
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

async function attach(code: string): Promise<void> {
  const [mod, database] = await Promise.all([import("./cloud"), db()]);
  sync?.stop();
  sync = new mod.CloudSync(database, code, getLocalStore(), clientId());
  sync.start();
  scheduleDailyBackup();
}

// --- Backups -----------------------------------------------------------------------------------

const LAST_BACKUP_KEY = "vt.backup.lastDay";
let stopWatching: (() => void) | null = null;

function snapshotData(): Omit<BackupData, "v"> {
  const store = getLocalStore();
  return {
    players: store.read(K.players),
    rules: store.read(K.rules),
    history: store.read(K.history),
    config: store.read(K.config),
    jokers: store.read(K.jokers),
  };
}

/** Backup do dia: o primeiro aparelho que estiver online e sincronizado grava; os outros pulam. */
async function runDailyBackup(): Promise<void> {
  const code = state.group.code;
  if (!code) return;
  const today = dayKey(new Date());
  try {
    if (localStorage.getItem(LAST_BACKUP_KEY) === today) return;
    const mod = await import("./cloud");
    const database = await db();
    const list = await mod.listBackups(database, code);
    if (!hasDaily(list, new Date())) {
      await mod.writeBackup(database, code, dailyId(new Date()), snapshotData());
    }
    localStorage.setItem(LAST_BACKUP_KEY, today);
    await mod.deleteExpiredBackups(database, code, list);
  } catch {
    /* sem conexão ou sem permissão: tenta de novo na próxima abertura */
  }
}

/** Espera a primeira sincronização completa e então faz o backup do dia (uma vez por abertura). */
function scheduleDailyBackup(): void {
  stopWatching?.();
  const store = getLocalStore();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const off = store.subscribeStatus(() => {
    if (store.status() !== "online" || timer) return;
    timer = setTimeout(() => {
      stopWatching?.();
      void runDailyBackup();
    }, 5000);
  });
  stopWatching = () => {
    off();
    if (timer) clearTimeout(timer);
    timer = null;
    stopWatching = null;
  };
}

/** Salva uma foto agora (manual, ou "antes de restaurar"). Devolve o id. */
export async function backupNow(kind: "manual" | "antes" = "manual"): Promise<string> {
  const code = state.group.code;
  if (!code) throw new Error("Entre em um grupo primeiro.");
  const mod = await import("./cloud");
  const database = await db();
  const id = extraId(kind, new Date());
  await mod.writeBackup(database, code, id, snapshotData());
  return id;
}

export async function listBackupInfos(): Promise<BackupInfo[]> {
  const code = state.group.code;
  if (!code) return [];
  const mod = await import("./cloud");
  return mod.listBackups(await db(), code);
}

/**
 * Restaura um backup: antes tira uma foto dos dados atuais; depois grava os do backup pelo caminho
 * normal (o que sobra vira lápide, o que falta volta), então todos os aparelhos recebem.
 */
export async function restoreBackup(info: BackupInfo): Promise<void> {
  const code = state.group.code;
  if (!code) throw new Error("Entre em um grupo primeiro.");
  const store = getLocalStore();
  if (store.status() !== "online") {
    throw new Error("Precisa estar online e sincronizado para restaurar.");
  }
  const mod = await import("./cloud");
  const database = await db();
  const data = await mod.readBackup(database, code, info);
  if (!data) throw new Error("Este backup está incompleto e não pode ser restaurado.");
  await backupNow("antes");
  store.write(K.players, data.players);
  store.write(K.rules, data.rules);
  store.write(K.history, data.history);
  store.write(K.config, data.config);
  store.write(K.jokers, data.jokers);
}

/** Ao abrir o app: se este aparelho já está num grupo, volta a sincronizar. */
export async function bootCloud(): Promise<void> {
  const { code } = state.group;
  if (!code || !cloudAvailable()) return;
  set({ busy: true, error: null });
  try {
    await attach(code);
  } catch (e) {
    set({ error: friendly(e) });
  } finally {
    set({ busy: false });
  }
}

function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/permission|denied/i.test(msg)) return "Sem permissão. Confira o código do grupo.";
  if (/offline|unavailable|network|failed to get document/i.test(msg))
    return "Sem conexão com a internet. Tente de novo quando estiver online.";
  return msg;
}

async function connect(code: string, create: boolean): Promise<void> {
  set({ busy: true, error: null });
  try {
    const mod = await import("./cloud");
    const database = await db();
    if (create) await mod.createGroup(database, code);
    else if (!(await mod.groupExists(database, code))) throw new Error("Grupo não encontrado.");
    await finishConnect(code);
  } catch (e) {
    set({ error: friendly(e) });
    throw e;
  } finally {
    set({ busy: false });
  }
}

async function finishConnect(code: string): Promise<void> {
  const group = { code, migrated: true };
  writeGroup(group);
  await attach(code);
  set({ group });
}

function localData(): GroupData {
  const store = getLocalStore();
  return {
    players: store.read(K.players),
    rules: store.read(K.rules),
    history: store.read(K.history),
  };
}

export interface JoinPrep {
  code: string;
  /** há dados dos dois lados: o usuário precisa escolher o que fazer */
  needsDecision: boolean;
  plan: MigrationPlan;
  local: { players: number; rules: number; history: number };
  remote: { players: number; rules: number; history: number };
  playerOrds: Map<string, number>;
  remoteData: GroupData;
}

/** Confere o código, lê o que o grupo já tem e calcula a junção (sem alterar nada ainda). */
export async function prepareJoin(code: string): Promise<JoinPrep> {
  if (!isValidCode(code)) {
    set({ error: "Código inválido." });
    throw new Error("Código inválido.");
  }
  set({ busy: true, error: null });
  try {
    const mod = await import("./cloud");
    const database = await db();
    if (!(await mod.groupExists(database, code))) throw new Error("Grupo não encontrado.");
    const { data: remote, playerOrds } = await mod.fetchGroupData(database, code);
    const local = localData();
    const plan = planMigration(local, remote);
    return {
      code,
      needsDecision: hasLocalData(local) && !isEmptyGroup(remote),
      plan,
      local: {
        players: local.players.length,
        rules: local.rules.length,
        history: local.history.length,
      },
      remote: {
        players: remote.players.length,
        rules: remote.rules.length,
        history: remote.history.length,
      },
      playerOrds,
      remoteData: remote,
    };
  } catch (e) {
    set({ error: friendly(e) });
    throw e;
  } finally {
    set({ busy: false });
  }
}

/** Guarda uma cópia do que há no aparelho antes de mexer (recuperável pelo botão de exportar). */
function backupBeforeMerge(): void {
  try {
    const store = getLocalStore();
    localStorage.setItem(
      "vt.backup.premigration",
      JSON.stringify({
        savedAt: new Date().toISOString(),
        players: store.read(K.players),
        rules: store.read(K.rules),
        history: store.read(K.history),
        draw: store.read(K.draw),
        config: store.read(K.config),
        jokers: store.read(K.jokers),
      }),
    );
  } catch {
    /* sem espaço: segue sem a cópia */
  }
}

/** Entra no grupo: "merge" junta os dados do aparelho com os do grupo; "discard" usa só os do grupo. */
export async function confirmJoin(prep: JoinPrep, choice: "merge" | "discard"): Promise<void> {
  set({ busy: true, error: null });
  try {
    const mod = await import("./cloud");
    const database = await db();
    backupBeforeMerge();
    if (prep.needsDecision && choice === "merge") {
      await mod.uploadPlan(database, prep.code, prep.plan, prep.playerOrds);
      const store = getLocalStore();
      store.writeRemote(K.players.key, prep.plan.players);
      store.writeRemote(K.rules.key, prep.plan.rules);
      store.writeRemote(K.history.key, prep.plan.history);
    }
    await finishConnect(prep.code);
  } catch (e) {
    set({ error: friendly(e) });
    throw e;
  } finally {
    set({ busy: false });
  }
}

/** Cria um grupo novo neste aparelho e devolve o código. */
export async function createNewGroup(): Promise<string> {
  const code = generateGroupCode();
  await connect(code, true);
  return code;
}

/** Sai do grupo: os dados continuam neste aparelho, mas deixam de sincronizar. */
export function leaveGroup(): void {
  stopWatching?.();
  sync?.stop();
  sync = null;
  const group = { code: null, migrated: false };
  writeGroup(group);
  set({ group, error: null });
}
