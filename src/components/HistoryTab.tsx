import { useState } from "react";
import { type HistoryEntry, formatDateTime, formatHistorySummary } from "../lib/history";
import { teamInfo } from "../lib/teams";
import { copyText } from "../lib/utils";
import { PlayerStats } from "./PlayerStats";
import { RankingTable } from "./RankingTable";
import { useFeedback } from "./feedback";
import { Segmented, TeamDot } from "./ui";

interface Props {
  history: HistoryEntry[];
  setHistory: (fn: (prev: HistoryEntry[]) => HistoryEntry[]) => void;
}

export function HistoryTab({ history, setHistory }: Props) {
  const { toast } = useFeedback();
  const [view, setView] = useState<"peladas" | "players">("peladas");
  const [openId, setOpenId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  if (history.length === 0) {
    return (
      <p className="py-10 text-center text-faint">
        Nenhuma pelada salva ainda. Use "Encerrar pelada e salvar" na aba Times.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: "peladas", label: "Peladas" },
          { value: "players", label: "Jogadores" },
        ]}
      />
      {view === "players" ? (
        <PlayerStats history={history} />
      ) : (
        <ul className="space-y-2">
          {history.map((e) => {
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

                {open && (
                  <div className="space-y-3 border-t border-line p-3">
                    {played > 0 && (
                      <section className="rounded-xl bg-field p-2">
                        <h3 className="mb-1 font-bold">🏆 Ranking final</h3>
                        <RankingTable rank={e.ranking} meta={e.meta} />
                      </section>
                    )}
                    <div className="grid gap-2">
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
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => copy(e)}
                        className="h-12 rounded-xl bg-ok font-semibold text-white"
                      >
                        {copiedId === e.id ? "✅ Copiado!" : "📲 Copiar resumo"}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(e)}
                        className="h-12 rounded-xl bg-danger/15 font-semibold text-danger"
                      >
                        🗑️ Excluir
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
