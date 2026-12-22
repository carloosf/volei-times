import { useState } from "react";
import { shareText } from "../lib/device";
import {
  type DrawConfig,
  type MemberRef,
  type Player,
  checkTeams,
  drawTeams,
  fillWithJokers,
  jokerTargetSize,
  moveMember,
  teamCountFromSize,
  toMember,
} from "../lib/drawTeams";
import { type PairRule, activeRules } from "../lib/rules";
import { hasResults, roundRobin, standings } from "../lib/schedule";
import { K, useSynced } from "../lib/sync";
import { MAX_TEAM_NAME, TEAM_COLORS, carryMeta, setTeamMeta, teamInfo } from "../lib/teams";
import { useWide } from "../lib/useMedia";
import { type SavedDraw, copyText, formatForWhatsApp } from "../lib/utils";
import { type LiveState, MatchesPanel } from "./MatchesPanel";
import { RankingTable } from "./RankingTable";
import { useFeedback } from "./feedback";
import { Icons, SectionTitle, Segmented, SwitchRow, TeamDot } from "./ui";

export type TeamsView = "draw" | "games" | "ranking";

interface Props {
  view: TeamsView;
  setView: (v: TeamsView) => void;
  live: LiveState;
  rules: PairRule[];
  players: Player[];
  config: DrawConfig;
  setConfig: (c: DrawConfig) => void;
  draw: SavedDraw | null;
  setDraw: (d: SavedDraw | null) => void;
  /** encerra a pelada: App salva no histórico e limpa o sorteio */
  onFinish: (draw: SavedDraw) => void;
}

const bigBtn =
  "lg:col-start-1 h-14 w-full rounded-2xl bg-accent text-lg font-semibold text-white disabled:opacity-40";

