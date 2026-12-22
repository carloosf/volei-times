import { useSyncStatus } from "../lib/sync";
import type { SyncStatus } from "../lib/sync";
import { cloudAvailable } from "../lib/sync/firebase";

export const LOOK: Record<SyncStatus, { dot: string; label: string }> = {
  local: { dot: "bg-faint", label: "Só neste aparelho" },
  syncing: { dot: "bg-warn", label: "Sincronizando…" },
  online: { dot: "bg-ok", label: "Online" },
  offline: { dot: "bg-danger", label: "Offline" },
};

/** Indicador de conexão no cabeçalho; toca para abrir a tela do grupo. */
export function CloudBadge({ onOpen }: { onOpen: () => void }) {
  const status = useSyncStatus();
  // sem nuvem nesta versão o botão continua útil: abre os backups em arquivo
  const look = cloudAvailable() ? LOOK[status] : { dot: "bg-faint", label: "Dados e backup" };
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Grupo e sincronização: ${look.label}`}
      className="mb-1 flex h-10 items-center gap-2 rounded-full bg-btn px-3 text-sm font-medium text-main"
    >
      <span className={`h-2.5 w-2.5 rounded-full ${look.dot}`} />
      <span className="hidden sm:inline">{look.label}</span>
    </button>
  );
}
