import { type Match, cyclesGenerated, liveMatch, roundRobin } from "../lib/schedule";
import {
  addPoint as addPointTo,
  finishMatch,
  swapSides as swapSidesIn,
  toggleWinner,
} from "../lib/scoring";
import { teamInfo } from "../lib/teams";
import type { SavedDraw } from "../lib/utils";
import { LiveScore } from "./LiveScore";
import { useFeedback } from "./feedback";
import { SectionTitle, SwitchRow, TeamDot } from "./ui";

/** Estado do placar ao vivo, mantido no App para a barra "em andamento" funcionar em qualquer aba. */
export interface LiveState {
  scoreMode: boolean;
  setScoreMode: (v: boolean) => void;
  target: number;
  setTarget: (v: number) => void;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  /** avisa cada ponto lançado pelos botões (alimenta o "desfazer" do teclado) */
  onPoint?: (matchId: string, side: "A" | "B", delta: number) => void;
  /** abre o placar em tela cheia (só no computador) */
  openBoard?: () => void;
}

interface Props {
  draw: SavedDraw;
  setDraw: (d: SavedDraw) => void;
  live: LiveState;
  /** dentro da mesa de jogo (tela larga): sem largura máxima e com o jogo ao vivo fixo no topo */
  embedded?: boolean;
}

const TARGETS = [10, 12, 15];

