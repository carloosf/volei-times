import { useSyncStatus } from "../lib/sync";
import { useCloud } from "../lib/sync/cloudClient";
import { cloudAvailable } from "../lib/sync/firebase";
import { LOOK } from "./CloudBadge";

interface Props {
  onGroup: () => void;
  onShortcuts: () => void;
}

/** Rodapé do menu lateral (computador): situação da nuvem, convite do grupo e atalhos. */
export function SidebarFooter({ onGroup, onShortcuts }: Props) {
  const status = useSyncStatus();
  const { group } = useCloud();
  const available = cloudAvailable();
  const look = available ? LOOK[status] : { dot: "bg-faint", label: "Só neste aparelho" };

  return (
    <div className="mt-auto hidden space-y-2 border-t border-line pt-3 md:block">
      <div className="flex items-center gap-2 px-2 text-sm">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${look.dot}`} />
        <span className="min-w-0 truncate font-medium">{look.label}</span>
      </div>
      <p className="px-2 text-xs text-muted">
        {!available
          ? "A sincronização não está configurada nesta versão."
          : group.code
            ? "Grupo ativo: todos que entrarem com o código veem os mesmos dados."
            : "Crie um grupo para compartilhar jogadores, sorteio, placar e histórico."}
      </p>
      {available && (
        <button
          type="button"
          onClick={onGroup}
          className="h-10 w-full rounded-xl bg-accent/10 text-sm font-semibold text-accent"
        >
          {group.code ? "Convidar (código e QR)" : "Criar ou entrar num grupo"}
        </button>
      )}

      <button
        type="button"
        onClick={onShortcuts}
        className="hidden h-9 w-full items-center justify-between rounded-xl px-3 text-sm text-muted hover:bg-btn xl:flex"
      >
        <span>Atalhos de teclado</span>
        <kbd className="rounded-md border border-line bg-field px-1.5 text-xs font-semibold">?</kbd>
      </button>
    </div>
  );
}
