import { useSyncExternalStore } from "react";
import { uid } from "../utils";
import type { CloudSync } from "./cloud";
import { cloudAvailable, firebaseConfig } from "./firebase";
import { type GroupState, generateGroupCode, isValidCode, readGroup, writeGroup } from "./group";
import { getLocalStore } from "./index";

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
    const group = { code, migrated: false };
    writeGroup(group);
    await attach(code);
    set({ group });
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

/** Entra num grupo existente pelo código. */
export async function joinGroup(code: string): Promise<void> {
  if (!isValidCode(code)) {
    set({ error: "Código inválido." });
    throw new Error("Código inválido.");
  }
  await connect(code, false);
}

/** Sai do grupo: os dados continuam neste aparelho, mas deixam de sincronizar. */
export function leaveGroup(): void {
  sync?.stop();
  sync = null;
  const group = { code: null, migrated: false };
  writeGroup(group);
  set({ group, error: null });
}
