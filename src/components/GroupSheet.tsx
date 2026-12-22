import { useEffect, useState } from "react";
import { shareText } from "../lib/device";
import { type SyncStatus, useSyncStatus } from "../lib/sync";
import { type BackupInfo, backupLabel } from "../lib/sync/backup";
import {
  type JoinPrep,
  backupNow,
  cloudError,
  confirmJoin,
  createNewGroup,
  leaveGroup,
  listBackupInfos,
  prepareJoin,
  restoreBackup,
  useCloud,
} from "../lib/sync/cloudClient";
import { cloudAvailable } from "../lib/sync/firebase";
import { formatCode, inviteBase, joinLink, parseJoinInput } from "../lib/sync/group";
import { copyText } from "../lib/utils";
import { DataPanel } from "./DataPanel";
import { QrScanner } from "./QrScanner";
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

function BackupPanel() {
  const { confirm, toast } = useFeedback();
  const [list, setList] = useState<BackupInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setBusy(true);
    setMsg(null);
    try {
      setList(await listBackupInfos());
    } catch {
      setMsg("Não foi possível carregar os backups. Confira a conexão.");
    } finally {
      setBusy(false);
    }
  };

  const saveNow = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await backupNow("manual");
      toast("Backup salvo");
      if (list) setList(await listBackupInfos());
    } catch {
      setMsg("Não foi possível salvar o backup. Confira a conexão.");
    } finally {
      setBusy(false);
    }
  };

  const restore = async (b: BackupInfo) => {
    const ok = await confirm({
      title: `Restaurar o backup de ${backupLabel(b)}?`,
      message:
        "Jogadores, regras, histórico e configurações do grupo voltam ao que estava nele, para todos. Uma cópia dos dados atuais é salva antes. O sorteio atual não muda.",
      confirmLabel: "Restaurar",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setMsg(null);
    try {
      await restoreBackup(b);
      toast("Backup restaurado");
      setList(await listBackupInfos());
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Não foi possível restaurar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 border-t border-line pt-4">
      <p className="text-sm font-semibold text-muted">Backups do grupo</p>
      <p className="text-xs text-faint">
        O app guarda uma cópia por dia, por 30 dias, na nuvem do grupo. Dá para restaurar uma data
        se alguém apagar algo sem querer.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={saveNow}
          className="h-11 rounded-xl bg-btn text-sm font-semibold text-accent disabled:opacity-50"
        >
          Salvar agora
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={load}
          className="h-11 rounded-xl bg-btn text-sm font-semibold text-accent disabled:opacity-50"
        >
          {list ? "Atualizar lista" : "Ver backups"}
        </button>
      </div>
      {msg && <p className="text-sm text-danger">{msg}</p>}
      {list &&
        (list.length === 0 ? (
          <p className="text-sm text-muted">Ainda não há backups.</p>
        ) : (
          <ul className="space-y-2">
            {list.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-field px-3 py-2"
              >
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{backupLabel(b)}</p>
                  <p className="text-xs text-muted">
                    {b.counts.players} jogadores · {b.counts.history} peladas
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => restore(b)}
                  className="h-9 shrink-0 rounded-lg bg-btn px-3 text-sm font-semibold text-accent disabled:opacity-50"
                >
                  Restaurar
                </button>
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}

function MergeCard({
  prep,
  busy,
  onMerge,
  onDiscard,
  onCancel,
}: {
  prep: JoinPrep;
  busy: boolean;
  onMerge: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}) {
  const { plan, local, remote } = prep;
  return (
    <div className="space-y-3 border-t border-line pt-4">
      <h3 className="text-[17px] font-semibold">Juntar os dados deste aparelho com o grupo?</h3>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-field p-3">
          <p className="font-semibold">Este aparelho</p>
          <p className="text-muted">
            {local.players} jogadores · {local.rules} regras · {local.history} peladas
          </p>
        </div>
        <div className="rounded-xl bg-field p-3">
          <p className="font-semibold">O grupo</p>
          <p className="text-muted">
            {remote.players} jogadores · {remote.rules} regras · {remote.history} peladas
          </p>
        </div>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
        <li>
          <b className="text-main">{plan.matchedPlayers}</b> jogador(es) deste aparelho já existem
          no grupo (mesmo nome) e viram um só, valendo o cadastro do grupo.
        </li>
        <li>
          <b className="text-main">{plan.addedPlayers.length}</b> jogador(es) novo(s) e{" "}
          <b className="text-main">{plan.addedRules.length}</b> regra(s) nova(s) e{" "}
          <b className="text-main">{plan.addedHistory.length}</b> pelada(s) do histórico serão
          adicionados ao grupo.
        </li>
        <li>O sorteio e as configurações do grupo valem, se existirem.</li>
        <li>Uma cópia dos dados deste aparelho fica guardada antes de juntar.</li>
      </ul>
      <button
        type="button"
        disabled={busy}
        onClick={onMerge}
        className="h-12 w-full rounded-xl bg-accent text-[17px] font-semibold text-white disabled:opacity-50"
      >
        {busy ? "Juntando…" : "Juntar tudo (recomendado)"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onDiscard}
        className="h-11 w-full rounded-xl bg-btn text-[15px] font-semibold text-accent disabled:opacity-50"
      >
        Entrar sem enviar os dados deste aparelho
      </button>
      <button type="button" onClick={onCancel} className="h-10 w-full text-[15px] text-muted">
        Cancelar
      </button>
    </div>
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
  const [scanning, setScanning] = useState(false);
  const [prep, setPrep] = useState<JoinPrep | null>(null);
  const code = group.code;
  const link = code ? joinLink(inviteBase(window.location), code) : "";

  const finishJoin = async (p: JoinPrep, choice: "merge" | "discard") => {
    try {
      await confirmJoin(p, choice);
      setPrep(null);
      setInput("");
      toast("Você entrou no grupo");
    } catch {
      /* o erro aparece na tela */
    }
  };

  const submitJoin = async (value = input) => {
    const parsed = parseJoinInput(value);
    if (!parsed) return;
    try {
      const p = await prepareJoin(parsed);
      if (p.needsDecision) setPrep(p);
      else await finishJoin(p, "merge");
    } catch {
      /* o erro aparece na tela */
    }
  };

  const onScanned = (c: string) => {
    setScanning(false);
    setInput(c);
    void submitJoin(c);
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

            <BackupPanel />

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
            {error && <p className="text-sm text-danger">{error}</p>}
            {!prep && !scanning && (
              <>
                <p className="text-sm text-muted">
                  Hoje os dados ficam só neste aparelho. Com um grupo, todo mundo que tiver o código
                  vê e edita os mesmos jogadores, sorteio, placar e histórico, em tempo real.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={create}
                  className="h-12 w-full rounded-xl bg-accent text-[17px] font-semibold text-white disabled:opacity-50"
                >
                  {busy ? "Aguarde…" : "Criar grupo novo"}
                </button>
              </>
            )}

            {prep ? (
              <MergeCard
                prep={prep}
                busy={busy}
                onMerge={() => finishJoin(prep, "merge")}
                onDiscard={() => finishJoin(prep, "discard")}
                onCancel={() => setPrep(null)}
              />
            ) : scanning ? (
              <QrScanner onCode={onScanned} onClose={() => setScanning(false)} />
            ) : (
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
                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <button
                    type="button"
                    disabled={busy || !parseJoinInput(input)}
                    onClick={() => submitJoin()}
                    className="h-12 rounded-xl bg-btn text-[17px] font-semibold text-accent disabled:opacity-40"
                  >
                    {busy ? "Verificando…" : "Entrar no grupo"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setScanning(true)}
                    className="h-12 rounded-xl bg-btn px-4 text-[15px] font-semibold text-accent disabled:opacity-40"
                  >
                    📷 Ler QR
                  </button>
                </div>
              </div>
            )}

            <Privacy />
          </>
        )}

        <DataPanel />
      </dialog>
    </div>
  );
}
