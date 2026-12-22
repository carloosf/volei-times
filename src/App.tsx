import { type ReactNode, useEffect, useState } from "react";
import { HistoryTab } from "./components/HistoryTab";
import { LiveBar } from "./components/LiveBar";
import type { LiveState } from "./components/MatchesPanel";
import { PlayersTab } from "./components/PlayersTab";
import { TeamsTab, type TeamsView } from "./components/TeamsTab";
import { Icons } from "./components/ui";
import { setKeepAwake } from "./lib/device";
import type { Player } from "./lib/drawTeams";
import { type HistoryEntry, addEntry, makeEntry } from "./lib/history";
import type { PairRule } from "./lib/rules";
import { liveMatch } from "./lib/schedule";
import { type SavedDraw, samplePlayers, uid, useStored } from "./lib/utils";

export interface DrawConfig {
  mode: "teams" | "perTeam";
  value: number;
}

type Theme = "dark" | "light";
type Tab = "players" | "teams" | "history";

const TABS: { key: Tab; label: string; icon: ReactNode }[] = [
  { key: "players", label: "Jogadores", icon: Icons.players },
  { key: "teams", label: "Times", icon: Icons.teams },
  { key: "history", label: "Histórico", icon: Icons.history },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("players");
  const [teamsView, setTeamsView] = useState<TeamsView>("draw");
  const [theme, setTheme] = useStored<Theme>("vt.theme", () => "dark");
  const [players, setPlayers] = useStored<Player[]>("vt.players", samplePlayers);
  const [history, setHistory] = useStored<HistoryEntry[]>("vt.history", () => []);
  const [config, setConfig] = useStored<DrawConfig>("vt.config", () => ({
    mode: "perTeam",
    value: 4,
  }));
  const [rules, setRules] = useStored<PairRule[]>("vt.rules", () => []);
  const [draw, setDraw] = useStored<SavedDraw | null>("vt.draw", () => null);

  const [scoreMode, setScoreMode] = useStored<boolean>("vt.scoreMode", () => false);
  const [target, setTarget] = useStored<number>("vt.target", () => 15);
  const [activeId, setActiveId] = useState<string | null>(null);
  const live: LiveState = { scoreMode, setScoreMode, target, setTarget, activeId, setActiveId };

  const liveM =
    draw && draw.teams.length >= 2 ? liveMatch(draw.matches ?? [], activeId) : undefined;
  const onGames = tab === "teams" && teamsView === "games";
  // a barra aparece quando há um jogo com pontos (ou aberto à mão) e o placar não está na tela
  const liveInProgress =
    scoreMode &&
    liveM !== undefined &&
    ((liveM.scoreA ?? 0) + (liveM.scoreB ?? 0) > 0 || activeId === liveM.id);
  const showLiveBar = liveInProgress && !onGames;

  // tela acesa enquanto há jogo em andamento com o modo placar ligado
  const keepAwake = scoreMode && liveM !== undefined && (onGames || liveInProgress);
  useEffect(() => {
    if (!keepAwake) return;
    setKeepAwake(true);
    return () => {
      setKeepAwake(false);
    };
  }, [keepAwake]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const presentCount = players.filter((p) => p.present).length;

  const finishPelada = (d: SavedDraw) => {
    setHistory((prev) =>
      addEntry(prev, makeEntry(uid(), d.teams, d.matches ?? [], new Date(), d.meta)),
    );
    setDraw(null);
    setTeamsView("draw");
    setTab("history");
  };

  const current = TABS.find((t) => t.key === tab) as (typeof TABS)[number];

  return (
    <div className="mx-auto flex h-full w-full max-w-md flex-col bg-app text-main md:grid md:max-w-none md:grid-cols-[14rem_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)_auto]">
      <header className="flex items-end justify-between px-5 pb-2 pt-[max(1.25rem,env(safe-area-inset-top))] md:col-start-2 md:row-start-1 md:px-6 md:pt-6">
        <div>
          <h1 className="text-[32px] font-bold leading-tight tracking-tight">{current.label}</h1>
          <p className="text-sm text-muted">
            {presentCount} presente{presentCount === 1 ? "" : "s"} de {players.length}
          </p>
        </div>
        <button
          type="button"
          aria-label="Alternar tema claro/escuro"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-btn text-accent"
        >
          {theme === "dark" ? Icons.sun : Icons.moon}
        </button>
      </header>

      <main className="flex-1 overflow-y-auto px-4 pb-6 md:col-start-2 md:row-start-2 md:px-6">
        {tab === "players" ? (
          <div className="pt-2">
            <PlayersTab
              players={players}
              setPlayers={setPlayers}
              rules={rules}
              setRules={setRules}
            />
          </div>
        ) : tab === "teams" ? (
          <TeamsTab
            live={live}
            rules={rules}
            view={teamsView}
            setView={setTeamsView}
            players={players}
            config={config}
            setConfig={setConfig}
            draw={draw}
            setDraw={setDraw}
            onFinish={finishPelada}
          />
        ) : (
          <div className="pt-2">
            <HistoryTab history={history} setHistory={setHistory} />
          </div>
        )}
      </main>

      {showLiveBar && liveM && (
        <div className="md:col-start-2 md:row-start-3 md:px-3">
          <LiveBar
            match={liveM}
            meta={draw?.meta}
            onOpen={() => {
              setTab("teams");
              setTeamsView("games");
            }}
          />
        </div>
      )}

      <nav className="grid grid-cols-3 border-t border-line bg-nav pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl md:col-start-1 md:row-span-3 md:row-start-1 md:flex md:flex-col md:content-start md:gap-1 md:border-r md:border-t-0 md:p-3 md:pt-8">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium md:h-12 md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-4 md:text-sm ${
              tab === t.key ? "text-accent md:bg-accent/10" : "text-faint md:hover:bg-btn"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