export function MatchesPanel({ draw, setDraw, live, embedded = false }: Props) {
  const { scoreMode, setScoreMode, target, setTarget, activeId, setActiveId } = live;
  const { toast, confirm } = useFeedback();

  const n = draw.teams.length;
  const matches = draw.matches ?? [];

  if (n < 2) return null;

  const hasPending = matches.some((m) => m.winner === null);
  const allDone = matches.length > 0 && !hasPending;
  const nextId = matches.find((m) => m.winner === null)?.id;
  const liveId = liveMatch(matches, activeId)?.id;

  const update = (id: string, patch: Partial<Match>) =>
    setDraw({ ...draw, matches: matches.map((m) => (m.id === id ? { ...m, ...patch } : m)) });

  const pick = (m: Match, team: number) =>
    setDraw({ ...draw, matches: toggleWinner(matches, m.id, team) });

  const addPoint = (m: Match, side: "A" | "B", d: number) => {
    setDraw({ ...draw, matches: addPointTo(matches, m.id, side, d) });
    live.onPoint?.(m.id, side, d);
  };

  // inverte os lados do jogo (o time da esquerda passa para a direita), levando os pontos junto
  const swapSides = (m: Match) => setDraw({ ...draw, matches: swapSidesIn(matches, m.id) });

  const finish = (m: Match) => {
    const next = finishMatch(matches, m.id);
    if (!next) return;
    setDraw({ ...draw, matches: next });
    setActiveId(null);
  };

  const addCycle = () =>
    setDraw({ ...draw, matches: [...matches, ...roundRobin(n, cyclesGenerated(n, matches))] });

  const resetResults = async () => {
    const ok = await confirm({
      title: "Zerar resultados?",
      message: "Todos os vencedores e placares dos jogos serão apagados.",
      confirmLabel: "Zerar",
      danger: true,
    });
    if (!ok) return;
    const snapshot = draw;
    setDraw({
      ...draw,
      matches: matches.map((m) => ({ ...m, winner: null, scoreA: undefined, scoreB: undefined })),
    });
    toast("Resultados zerados", () => setDraw(snapshot));
  };

  const rounds = [...new Set(matches.map((m) => m.round))];
  // na mesa de jogo, o jogo em andamento fica fixo no topo da coluna
  const pinned =
    embedded && scoreMode ? matches.find((m) => m.winner === null && m.id === liveId) : undefined;
  const customTarget = TARGETS.includes(target) ? "" : String(target);

  const renderMatch = (m: Match) => {
    if (scoreMode && m.winner === null && m.id === liveId) {
      return (
        <LiveScore
          key={m.id}
          match={m}
          meta={draw.meta}
          target={target}
          onScore={(side, d) => addPoint(m, side, d)}
          onFinish={() => finish(m)}
          onSwap={() => swapSides(m)}
          onFullscreen={live.openBoard}
        />
      );
    }

    const done = m.winner !== null;
    const hasScore = m.scoreA !== undefined && m.scoreB !== undefined;
    return (
      <div
        key={m.id}
        className={`rounded-2xl p-2 ${
          m.id === nextId ? "bg-accent/10 ring-1 ring-accent" : "bg-item"
        }`}
      >
        {m.id === nextId && !scoreMode && (
          <p className="mb-1 text-xs font-semibold text-accent">▶ Próximo jogo</p>
        )}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {[m.a, m.b].map((t, idx) => (
            <button
              key={t}
              type="button"
              onClick={() => !scoreMode && pick(m, t)}
              className={`h-14 rounded-xl text-base font-semibold ${
                m.winner === t
                  ? "bg-ok text-white"
                  : done
                    ? "bg-btn text-faint"
                    : "bg-btn text-main"
              } ${idx === 1 ? "order-3" : "order-1"}`}
            >
              <span className="flex items-center justify-center gap-1.5">
                {m.winner === t ? "🏆" : <TeamDot color={teamInfo(draw.meta, t).color} />}
                <span className="truncate">{teamInfo(draw.meta, t).name}</span>
                {hasScore && (
                  <span className="tabular-nums">· {idx === 0 ? m.scoreA : m.scoreB}</span>
                )}
              </span>
            </button>
          ))}
          <button
            type="button"
            aria-label="Inverter lados do jogo"
            onClick={() => swapSides(m)}
            className="order-2 flex h-10 w-10 items-center justify-center rounded-full bg-btn text-lg text-accent"
          >
            ⇄
          </button>
        </div>
        {scoreMode && (
          <button
            type="button"
            onClick={() => (done ? update(m.id, { winner: null }) : setActiveId(m.id))}
            className={`mt-2 h-10 w-full rounded-lg text-sm ${
              done ? "bg-btn" : "bg-accent font-semibold text-white"
            }`}
          >
            {done ? "↩ Reabrir jogo" : "🔢 Abrir placar"}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className={embedded ? "space-y-4" : "space-y-4 md:mx-auto md:max-w-2xl"}>
      <section className="space-y-3">
        <SectionTitle>Jogos</SectionTitle>
        <div className="rounded-2xl bg-panel p-1.5">
          <SwitchRow label="🔢 Modo placar" checked={scoreMode} onChange={setScoreMode} />
        </div>

        {scoreMode && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>Meta:</span>
            {TARGETS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTarget(t)}
                className={`h-9 rounded-full px-3.5 font-medium ${
                  target === t ? "bg-accent text-white" : "bg-accent/10 text-accent"
                }`}
              >
                {t}
              </button>
            ))}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={999}
              placeholder="Outra"
              aria-label="Meta personalizada"
              value={customTarget}
              onChange={(e) => {
                const v = Math.floor(Number(e.target.value));
                if (v >= 1 && v <= 999) setTarget(v);
              }}
              className={`h-9 w-20 rounded-full border bg-panel px-3 text-main placeholder:text-faint ${
                customTarget ? "border-accent" : "border-line"
              }`}
            />
          </div>
        )}

        {pinned && renderMatch(pinned)}

        {rounds.map((round) => {
          const list = matches.filter((m) => m.round === round && m.id !== pinned?.id);
          if (list.length === 0) return null;
          return (
            <div key={round} className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Rodada {round}
              </h3>
              {list.map(renderMatch)}
            </div>
          );
        })}

        {!scoreMode && (
          <p className="text-center text-xs text-faint">
            Toque no time vencedor (toque de novo para desfazer).
          </p>
        )}
        <button
          type="button"
          onClick={addCycle}
          disabled={!allDone}
          className="h-14 w-full rounded-2xl bg-accent text-base font-semibold text-white disabled:opacity-40"
        >
          Novo turno (todos contra todos)
        </button>
        {!allDone && (
          <p className="text-center text-xs text-faint">
            Termine todos os jogos para liberar um novo turno e manter a mesma quantidade de
            partidas.
          </p>
        )}
        <button
          type="button"
          onClick={resetResults}
          className="h-11 w-full rounded-xl bg-btn text-sm font-medium text-danger"
        >
          Zerar resultados
        </button>
      </section>
    </div>
  );
}
