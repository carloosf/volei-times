import { Capacitor } from "@capacitor/core";
import { useRef, useState } from "react";
import { backupFileName, makeBackupFile, parseBackupFile } from "../lib/backupFile";
import { shareText } from "../lib/device";
import { K, getLocalStore } from "../lib/sync";
import type { BackupData } from "../lib/sync/backup";
import { useFeedback } from "./feedback";

function currentData(): Omit<BackupData, "v"> {
  const s = getLocalStore();
  return {
    players: s.read(K.players),
    rules: s.read(K.rules),
    history: s.read(K.history),
    config: s.read(K.config),
    jokers: s.read(K.jokers),
  };
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Exportar e importar um backup em JSON: a cópia que fica fora da nuvem. */
export function DataPanel() {
  const { confirm, toast } = useFeedback();
  const file = useRef<HTMLInputElement>(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const exportBackup = async () => {
    setMsg(null);
    const json = makeBackupFile(currentData());
    if (Capacitor.isNativePlatform()) {
      // no Android o menu de compartilhar leva o texto para WhatsApp, e-mail, Drive…
      const res = await shareText(json, backupFileName());
      if (res === "copied") toast("Backup copiado");
    } else {
      download(backupFileName(), json);
      toast("Backup baixado");
    }
  };

  const importText = async (raw: string) => {
    setMsg(null);
    const res = parseBackupFile(raw);
    if (!res.ok) {
      setMsg(res.error);
      return;
    }
    const { data, skipped } = res;
    const ok = await confirm({
      title: "Importar este backup?",
      message: `${data.players.length} jogadores, ${data.rules.length} regras e ${data.history.length} peladas no histórico vão substituir os atuais${
        skipped ? ` (${skipped} item(ns) inválido(s) ignorado(s))` : ""
      }. Se este aparelho está num grupo, a mudança vai para todos. O sorteio atual não muda.`,
      confirmLabel: "Importar",
      danger: true,
    });
    if (!ok) return;
    const store = getLocalStore();
    const before = currentData();
    store.write(K.players, data.players);
    store.write(K.rules, data.rules);
    store.write(K.history, data.history);
    store.write(K.config, data.config);
    store.write(K.jokers, data.jokers);
    setText("");
    setPasting(false);
    toast("Backup importado", () => {
      store.write(K.players, before.players);
      store.write(K.rules, before.rules);
      store.write(K.history, before.history);
      store.write(K.config, before.config);
      store.write(K.jokers, before.jokers);
    });
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      await importText(await f.text());
    } catch {
      setMsg("Não foi possível ler o arquivo.");
    }
    if (file.current) file.current.value = "";
  };

  return (
    <div className="space-y-2 border-t border-line pt-4">
      <p className="text-sm font-semibold text-muted">Backup manual (arquivo)</p>
      <p className="text-xs text-faint">
        Salva jogadores, regras, histórico e configurações em um arquivo JSON, fora da nuvem.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={exportBackup}
          className="h-11 rounded-xl bg-btn text-sm font-semibold text-accent"
        >
          Exportar
        </button>
        <button
          type="button"
          onClick={() => file.current?.click()}
          className="h-11 rounded-xl bg-btn text-sm font-semibold text-accent"
        >
          Importar arquivo
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Arquivo de backup"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <button
        type="button"
        onClick={() => setPasting((v) => !v)}
        className="h-9 w-full text-sm text-muted"
      >
        {pasting ? "Fechar" : "Ou colar o texto do backup"}
      </button>
      {pasting && (
        <div className="space-y-2">
          <textarea
            aria-label="Texto do backup"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="Cole aqui o conteúdo do arquivo de backup"
            className="w-full rounded-xl bg-field p-3 text-sm placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent/60"
          />
          <button
            type="button"
            disabled={!text.trim()}
            onClick={() => importText(text)}
            className="h-11 w-full rounded-xl bg-btn text-sm font-semibold text-accent disabled:opacity-40"
          >
            Importar texto
          </button>
        </div>
      )}
      {msg && <p className="text-sm text-danger">{msg}</p>}
    </div>
  );
}
