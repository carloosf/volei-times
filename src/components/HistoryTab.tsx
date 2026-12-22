import { useState } from "react";
import { shareText } from "../lib/device";
import {
  type HistoryEntry,
  type MatchPatch,
  filterHistory,
  formatDateTime,
  formatHistorySummary,
  updateEntryMatch,
} from "../lib/history";
import { teamInfo } from "../lib/teams";
import { useWide } from "../lib/useMedia";
import { copyText } from "../lib/utils";
import { HistoryMatchEditor } from "./HistoryMatchEditor";
import { PlayerStats } from "./PlayerStats";
import { RankingTable } from "./RankingTable";
import { useFeedback } from "./feedback";
import { Segmented, TeamDot } from "./ui";

const PERIODS: { label: string; days: number | null }[] = [
  { label: "Tudo", days: null },
  { label: "30 dias", days: 30 },
  { label: "90 dias", days: 90 },
];

interface Props {
  history: HistoryEntry[];
  setHistory: (fn: (prev: HistoryEntry[]) => HistoryEntry[]) => void;
}

export function HistoryTab({ history, setHistory }: Props) {
  const { toast, confirm } = useFeedback();
  const wide = useWide();
  const [view, setView] = useState<"peladas" | "players">("peladas");
  const [query, setQuery] = useState("");
  const [days, setDays] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const share = async (e: HistoryEntry) => {
    const r = await shareText(formatHistorySummary(e), "Resumo da pelada");
    if (r === "copied") {
      setCopiedId(e.id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const copy = async (e: HistoryEntry) => {
    if (await copyText(formatHistorySummary(e))) {
      setCopiedId(e.id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const remove = (e: HistoryEntry) => {
    const snapshot = history;
    setHistory((prev) => prev.filter((x) => x.id !== e.id));
    if (openId === e.id) setOpenId(null);
    toast(`Pelada de ${formatDateTime(e.savedAt)} excluída`, () => setHistory(() => snapshot));
  };

  const editMatch = (id: string, matchId: string, patch: MatchPatch) =>
    setHistory((prev) => prev.map((x) => (x.id === id ? updateEntryMatch(x, matchId, patch) : x)));

  const clearAll = async () => {
    const ok = await confirm({
      title: "Apagar todo o histórico?",
      message: `${history.length} pelada${history.length === 1 ? "" : "s"} serão removidas, junto com as estatísticas.`,
      confirmLabel: "Apagar tudo",
      danger: true,
    });
    if (!ok) return;
    const snapshot = history;
    setHistory(() => []);
    setOpenId(null);
    setEditingId(null);
    toast("Histórico apagado", () => setHistory(() => snapshot));
  };

  const detail = (e: HistoryEntry, box: string) => {
    const played = e.matches.filter((m) => m.winner !== null).length;
    return (
      <div className={`space-y-3 ${box}`}>
        {played > 0 && (
          <section className="rounded-xl bg-field p-2">
            <h3 className="mb-1 font-bold">🏆 Ranking final</h3>
            <RankingTable rank={e.ranking} meta={e.meta} />
          </section>
        )}
        <div className="grid gap-2 xl:[grid-template-columns:repeat(auto-fill,minmax(14rem,1fr))]">
          {e.teams.map((team, i) => (
            <section
              // biome-ignore lint/suspicious/noArrayIndexKey: times são identificados pela posição
              key={i}
              className="rounded-xl bg-field p-2"
            >
              <h3 className="flex items-center gap-1.5 font-bold">
                <TeamDot color={teamInfo(e.meta, i).color} />
                {teamInfo(e.meta, i).name}{" "}
                <span className="font-normal text-muted">({team.length})</span>
              </h3>
              <ul className="text-sm">
                {team.map((p) => (
                  <li key={p.id} className={p.joker ? "text-muted" : ""}>
                    {p.joker && "🃏 "}
                    {p.name} {p.isBeginner && "🔰"}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {editingId === e.id && (
          <section className="rounded-xl bg-field p-2">
            <h3 className="mb-1.5 font-bold">✏️ Corrigir jogos</h3>
            <HistoryMatchEditor
              entry={e}
              onChange={(matchId, patch) => editMatch(e.id, matchId, patch)}
            />
          </section>
        )}
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={() => setEditingId(editingId === e.id ? null : e.id)}
            className="col-span-2 h-11 rounded-xl bg-btn font-semibold text-accent xl:col-span-1 xl:h-12"
          >
            {editingId === e.id ? "✔️ Concluir edição" : "✏️ Editar jogos"}
          </button>
          <button
            type="button"
            onClick={() => share(e)}
            className="h-12 rounded-xl bg-ok font-semibold text-white"
          >
            📲 Compartilhar
          </button>
          <button
            type="button"
            onClick={() => copy(e)}
            className="h-12 rounded-xl bg-btn font-semibold text-accent"
          >
            {copiedId === e.id ? "✅ Copiado!" : "📋 Copiar resumo"}
          </button>
          <button
            type="button"
            onClick={() => remove(e)}
            className="col-span-2 h-12 rounded-xl bg-danger/15 font-semibold text-danger xl:col-span-1"
          >
            🗑️ Excluir
          </button>
        </div>
      </div>
    );
  };

  const byPeriod = filterHistory(history, { query: "", days });
  const shown = filterHistory(history, { query, days });

  if (history.length === 0) {
    return (
      <p className="py-10 text-center text-faint">
        Nenhuma pelada salva ainda. Use "Encerrar pelada e salvar" na aba Times.
      </p>
    );
  }

  if (wide) {
    const selected = shown.find((x) => x.id === openId) ?? shown[0];
    return (
      <div className="flex h-full min-h-0 flex-col gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-64">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "peladas", label: "Peladas" },
                { value: "players", label: "Jogadores" },
              ]}
            />
          </div>
          {view === "peladas" && (
            <input
              type="search"
              aria-label="Buscar jogador"
              placeholder="Buscar peladas por jogador"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-10 w-72 rounded-lg bg-panel px-3 text-sm text-main placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent/60"
            />
          )}
          <div className="flex gap-2">
            {PERIODS.map((p) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={days === p.days}
                onClick={() => setDays(p.days)}
                className={`h-9 rounded-full px-3.5 text-sm font-medium ${
                  days === p.days ? "bg-accent text-white" : "bg-accent/10 text-accent"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={clearAll}
            className="ml-auto h-9 rounded-lg px-3 text-sm font-medium text-danger hover:bg-danger/10"
          >
            Apagar todo o histórico
          </button>
        </div>

        {view === "players" ? (
          <div className="min-h-0 flex-1 overflow-y-auto pb-6">
            <PlayerStats history={byPeriod} />
          </div>
        ) : shown.length === 0 ? (
          <p className="py-8 text-center text-faint">Nenhuma pelada encontrada com esse filtro.</p>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-[22rem_minmax(0,1fr)] gap-5">
            <ul className="min-h-0 space-y-1.5 overflow-y-auto pb-6 pr-1">
              {shown.map((e) => {
                const top = e.ranking[0];
                const played = e.matches.filter((m) => m.winner !== null).length;
                const on = selected?.id === e.id;
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setOpenId(e.id);
                        setEditingId(null);
                      }}
                      className={`row-hover w-full rounded-xl px-3 py-2.5 text-left ${
                        on ? "bg-accent/15 ring-1 ring-accent" : "bg-item"
                      }`}
                    >
                      <div className="font-semibold">{formatDateTime(e.savedAt)}</div>
                      <div className="text-sm text-muted">
                        {e.teams.length} times · {played} jogo{played === 1 ? "" : "s"}
                        {top && top.played > 0 && ` · 🥇 ${teamInfo(e.meta, top.team).name}`}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="min-h-0 overflow-y-auto pb-6 pr-1">
              {selected && (
                <div className="rounded-2xl bg-item">
                  <div className="border-b border-line px-4 py-3 text-lg font-bold">
                    {formatDateTime(selected.savedAt)}
                  </div>
                  {detail(selected, "p-4")}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3 md:mx-auto md:max-w-3xl xl:max-w-6xl">
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: "peladas", label: "Peladas" },
          { value: "players", label: "Jogadores" },
        ]}
      />
      <div className="space-y-2">
        {view === "peladas" && (
          <input
            type="search"
            aria-label="Buscar jogador"
            placeholder="Buscar peladas por jogador"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 w-full rounded-xl bg-panel px-3 text-base text-main placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent/60"
          />
        )}
        <div className="flex gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={days === p.days}
              onClick={() => setDays(p.days)}
              className={`h-9 rounded-full px-3.5 text-sm font-medium ${
                days === p.days ? "bg-accent text-white" : "bg-accent/10 text-accent"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {view === "players" ? (
        <PlayerStats history={byPeriod} />
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-faint">Nenhuma pelada encontrada com esse filtro.</p>
      ) : (
        <ul className="space-y-2 xl:grid xl:grid-cols-2 xl:items-start xl:gap-2 xl:space-y-0">
          {shown.map((e) => {
            const open = openId === e.id;
            const top = e.ranking[0];
            const played = e.matches.filter((m) => m.winner !== null).length;
            return (
              <li key={e.id} className="overflow-hidden rounded-2xl bg-item">
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : e.id)}
                  className="flex w-full items-center justify-between gap-2 p-3 text-left"
                >
                  <div>
                    <div className="font-semibold">{formatDateTime(e.savedAt)}</div>
                    <div className="text-sm text-muted">
                      {e.teams.length} times · {played} jogo{played === 1 ? "" : "s"}
                      {top && top.played > 0 && ` · 🥇 ${teamInfo(e.meta, top.team).name}`}
                    </div>
                  </div>
                  <span className="text-xl">{open ? "▲" : "▼"}</span>
                </button>

                {open && detail(e, "border-t border-line p-3")}
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        onClick={clearAll}
        className="h-11 w-full rounded-xl text-sm font-medium text-danger"
      >
        Apagar todo o histórico
      </button>
    </div>
  );
}
