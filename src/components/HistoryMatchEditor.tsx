import type { HistoryEntry, MatchPatch } from "../lib/history";
import { teamInfo } from "../lib/teams";
import { TeamDot } from "./ui";

interface Props {
  entry: HistoryEntry;
  onChange: (matchId: string, patch: MatchPatch) => void;
}

const scoreInput =
  "h-11 w-full rounded-lg bg-item px-1 text-center text-lg font-semibold tabular-nums text-main focus:outline-none focus:ring-2 focus:ring-accent/60";

const toScore = (v: string): number | null => {
  if (v === "") return null;
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 999 ? n : null;
};

/** Corrige vencedor e placar dos jogos de uma pelada salva. */
export function HistoryMatchEditor({ entry, onChange }: Props) {
  if (entry.matches.length === 0) {
    return <p className="text-sm text-muted">Esta pelada não tem jogos registrados.</p>;
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">
        Toque no time para marcar o vencedor (toque de novo para limpar). Mudar o placar atualiza o
        vencedor.
      </p>
      {entry.matches.map((m) => {
        const sides = [
          { team: m.a, score: m.scoreA, key: "scoreA" as const },
          { team: m.b, score: m.scoreB, key: "scoreB" as const },
        ];
        return (
          <div
            key={m.id}
            className="grid grid-cols-[1fr_3rem_3rem_1fr] items-center gap-1.5 rounded-xl bg-field p-1.5"
          >
            {[0, 1, 2, 3].map((slot) => {
              if (slot === 1 || slot === 2) {
                const side = sides[slot - 1];
                return (
                  <input
                    key={slot}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={999}
                    aria-label={`Pontos de ${teamInfo(entry.meta, side.team).name}`}
                    value={side.score ?? ""}
                    onChange={(e) => onChange(m.id, { [side.key]: toScore(e.target.value) })}
                    className={scoreInput}
                  />
                );
              }
              const t = slot === 0 ? m.a : m.b;
              const info = teamInfo(entry.meta, t);
              const won = m.winner === t;
              return (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={won}
                  onClick={() => onChange(m.id, { winner: won ? null : t })}
                  className={`flex h-11 min-w-0 items-center justify-center gap-1 rounded-lg px-1 text-sm font-semibold ${
                    won ? "bg-ok text-white" : "bg-btn"
                  }`}
                >
                  {won ? "🏆" : <TeamDot color={info.color} size={10} />}
                  <span className="truncate">{info.name}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
