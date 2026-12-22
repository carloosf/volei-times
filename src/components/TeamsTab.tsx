import { useState } from "react";
import type { DrawConfig } from "../App";
import {
  type Player,
  drawTeams,
  fillWithJokers,
  jokerTargetSize,
  teamCountFromSize,
  toMember,
} from "../lib/drawTeams";
import { hasResults, roundRobin } from "../lib/schedule";
import { type SavedDraw, copyText, formatForWhatsApp, useStored } from "../lib/utils";
import { MatchesPanel } from "./MatchesPanel";
import { useFeedback } from "./feedback";
import { SectionTitle, Segmented, SwitchRow } from "./ui";

interface Props {
  players: Player[];
  config: DrawConfig;
  setConfig: (c: DrawConfig) => void;
  draw: SavedDraw | null;
  setDraw: (d: SavedDraw | null) => void;
  /** encerra a pelada: App salva no histórico e limpa o sorteio */
  onFinish: (draw: SavedDraw) => void;
}

// bolinhas de identificação dos times (cores de sistema do iOS)
const COLORS = [
  "bg-[#007aff]",
  "bg-[#34c759]",
  "bg-[#ff9500]",
  "bg-[#ff3b30]",
  "bg-[#af52de]",
  "bg-[#5ac8fa]",
];

const bigBtn =
  "h-14 w-full rounded-2xl bg-accent text-lg font-semibold text-white disabled:opacity-40";

export function TeamsTab({ players, config, setConfig, draw, setDraw, onFinish }: Props) {
  const { confirm } = useFeedback();
  const [copied, setCopied] = useState(false);
  const [jokers, setJokers] = useStored<boolean>("vt.jokers", () => true);
  const present = players.filter((p) => p.present);
  const teamCount =
    config.mode === "teams"
      ? Math.max(1, config.value)
      : teamCountFromSize(present.length, config.value);

  const run = async () => {
    if (
      draw?.matches &&
      hasResults(draw.matches) &&
      !(await confirm({
        title: "Sortear de novo?",
        message: "Isso apaga a tabela de jogos, os resultados e o ranking atuais.",
        confirmLabel: "Sortear",
        danger: true,
      }))
    ) {
      return;
    }
    const res = drawTeams(players, teamCount);
    let teams = res.teams.map((t) => t.map(toMember));
    if (jokers) teams = fillWithJokers(teams, jokerTargetSize(config.mode, config.value, teams));
    setDraw({ matches: roundRobin(teams.length, 0), warnings: res.warnings, teams });
    setCopied(false);
  };

  const finishPelada = async () => {
    if (!draw) return;
    const ok = await confirm({
      title: "Encerrar a pelada?",
      message: hasResults(draw.matches ?? [])
        ? "Ela será salva no histórico e o sorteio atual será limpo."
        : "Ainda não há resultados lançados. Salvar mesmo assim e limpar o sorteio atual?",
      confirmLabel: "Encerrar",
    });
    if (ok) onFinish(draw);
  };

  const copy = async () => {
    if (!draw) return;
    const ok = await copyText(formatForWhatsApp(draw));
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2500);
  };

  const step = (d: number) =>
    setConfig({ ...config, value: Math.max(1, Math.min(20, config.value + d)) });

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-2xl bg-panel p-3">
        <Segmented
          value={config.mode}
          onChange={(mode) => setConfig({ mode, value: mode === "teams" ? 2 : 6 })}
          options={[
            { value: "perTeam", label: "Jogadores por time" },
            { value: "teams", label: "Qtd. de times" },
          ]}
        />
        <div className="flex items-center justify-center gap-5 py-1">
          <button
            type="button"
            aria-label="Diminuir"
            onClick={() => step(-1)}
            className="h-12 w-12 rounded-full bg-btn text-3xl leading-none text-accent"
          >
            −
          </button>
          <span className="w-16 text-center text-5xl font-bold tabular-nums">{config.value}</span>
          <button
            type="button"
            aria-label="Aumentar"
            onClick={() => step(1)}
            className="h-12 w-12 rounded-full bg-btn text-3xl leading-none text-accent"
          >
            +
          </button>
        </div>
        {config.mode === "perTeam" && (
          <div className="flex justify-center gap-2">
            {[6, 4, 3].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setConfig({ ...config, value: n })}
                className={`h-9 rounded-full px-4 text-sm font-medium ${
                  config.value === n ? "bg-accent text-white" : "bg-accent/10 text-accent"
                }`}
              >
                {n}x{n}
              </button>
            ))}
          </div>
        )}
        <SwitchRow label="🃏 Completar com coringas" checked={jokers} onChange={setJokers} />
        <p className="text-center text-sm text-muted">
          {present.length} presentes → {teamCount} time{teamCount === 1 ? "" : "s"}
        </p>
      </section>

      <button type="button" onClick={run} disabled={present.length === 0} className={bigBtn}>
        {draw ? "Sortear novamente" : "Sortear times"}
      </button>

      {draw && draw.warnings.length > 0 && (
        <div className="space-y-1 rounded-2xl bg-warn/15 p-3 text-sm">
          {draw.warnings.map((w) => (
            <p key={w}>⚠️ {w}</p>
          ))}
        </div>
      )}

      {draw && (
        <>
          <section>
            <SectionTitle>Times</SectionTitle>
            <div className="grid gap-3">
              {draw.teams.map((team, i) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: times são identificados pela posição
                  key={i}
                  className="overflow-hidden rounded-2xl bg-item"
                >
                  <h3 className="flex items-center gap-2 px-3 pb-1 pt-3 font-bold">
                    <span className={`h-3 w-3 rounded-full ${COLORS[i % COLORS.length]}`} />
                    Time {i + 1}
                    <span className="ml-auto font-normal text-muted">{team.length}</span>
                  </h3>
                  <ul className="divide-y divide-line">
                    {team.map((p) => (
                      <li
                        key={p.id}
                        className={`px-3 py-2 text-base ${p.joker ? "text-muted" : ""}`}
                      >
                        {p.joker && "🃏 "}
                        {p.name} {p.isBeginner && "🔰"}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
          <button
            type="button"
            onClick={copy}
            className="h-12 w-full rounded-2xl bg-ok text-base font-semibold text-white"
          >
            {copied ? "Copiado ✓" : "Copiar para WhatsApp"}
          </button>
          <MatchesPanel draw={draw} setDraw={setDraw} />
          <button
            type="button"
            onClick={finishPelada}
            className="h-12 w-full rounded-2xl bg-btn text-base font-semibold text-accent"
          >
            Encerrar pelada e salvar
          </button>
        </>
      )}
    </div>
  );
}
