import type { DataStore, StoreKey, SyncStatus, Unsubscribe, Updater } from "./store";

/** O mínimo de `Storage` que o `LocalStore` usa (facilita testar sem navegador). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Armazenamento em memória, usado quando não há `localStorage` (testes, modo privado). */
export class MemoryStorage implements StorageLike {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

/**
 * Guarda tudo no aparelho (`localStorage`), com as mesmas chaves e o mesmo formato que o app já
 * usava, então os dados existentes continuam valendo sem migração.
 */
/** Chamado a cada gravação feita pelo usuário (não nas que vêm da nuvem). */
export type WriteHook = (key: string, prev: unknown, next: unknown) => void;

export class LocalStore implements DataStore {
  private cache = new Map<string, unknown>();
  private listeners = new Map<string, Set<() => void>>();
  private statusListeners = new Set<() => void>();
  private hooks = new Set<WriteHook>();
  private currentStatus: SyncStatus = "local";

  constructor(private storage: StorageLike) {}

  read<T>(k: StoreKey<T>): T {
    if (this.cache.has(k.key)) return this.cache.get(k.key) as T;

    let value: T | undefined;
    let found = false;
    try {
      const raw = this.storage.getItem(k.key);
      if (raw !== null) {
        value = JSON.parse(raw) as T;
        found = true;
      }
    } catch {
      /* dado corrompido ou storage indisponível: cai no valor inicial */
    }
    if (!found) {
      value = k.initial();
      this.persist(k.key, value);
    }
    this.cache.set(k.key, value);
    return value as T;
  }

  write<T>(k: StoreKey<T>, value: T): void {
    const prev = this.hooks.size ? this.read(k) : undefined;
    this.cache.set(k.key, value);
    this.persist(k.key, value);
    this.notify(k.key);
    for (const h of this.hooks) h(k.key, prev, value);
  }

  /**
   * Grava um valor vindo da nuvem: atualiza o cache e as telas, mas NÃO dispara os `WriteHook`s
   * (senão o que chegou da nuvem seria enviado de volta).
   */
  writeRemote(key: string, value: unknown): void {
    this.cache.set(key, value);
    this.persist(key, value);
    this.notify(key);
  }

  /** Registra quem quer saber das gravações locais (a sincronização com a nuvem). */
  addWriteHook(hook: WriteHook): Unsubscribe {
    this.hooks.add(hook);
    return () => {
      this.hooks.delete(hook);
    };
  }

  update<T>(k: StoreKey<T>, next: Updater<T>): void {
    const value = typeof next === "function" ? (next as (prev: T) => T)(this.read(k)) : next;
    this.write(k, value);
  }

  subscribe(key: string, listener: () => void): Unsubscribe {
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  status(): SyncStatus {
    return this.currentStatus;
  }

  subscribeStatus(listener: () => void): Unsubscribe {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  setStatus(status: SyncStatus): void {
    if (status === this.currentStatus) return;
    this.currentStatus = status;
    for (const l of this.statusListeners) l();
  }

  /** Outra aba/janela mudou a chave: descarta o cache e avisa quem está ouvindo. */
  externalChange(key: string): void {
    this.cache.delete(key);
    this.notify(key);
  }

  private persist(key: string, value: unknown) {
    try {
      this.storage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage cheio/indisponível: o valor segue valendo em memória */
    }
  }

  private notify(key: string) {
    for (const l of this.listeners.get(key) ?? []) l();
  }
}
