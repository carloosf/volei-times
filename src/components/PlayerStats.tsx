import { useState } from "react";
import type { HistoryEntry } from "../lib/history";
import { type StatSort, playerStats } from "../lib/stats";
import { SectionTitle } from "./ui";

const SORTS: { key: StatSort; label: string }[] = [
  { key: "wins", label: "Vitórias" },
  { key: "winPct", label: "Aproveit." },
  { key: "peladas", label: "Presenças" },
];

/** Ranking de jogadores calculado sobre as peladas salvas. */
export function PlayerStats({ history }: { history: readonly HistoryEntry[] }) {
  const [sort, setSort] = useState<StatSort>("wins");
  const rows = playerStats(history, sort);

  if (rows.length === 0) {
    return (
      <p className="py-10 text-center text-faint">
        As estatísticas aparecem depois que você salvar a primeira pelada.
      </p>
    );
  }

  return (
    <section>
      <SectionTitle>
        Jogadores · {history.length} pelada{history.length === 1 ? "" : "s"}
      </SectionTitle>
      <div className="mb-2 flex gap-2">
        {SORTS.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={sort === s.key}
            onClick={() => setSort(s.key)}
            className={`h-9 rounded-full px-3.5 text-sm font-medium ${
              sort === s.key ? "bg-accent text-white" : "bg-accent/10 text-accent"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-item">
        {rows.map((r, i) => (
          <li key={r.id} className="flex items-center gap-3 px-3 py-2.5">
            <span className="w-6 text-center text-sm text-muted">
              {i === 0 && r.games > 0 ? "🥇" : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-base font-medium">{r.name}</div>
              <div className="text-xs text-muted">
                {r.peladas} pelada{r.peladas === 1 ? "" : "s"} · {r.attendancePct}% de presença
              </div>
            </div>
            <div className="text-right text-sm tabular-nums">
              <div>
                <span className="font-bold text-ok">{r.wins}V</span>{" "}
                <span className="text-muted">{r.losses}D</span>
              </div>
              <div className="text-xs text-muted">{r.games ? `${r.winPct}%` : "—"}</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
