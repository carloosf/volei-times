import type { Standing } from "../lib/schedule";
import { type TeamMeta, teamInfo } from "../lib/teams";
import { TeamDot } from "./ui";

export function RankingTable({ rank, meta }: { rank: Standing[]; meta?: TeamMeta[] }) {
  const anyPlayed = rank.some((r) => r.played > 0);
  const hasPoints = rank.some((r) => r.pf + r.pa > 0);

  return (
    <table className="w-full text-left text-base">
      <thead className="text-xs text-muted">
        <tr>
          <th className="w-8">#</th>
          <th>Time</th>
          <th className="text-center">J</th>
          <th className="text-center">V</th>
          <th className="text-center">D</th>
          {hasPoints && <th className="text-center">Saldo</th>}
        </tr>
      </thead>
      <tbody>
        {rank.map((r, i) => (
          <tr key={r.team} className="border-t border-line">
            <td className="py-2">{anyPlayed && i === 0 ? "🥇" : i + 1}</td>
            <td className="font-medium">
              <span className="flex items-center gap-1.5">
                <TeamDot color={teamInfo(meta, r.team).color} />
                {teamInfo(meta, r.team).name}
              </span>
            </td>
            <td className="text-center">{r.played}</td>
            <td className="text-center font-bold text-ok">{r.wins}</td>
            <td className="text-center text-muted">{r.losses}</td>
            {hasPoints && (
              <td className="text-center tabular-nums text-muted">
                {r.pf - r.pa > 0 ? "+" : ""}
                {r.pf - r.pa}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
