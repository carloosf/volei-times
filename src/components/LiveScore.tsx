import { useLongPress, vibrate } from "../lib/device";
import { type Match, isSetWon } from "../lib/schedule";
import { type TeamMeta, teamInfo } from "../lib/teams";
import { TeamDot } from "./ui";

interface SideProps {
  team: number;
  meta?: TeamMeta[];
  score: number;
  onPoint: (delta: number) => void;
}

function Side({ team, meta, score, onPoint }: SideProps) {
  const info = teamInfo(meta, team);
  const plus = () => {
    onPoint(1);
    vibrate(30);
  };
  const minus = () => {
    onPoint(-1);
    vibrate(30);
  };
  // toque curto = +1, toque longo = -1 (no botão e no número)
  const press = useLongPress(plus, minus);

  return (
    <div className="space-y-2 rounded-xl bg-item p-2 text-center">
      <div className="flex items-center justify-center gap-1.5 font-semibold">
        <TeamDot color={info.color} />
        <span className="truncate">{info.name}</span>
      </div>
      <div className="text-6xl font-bold tabular-nums" {...press}>
        {score}
      </div>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <button
          type="button"
          aria-label={`Tirar ponto do time ${info.name}`}
          onClick={minus}
          className="h-14 rounded-xl bg-btn text-2xl"
        >
          −
        </button>
        <button
          type="button"
          aria-label={`Ponto para o time ${info.name} (segure para tirar)`}
          className="h-14 rounded-xl bg-accent text-2xl font-bold text-white "
          {...press}
        >
          +1
        </button>
      </div>
    </div>
  );
}

interface Props {
  match: Match;
  meta?: TeamMeta[];
  target: number;
  onScore: (side: "A" | "B", delta: number) => void;
  onFinish: () => void;
  onSwap: () => void;
  /** só no computador: abre o placar em tela cheia */
  onFullscreen?: () => void;
}

/** Placar ao vivo do jogo em andamento. A meta só destaca o botão: nunca bloqueia. */
export function LiveScore({
  match: m,
  meta,
  target,
  onScore,
  onFinish,
  onSwap,
  onFullscreen,
}: Props) {
  const a = m.scoreA ?? 0;
  const b = m.scoreB ?? 0;
  const reached = isSetWon(a, b, target);

  return (
    <div className="space-y-3 rounded-2xl bg-accent/10 p-3 ring-1 ring-accent">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-accent">
          ▶ Em jogo · meta de {target} pts (segure o +1 para desfazer)
        </p>
        <div className="flex shrink-0 gap-1.5">
          {onFullscreen && (
            <button
              type="button"
              onClick={onFullscreen}
              title="Tela cheia (F)"
              className="h-9 rounded-full bg-btn px-3 text-sm font-medium text-accent"
            >
              ⛶ Tela cheia
            </button>
          )}
          <button
            type="button"
            onClick={onSwap}
            className="h-9 rounded-full bg-btn px-3 text-sm font-medium text-accent"
          >
            ⇄ Inverter
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Side team={m.a} meta={meta} score={a} onPoint={(d) => onScore("A", d)} />
        <Side team={m.b} meta={meta} score={b} onPoint={(d) => onScore("B", d)} />
      </div>
      <button
        type="button"
        disabled={a === b}
        onClick={() => {
          vibrate(300);
          onFinish();
        }}
        className={`h-14 w-full rounded-xl text-base font-semibold text-white disabled:opacity-40 ${
          reached ? "bg-ok ring-2 ring-ok/40" : "bg-faint"
        }`}
      >
        {reached ? "✅ Meta atingida — Finalizar jogo" : "Finalizar jogo"}
      </button>
    </div>
  );
}
