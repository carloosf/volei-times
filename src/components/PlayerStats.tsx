import { useState } from "react";
import type { HistoryEntry } from "../lib/history";
import { type StatSort, playerStats } from "../lib/stats";
import { useWide } from "../lib/useMedia";
import { SectionTitle } from "./ui";

const SORTS: { key: StatSort; label: string }[] = [
  { key: "wins", label: "Vitórias" },
  { key: "winPct", label: "Aproveit." },
  { key: "peladas", label: "Presenças" },
];

/** Ranking de jogadores calculado sobre as peladas salvas. */
export function PlayerStats({ history }: { history: readonly HistoryEntry[] }) {
  const wide = useWide();
  const [sort, setSort] = useState<StatSort>("wins");
  const rows = playerStats(history, sort);

  if (rows.length === 0) {
    return (
      <p className="py-10 text-center text-faint">
        As estatísticas aparecem depois que você salvar a primeira pelada.
      </p>
    );
  }

  if (wide) {
    const head = (key: StatSort | null, label: string, right = true) => (
      <th className={`px-3 py-2 font-semibold ${right ? "text-right" : ""}`}>
        {key ? (
          <button
            type="button"
            aria-pressed={sort === key}
            onClick={() => setSort(key)}
            className={`uppercase tracking-wide ${sort === key ? "text-accent" : ""}`}
          >
            {label}
            {sort === key && " ▼"}
          </button>
        ) : (
          label
        )}
      </th>
    );
    return (
      <section>
        <SectionTitle>
          Jogadores · {history.length} pelada{history.length === 1 ? "" : "s"}
        </SectionTitle>
        <div className="overflow-hidden rounded-2xl bg-item">
          <table className="w-full text-left text-sm">
            <thead className="bg-item text-xs uppercase tracking-wide text-muted">
              <tr className="border-b border-line">
                <th className="w-12 px-3 py-2 font-semibold">#</th>
                {head(null, "Jogador", false)}
                {head("peladas", "Presenças")}
                {head(null, "% presença")}
                {head(null, "Jogos")}
                {head("wins", "Vitórias")}
                {head(null, "Derrotas")}
                {head("winPct", "Aproveit.")}
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {rows.map((r, i) => (
                <tr key={r.id} className="row-hover">
                  <td className="px-3 py-2 text-muted">{i === 0 && r.games > 0 ? "🥇" : i + 1}</td>
                  <td className="px-3 py-2 text-base font-medium">{r.name}</td>
                  <td className="px-3 py-2 text-right">{r.peladas}</td>
                  <td className="px-3 py-2 text-right text-muted">{r.attendancePct}%</td>
                  <td className="px-3 py-2 text-right">{r.games}</td>
                  <td className="px-3 py-2 text-right font-bold text-ok">{r.wins}</td>
                  <td className="px-3 py-2 text-right text-muted">{r.losses}</td>
                  <td className="px-3 py-2 text-right">{r.games ? `${r.winPct}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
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
