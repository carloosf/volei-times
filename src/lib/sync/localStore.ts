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
export class LocalStore implements DataStore {
  private cache = new Map<string, unknown>();
  private listeners = new Map<string, Set<() => void>>();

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
    this.cache.set(k.key, value);
    this.persist(k.key, value);
    this.notify(k.key);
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
    return "local";
  }

  subscribeStatus(): Unsubscribe {
    return () => {};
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
