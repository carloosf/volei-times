import type { Match } from "../lib/schedule";
import { type TeamMeta, teamInfo } from "../lib/teams";
import { TeamDot } from "./ui";

interface Props {
  match: Match;
  meta?: TeamMeta[];
  onOpen: () => void;
}

/** Barra fixa com o jogo em andamento; um toque volta ao placar. */
export function LiveBar({ match: m, meta, onOpen }: Props) {
  const a = teamInfo(meta, m.a);
  const b = teamInfo(meta, m.b);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Jogo em andamento: ${a.name} ${m.scoreA ?? 0} contra ${b.name} ${m.scoreB ?? 0}. Abrir placar`}
      className="mx-3 mb-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-accent px-3 py-2 text-white shadow-lg"
    >
      <span className="flex min-w-0 items-center justify-end gap-1.5 text-sm font-semibold">
        <span className="truncate">{a.name}</span>
        <TeamDot color={a.color} />
      </span>
      <span className="flex items-center gap-2 text-xl font-bold tabular-nums">
        {m.scoreA ?? 0}
        <span className="text-xs font-medium opacity-80">▶ ao vivo</span>
        {m.scoreB ?? 0}
      </span>
      <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
        <TeamDot color={b.color} />
        <span className="truncate">{b.name}</span>
      </span>
    </button>
  );
}
