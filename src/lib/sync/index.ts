import { useCallback, useSyncExternalStore } from "react";
import { LocalStore, MemoryStorage, type StorageLike } from "./localStore";
import type { DataStore, StoreKey, SyncStatus, Updater } from "./store";

export * from "./store";
export { K } from "./keys";
export { LocalStore, MemoryStorage } from "./localStore";

function browserStorage(): StorageLike {
  try {
    return window.localStorage;
  } catch {
    return new MemoryStorage();
  }
}

let current: DataStore | null = null;

/** O `DataStore` em uso (criado na primeira chamada). */
export function getStore(): DataStore {
  if (!current) {
    const local = new LocalStore(browserStorage());
    // mudanças feitas em outra aba do mesmo navegador
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (e) => {
        if (e.key) local.externalChange(e.key);
      });
    }
    current = local;
  }
  return current;
}

/** O `LocalStore` em uso (a sincronização se pendura nele). */
export function getLocalStore(): LocalStore {
  const s = getStore();
  if (!(s instanceof LocalStore)) throw new Error("o DataStore em uso não é um LocalStore");
  return s;
}

/** Troca o `DataStore` (usado nos testes e, no futuro, ao ligar a sincronização). */
export function setStore(store: DataStore | null): void {
  current = store;
}

/**
 * Estado persistido e compartilhado entre componentes, com a mesma forma do `useState`:
 * `[valor, setValor]`, onde `setValor` aceita um valor ou uma função do valor anterior.
 */
export function useSynced<T>(k: StoreKey<T>): readonly [T, (next: Updater<T>) => void] {
  const store = getStore();
  const value = useSyncExternalStore(
    (listener) => store.subscribe(k.key, listener),
    () => store.read(k),
  );
  const set = useCallback((next: Updater<T>) => store.update(k, next), [store, k]);
  return [value, set] as const;
}

/** Estado da conexão com a nuvem, para o indicador na tela. */
export function useSyncStatus(): SyncStatus {
  const store = getStore();
  return useSyncExternalStore(
    (listener) => store.subscribeStatus(listener),
    () => store.status(),
  );
}
