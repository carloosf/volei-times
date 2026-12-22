import { useLongPress, vibrate } from "../lib/device";
import { type Match, isSetWon } from "../lib/schedule";

interface SideProps {
  team: number;
  score: number;
  onPoint: (delta: number) => void;
}

function Side({ team, score, onPoint }: SideProps) {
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
      <div className="font-semibold">Time {team + 1}</div>
      <div className="text-6xl font-bold tabular-nums" {...press}>
        {score}
      </div>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <button
          type="button"
          aria-label={`Tirar ponto do time ${team + 1}`}
          onClick={minus}
          className="h-14 rounded-xl bg-btn text-2xl"
        >
          −
        </button>
        <button
          type="button"
          aria-label={`Ponto para o time ${team + 1} (segure para tirar)`}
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
  target: number;
  onScore: (side: "A" | "B", delta: number) => void;
  onFinish: () => void;
}

/** Placar ao vivo do jogo em andamento. A meta só destaca o botão: nunca bloqueia. */
export function LiveScore({ match: m, target, onScore, onFinish }: Props) {
  const a = m.scoreA ?? 0;
  const b = m.scoreB ?? 0;
  const reached = isSetWon(a, b, target);

  return (
    <div className="space-y-3 rounded-2xl bg-accent/10 p-3 ring-1 ring-accent">
      <p className="text-xs font-semibold text-accent">
        ▶ Em jogo · meta de {target} pts (segure o +1 para desfazer)
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Side team={m.a} score={a} onPoint={(d) => onScore("A", d)} />
        <Side team={m.b} score={b} onPoint={(d) => onScore("B", d)} />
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
