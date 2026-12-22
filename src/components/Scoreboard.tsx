import { useEffect } from "react";
import { vibrate } from "../lib/device";
import { type Match, isSetWon } from "../lib/schedule";
import type { Side } from "../lib/scoring";
import { type TeamMeta, teamInfo } from "../lib/teams";

interface Props {
  match: Match;
  meta?: TeamMeta[];
  target: number;
  onPoint: (side: Side, delta: number) => void;
  onFinish: () => void;
  onSwap: () => void;
  onClose: () => void;
}

/** Placar em tela cheia, para projetar numa TV ou deixar à vista na quadra. */
export function Scoreboard({ match: m, meta, target, onPoint, onFinish, onSwap, onClose }: Props) {
  const a = teamInfo(meta, m.a);
  const b = teamInfo(meta, m.b);
  const sa = m.scoreA ?? 0;
  const sb = m.scoreB ?? 0;
  const reached = isSetWon(sa, sb, target);

  // tela cheia do navegador (se permitir); sair dela pelo navegador também fecha o placar
  useEffect(() => {
    const root = document.documentElement;
    let entered = false;
    root
      .requestFullscreen?.()
      .then(() => {
        entered = true;
      })
      .catch(() => {
        /* sem permissão: segue como tela cheia da página */
      });
    const onChange = () => {
      if (entered && !document.fullscreenElement) onClose();
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [onClose]);

  const half = (side: Side, info: { name: string; color: string }, score: number) => (
    <button
      type="button"
      aria-label={`Ponto para ${info.name} (clique direito tira um ponto)`}
      onClick={() => {
        onPoint(side, 1);
        vibrate(30);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onPoint(side, -1);
      }}
      className="group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-[2vh] px-4 text-white"
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[1.4vh]"
        style={{ backgroundColor: info.color }}
      />
      <span className="max-w-full truncate text-[5vw] font-bold leading-none">{info.name}</span>
      <span className="text-[26vw] font-bold leading-none tabular-nums">{score}</span>
      <span className="text-[1.6vw] opacity-0 transition-opacity group-hover:opacity-60">
        clique para +1
      </span>
    </button>
  );

  return (
    <dialog
      open
      aria-label="Placar em tela cheia"
      className="fixed inset-0 z-50 m-0 flex h-full w-full max-w-none flex-col bg-black p-0 text-white"
    >
      <div className="flex items-center justify-between px-6 py-3 text-[1.6vw] text-white/70">
        <span>Rodada {m.round}</span>
        <span className={reached ? "font-semibold text-[#30d158]" : ""}>
          {reached ? "Meta atingida · Espaço finaliza" : `Meta de ${target} pontos`}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-white/10 px-4 py-1.5 text-[1.4vw] text-white"
        >
          Sair (Esc)
        </button>
      </div>

      <div className="flex min-h-0 flex-1 divide-x divide-white/15">
        {half("A", a, sa)}
        {half("B", b, sb)}
      </div>

      <div className="flex items-center justify-center gap-4 px-6 py-4 text-[1.5vw]">
        <button type="button" onClick={onSwap} className="rounded-full bg-white/10 px-5 py-2">
          ⇄ Inverter (I)
        </button>
        <button
          type="button"
          disabled={sa === sb}
          onClick={() => {
            vibrate(300);
            onFinish();
          }}
          className={`rounded-full px-6 py-2 font-semibold disabled:opacity-30 ${
            reached ? "bg-[#30d158] text-black" : "bg-white/15"
          }`}
        >
          Finalizar jogo (Espaço)
        </button>
        <span className="text-white/50">← → ponto · Shift tira · Z desfaz</span>
      </div>
    </dialog>
  );
}
