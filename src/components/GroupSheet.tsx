import { useEffect, useState } from "react";
import { shareText } from "../lib/device";
import { type SyncStatus, useSyncStatus } from "../lib/sync";
import {
  cloudError,
  createNewGroup,
  joinGroup,
  leaveGroup,
  useCloud,
} from "../lib/sync/cloudClient";
import { cloudAvailable } from "../lib/sync/firebase";
import { formatCode, inviteBase, joinLink, parseJoinInput } from "../lib/sync/group";
import { copyText } from "../lib/utils";
import { useFeedback } from "./feedback";

const STATUS_TEXT: Record<SyncStatus, string> = {
  local: "Só neste aparelho",
  syncing: "Sincronizando…",
  online: "Online e sincronizado",
  offline: "Sem conexão: as mudanças ficam salvas e sobem quando voltar",
};

function Privacy() {
  return (
    <p className="rounded-xl bg-field p-3 text-[13px] leading-snug text-muted">
      🔒 <b className="text-main">Privacidade:</b> ao usar um grupo, os nomes dos jogadores, os
      times e os resultados ficam guardados em um servidor (Google Firebase). Quem tem o código do
      grupo vê e edita tudo. Compartilhe o código só com o pessoal da pelada.
    </p>
  );
}

function QrImage({ text }: { text: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    import("qrcode")
      .then((m) => m.toDataURL(text, { margin: 2, width: 240 }))
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [text]);
  if (!src) return <div className="h-[240px] w-[240px] rounded-xl bg-field" />;
  return (
    <img
      src={src}
      width={240}
      height={240}
      alt="QR code para entrar no grupo"
      className="rounded-xl bg-white"
    />
  );
}

export function GroupSheet({
  onClose,
  initialCode,
}: {
  onClose: () => void;
  initialCode?: string | null;
}) {
  const { group, busy, error } = useCloud();
  const status = useSyncStatus();
  const { confirm, toast } = useFeedback();
  const [input, setInput] = useState(initialCode ?? "");
  const [reveal, setReveal] = useState(false);
  const code = group.code;
  const link = code ? joinLink(inviteBase(window.location), code) : "";

  const submitJoin = async () => {
    const parsed = parseJoinInput(input);
    if (!parsed) return;
    try {
      await joinGroup(parsed);
      setInput("");
      toast("Você entrou no grupo");
    } catch {
      /* o erro aparece na tela */
    }
  };

  const create = async () => {
    try {
      await createNewGroup();
      setReveal(true);
      toast("Grupo criado. Compartilhe o código com o pessoal.");
    } catch {
      /* o erro aparece na tela */
    }
  };

  const leave = async () => {
    const ok = await confirm({
      title: "Sair do grupo?",
      message:
        "Os dados continuam neste aparelho, mas deixam de sincronizar. Para voltar é preciso do código.",
      confirmLabel: "Sair",
      danger: true,
    });
    if (ok) leaveGroup();
  };

  const copy = async (text: string, what: string) => {
    await copyText(text);
    toast(`${what} copiado`);
  };

  const share = async () => {
    const res = await shareText(
      `Entre no grupo da pelada: ${link}\nCódigo: ${formatCode(code ?? "")}`,
      "Pelada Vôlei",
    );
    if (res === "copied") toast("Convite copiado");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center"
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <dialog
        open
        aria-modal="true"
        aria-label="Grupo e sincronização"
        className="static m-0 block max-h-[92%] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl border-0 bg-panel p-5 text-main pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl md:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Grupo da pelada</h2>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg px-3 font-semibold text-accent"
          >
            Fechar
          </button>
        </div>

        {!cloudAvailable() ? (
          <p className="text-sm text-muted">
            A sincronização não está disponível nesta versão do app. Os dados ficam só neste
            aparelho.
          </p>
        ) : code ? (
          <>
            <div className="flex items-center gap-2 rounded-xl bg-field px-3 py-3 text-sm">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  status === "online" ? "bg-ok" : status === "offline" ? "bg-danger" : "bg-warn"
                }`}
              />
              <span>{STATUS_TEXT[status]}</span>
            </div>
            {(error || cloudError()) && (
              <p className="text-sm text-danger">{error ?? cloudError()}</p>
            )}

            <div className="space-y-2">
              <p className="text-sm font-semibold text-muted">Código do grupo</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-xl bg-field px-3 py-3 text-center text-[15px] font-semibold tracking-wider">
                  {reveal ? formatCode(code) : "•••••-•••••-•••••-•••••"}
                </code>
                <button
                  type="button"
                  onClick={() => setReveal((v) => !v)}
                  className="h-11 rounded-xl bg-btn px-3 text-sm font-semibold text-accent"
                >
                  {reveal ? "Ocultar" : "Mostrar"}
                </button>
              </div>
            </div>

            {reveal && (
              <div className="flex flex-col items-center gap-3">
                <QrImage text={link} />
                <p className="text-center text-xs text-muted">
                  Quem escanear com a câmera abre o app já neste grupo.
                </p>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => copy(formatCode(code), "Código")}
                className="h-11 rounded-xl bg-btn text-sm font-semibold text-accent"
              >
                Copiar código
              </button>
              <button
                type="button"
                onClick={() => copy(link, "Link")}
                className="h-11 rounded-xl bg-btn text-sm font-semibold text-accent"
              >
                Copiar link
              </button>
              <button
                type="button"
                onClick={share}
                className="h-11 rounded-xl bg-accent text-sm font-semibold text-white"
              >
                Compartilhar
              </button>
            </div>

            <Privacy />

            <button
              type="button"
              onClick={leave}
              className="h-11 w-full rounded-xl text-[15px] font-semibold text-danger"
            >
              Sair do grupo
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">
              Hoje os dados ficam só neste aparelho. Com um grupo, todo mundo que tiver o código vê
              e edita os mesmos jogadores, sorteio, placar e histórico, em tempo real.
            </p>
            {error && <p className="text-sm text-danger">{error}</p>}
            <button
              type="button"
              disabled={busy}
              onClick={create}
              className="h-12 w-full rounded-xl bg-accent text-[17px] font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Aguarde…" : "Criar grupo novo"}
            </button>

            <div className="space-y-2 border-t border-line pt-4">
              <p className="text-sm font-semibold text-muted">Já tem um código?</p>
              <input
                aria-label="Código do grupo"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Cole o código ou o link"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                className="h-12 w-full rounded-xl bg-field px-3 text-base placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent/60"
              />
              <button
                type="button"
                disabled={busy || !parseJoinInput(input)}
                onClick={submitJoin}
                className="h-12 w-full rounded-xl bg-btn text-[17px] font-semibold text-accent disabled:opacity-40"
              >
                Entrar no grupo
              </button>
              <p className="text-xs text-faint">
                Ao entrar, o sorteio atual deste aparelho é substituído pelo do grupo, se o grupo já
                tiver um.
              </p>
            </div>

            <Privacy />
          </>
        )}
      </dialog>
    </div>
  );
}