export function TeamsTab({
  view,
  setView,
  live,
  rules,
  players,
  config,
  setConfig,
  draw,
  setDraw,
  onFinish,
}: Props) {
  const { confirm } = useFeedback();
  const wide = useWide();
  const [dragFrom, setDragFrom] = useState<MemberRef | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [editingTeam, setEditingTeam] = useState<number | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [selected, setSelected] = useState<MemberRef | null>(null);
  const [jokers, setJokers] = useSynced(K.jokers);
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
    const res = drawTeams(
      players,
      teamCount,
      Math.random,
      activeRules(rules, new Set(present.map((p) => p.id))),
    );
    let teams = res.teams.map((t) => t.map(toMember));
    if (jokers) teams = fillWithJokers(teams, jokerTargetSize(config.mode, config.value, teams));
    setDraw({
      matches: roundRobin(teams.length, 0),
      warnings: res.warnings,
      teams,
      meta: carryMeta(draw?.meta, teams.length),
    });
    setEditingTeam(null);
    setAdjusting(false);
    setSelected(null);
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

  const applyTeams = (teams: SavedDraw["teams"]) => {
    if (!draw) return;
    setDraw({ ...draw, teams, warnings: checkTeams(teams, players, rules) });
    setSelected(null);
  };

  const pickMember = (ref: MemberRef) => {
    if (!draw) return;
    if (!selected) return setSelected(ref);
    if (selected.team === ref.team && selected.index === ref.index) return setSelected(null);
    if (selected.team === ref.team) return setSelected(ref);
    applyTeams(moveMember(draw.teams, selected, ref.team, ref));
  };

  const endDrag = () => {
    setDragFrom(null);
    setDragOver(null);
  };

  /** solta o jogador num time (vai para o fim) ou sobre outro jogador (troca) */
  const dropOn = (team: number, target?: MemberRef) => {
    if (draw && dragFrom && dragFrom.team !== team) {
      applyTeams(moveMember(draw.teams, dragFrom, team, target));
    }
    endDrag();
  };

  const moveSelectedTo = (team: number) => {
    if (draw && selected) applyTeams(moveMember(draw.teams, selected, team));
  };

  const share = async () => {
    if (!draw) return;
    const r = await shareText(formatForWhatsApp(draw), "Times da pelada");
    if (r === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const copy = async () => {
    if (!draw) return;
    const ok = await copyText(formatForWhatsApp(draw));
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2500);
  };

  const step = (d: number) =>
    setConfig({ ...config, value: Math.max(1, Math.min(20, config.value + d)) });

  const finishBtn = (
    <button
      type="button"
      onClick={finishPelada}
      className="lg:col-start-1 h-12 w-full rounded-2xl bg-btn text-base font-semibold text-accent"
    >
      Encerrar pelada e salvar
    </button>
  );

  const rankingView = draw && (
    <div className="space-y-5 md:mx-auto md:max-w-2xl">
      <section>
        <SectionTitle>Ranking</SectionTitle>
        <div className="rounded-2xl bg-panel p-3">
          {draw.teams.length < 2 ? (
            <p className="py-4 text-center text-faint">O ranking precisa de 2 times ou mais.</p>
          ) : (
            <RankingTable
              rank={standings(draw.teams.length, draw.matches ?? [])}
              meta={draw.meta}
            />
          )}
        </div>
        {!hasResults(draw.matches ?? []) && (
          <p className="pt-2 text-center text-xs text-faint">
            Lance resultados na aba Jogos para ver a classificação.
          </p>
        )}
      </section>
      {finishBtn}
    </div>
  );

  const configPanel = (
    <section className="space-y-3 rounded-2xl bg-panel p-3 lg:col-start-1">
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
  );

  const runPanel = (
    <>
      {draw && hasResults(draw.matches ?? []) ? (
        <button
          type="button"
          onClick={run}
          disabled={present.length === 0}
          className="h-10 w-full rounded-xl text-sm font-medium text-danger disabled:opacity-40 lg:col-start-1"
        >
          Refazer sorteio… (apaga jogos e resultados)
        </button>
      ) : (
        <button type="button" onClick={run} disabled={present.length === 0} className={bigBtn}>
          {draw ? "Sortear novamente" : "Sortear times"}
        </button>
      )}
      {present.length === 0 && (
        <p className="text-center text-sm text-faint lg:col-start-1">
          Marque ao menos um jogador como presente na aba Jogadores para sortear.
        </p>
      )}

      {draw && draw.warnings.length > 0 && (
        <div className="space-y-1 rounded-2xl bg-warn/15 p-3 text-sm lg:col-start-1">
          {draw.warnings.map((w) => (
            <p key={w}>⚠️ {w}</p>
          ))}
        </div>
      )}
    </>
  );

  const teamsPanel = draw && (
    <section className="lg:col-start-2 lg:row-span-6 lg:row-start-1">
      <div className="flex items-end justify-between">
        <SectionTitle>Times</SectionTitle>
        <button
          type="button"
          onClick={() => {
            setAdjusting(!adjusting);
            setSelected(null);
          }}
          className={`mb-1.5 h-8 rounded-full px-3 text-sm font-medium ${
            adjusting ? "bg-accent text-white" : "bg-accent/10 text-accent"
          }`}
        >
          {adjusting ? "Concluir ajuste" : "Ajustar times"}
        </button>
      </div>
      {wide && !adjusting && (
        <p className="pb-2 text-xs text-muted">
          Arraste um jogador para outro time (ou sobre outro jogador, para trocar).
        </p>
      )}
      {adjusting && (
        <p className="pb-2 text-xs text-muted">
          Toque num jogador e depois em outro jogador (troca) ou em "Mover para cá".
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2 xl:[grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))]">
        {draw.teams.map((team, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: times são identificados pela posição
            key={i}
            onDragOver={(e) => {
              if (dragFrom && dragFrom.team !== i) {
                e.preventDefault();
                setDragOver(i);
              }
            }}
            onDragLeave={() => setDragOver((cur) => (cur === i ? null : cur))}
            onDrop={(e) => {
              e.preventDefault();
              dropOn(i);
            }}
            className={`overflow-hidden rounded-2xl bg-item ${
              dragOver === i ? "ring-2 ring-accent" : ""
            }`}
          >
            <div className="flex items-center gap-2 px-3 pb-1 pt-3">
              <TeamDot color={teamInfo(draw.meta, i).color} size={14} />
              <h3 className="min-w-0 flex-1 truncate font-bold">{teamInfo(draw.meta, i).name}</h3>
              <span className="text-muted">{team.length}</span>
              <button
                type="button"
                aria-label={`Personalizar ${teamInfo(draw.meta, i).name}`}
                onClick={() => setEditingTeam(editingTeam === i ? null : i)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-accent"
              >
                {Icons.edit}
              </button>
            </div>
            {editingTeam === i && (
              <div className="mx-3 mb-2 space-y-2 rounded-xl bg-field p-2.5">
                <input
                  // biome-ignore lint/a11y/noAutofocus: abre ao tocar em editar
                  autoFocus
                  aria-label="Nome do time"
                  maxLength={MAX_TEAM_NAME}
                  placeholder={`Time ${i + 1}`}
                  defaultValue={draw.meta?.[i]?.name ?? ""}
                  onChange={(e) =>
                    setDraw({
                      ...draw,
                      meta: setTeamMeta(draw.meta, i, { name: e.target.value }),
                    })
                  }
                  className="h-11 w-full rounded-lg bg-item px-3 text-base text-main placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent/60"
                />
                <div className="flex flex-wrap gap-2">
                  {TEAM_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Cor ${c}`}
                      aria-pressed={teamInfo(draw.meta, i).color === c}
                      onClick={() =>
                        setDraw({
                          ...draw,
                          meta: setTeamMeta(draw.meta, i, { color: c }),
                        })
                      }
                      className={`h-9 w-9 rounded-full ${
                        teamInfo(draw.meta, i).color === c
                          ? "ring-2 ring-main ring-offset-2 ring-offset-field"
                          : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingTeam(null)}
                  className="h-10 w-full rounded-lg bg-accent text-sm font-semibold text-white"
                >
                  Pronto
                </button>
              </div>
            )}
            <ul className="divide-y divide-line">
              {team.map((p, idx) => {
                const isSel = selected?.team === i && selected.index === idx;
                const label = (
                  <>
                    {p.joker && "🃏 "}
                    {p.name} {p.isBeginner && "🔰"}
                  </>
                );
                return (
                  <li
                    key={p.id}
                    draggable={wide && !adjusting}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", p.name);
                      setDragFrom({ team: i, index: idx });
                    }}
                    onDragEnd={endDrag}
                    onDragOver={(e) => {
                      if (dragFrom && dragFrom.team !== i) {
                        e.preventDefault();
                        e.stopPropagation();
                        setDragOver(i);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      dropOn(i, { team: i, index: idx });
                    }}
                    className={`${p.joker ? "text-muted" : ""} ${
                      wide && !adjusting ? "row-hover cursor-grab active:cursor-grabbing" : ""
                    } ${dragFrom?.team === i && dragFrom.index === idx ? "opacity-40" : ""}`}
                  >
                    {adjusting ? (
                      <button
                        type="button"
                        aria-pressed={isSel}
                        onClick={() => pickMember({ team: i, index: idx })}
                        className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-base ${
                          isSel ? "bg-accent/15 font-semibold text-accent" : ""
                        }`}
                      >
                        <span>{label}</span>
                        <span className="text-xs text-faint">{isSel ? "selecionado" : "⇄"}</span>
                      </button>
                    ) : (
                      <div className="px-3 py-2 text-base">{label}</div>
                    )}
                  </li>
                );
              })}
            </ul>
            {adjusting && selected && selected.team !== i && (
              <button
                type="button"
                onClick={() => moveSelectedTo(i)}
                className="h-11 w-full border-t border-line text-sm font-semibold text-accent"
              >
                Mover {draw.teams[selected.team]?.[selected.index]?.name} para cá
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );

  const shareRow = draw && (
    <div className="grid grid-cols-[2fr_1fr] gap-2 lg:col-start-1">
      <button
        type="button"
        onClick={share}
        className="h-12 rounded-2xl bg-ok text-base font-semibold text-white"
      >
        📲 Compartilhar
      </button>
      <button
        type="button"
        onClick={copy}
        className="h-12 rounded-2xl bg-btn text-base font-semibold text-accent"
      >
        {copied ? "Copiado ✓" : "Copiar"}
      </button>
    </div>
  );

  if (wide && draw) {
    return (
      <div className="grid h-full grid-cols-[19rem_minmax(0,1fr)_minmax(22rem,26rem)] gap-5 2xl:grid-cols-[20rem_minmax(0,1fr)_28rem]">
        <div className="min-h-0 space-y-4 overflow-y-auto pb-6 pr-1 pt-2">
          {configPanel}
          {runPanel}
          {shareRow}
          {finishBtn}
        </div>
        <div className="min-h-0 overflow-y-auto pb-6 pr-1 pt-2">{teamsPanel}</div>
        <div className="min-h-0 space-y-4 overflow-y-auto pb-6 pr-1 pt-2">
          {draw.teams.length >= 2 && (
            <section>
              <SectionTitle>Ranking</SectionTitle>
              <div className="rounded-2xl bg-panel p-3">
                <RankingTable
                  rank={standings(draw.teams.length, draw.matches ?? [])}
                  meta={draw.meta}
                />
              </div>
            </section>
          )}
          <MatchesPanel draw={draw} setDraw={setDraw} live={live} embedded />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {draw && (
        <div className="sticky top-0 z-10 -mx-4 bg-app px-4 pb-2 pt-2 md:-mx-6 md:px-6">
          <div className="md:max-w-md">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "draw", label: "Sorteio" },
                { value: "games", label: "Jogos" },
                { value: "ranking", label: "Ranking" },
              ]}
            />
          </div>
        </div>
      )}
      {draw && view === "games" ? (
        <MatchesPanel draw={draw} setDraw={setDraw} live={live} />
      ) : draw && view === "ranking" ? (
        rankingView
      ) : (
        <div
          className={`space-y-5 ${
            draw
              ? "lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-x-5 lg:space-y-0 lg:gap-y-5"
              : "md:mx-auto md:max-w-md"
          }`}
        >
          {configPanel}
          {runPanel}
          {draw && (
            <>
              {teamsPanel}
              {shareRow}
              {finishBtn}
            </>
          )}
        </div>
      )}
    </div>
  );
}
