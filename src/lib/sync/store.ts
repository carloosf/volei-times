/**
 * Camada única de dados do app. As telas nunca falam com `localStorage` (nem, no futuro, com a
 * nuvem): usam o hook `useSynced`, que usa um `DataStore`.
 *
 * Hoje só existe o `LocalStore` (tudo no aparelho). A sincronização em tempo real entra como
 * outra implementação desta interface, sem mexer nas telas.
 */

/** Onde o dado vive: "shared" vai para a nuvem (quando houver); "device" é preferência pessoal. */
export type Scope = "shared" | "device";

/** Descreve um dado persistido: chave, escopo e valor inicial. `T` é o tipo do valor. */
export interface StoreKey<T> {
  readonly key: string;
  readonly scope: Scope;
  readonly initial: () => T;
}

export const storeKey = <T>(key: string, scope: Scope, initial: () => T): StoreKey<T> => ({
  key,
  scope,
  initial,
});

/** Estado da conexão com a nuvem. "local" = esta instalação não sincroniza. */
export type SyncStatus = "local" | "online" | "syncing" | "offline";

export type Unsubscribe = () => void;

/** Aceita um valor novo ou uma função do valor atual (como o setter do `useState`). */
export type Updater<T> = T | ((prev: T) => T);

export interface DataStore {
  /** Valor atual (cria e grava o valor inicial se ainda não existir). Referência estável até mudar. */
  read<T>(key: StoreKey<T>): T;
  write<T>(key: StoreKey<T>, value: T): void;
  /** Resolve o novo valor a partir do atual e grava. Chamadas seguidas encadeiam. */
  update<T>(key: StoreKey<T>, next: Updater<T>): void;
  /** Avisa quando o valor da chave muda (por uma gravação ou por mudança externa). */
  subscribe(key: string, listener: () => void): Unsubscribe;
  status(): SyncStatus;
  subscribeStatus(listener: () => void): Unsubscribe;
}
