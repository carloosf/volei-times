import { type ReactNode, useEffect, useState } from "react";
import { HistoryTab } from "./components/HistoryTab";
import { PlayersTab } from "./components/PlayersTab";
import { TeamsTab, type TeamsView } from "./components/TeamsTab";
import { Icons } from "./components/ui";
import type { Player } from "./lib/drawTeams";
import { type HistoryEntry, addEntry, makeEntry } from "./lib/history";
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
  const [draw, setDraw] = useStored<SavedDraw | null>("vt.draw", () => null);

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
    <div className="mx-auto flex h-full max-w-md flex-col bg-app text-main">
      <header className="flex items-end justify-between px-5 pb-2 pt-[max(1.25rem,env(safe-area-inset-top))]">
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

      <main className="flex-1 overflow-y-auto px-4 pb-6 pt-2">
        {tab === "players" ? (
          <PlayersTab players={players} setPlayers={setPlayers} />
        ) : tab === "teams" ? (
          <TeamsTab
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
          <HistoryTab history={history} setHistory={setHistory} />
        )}
      </main>

      <nav className="grid grid-cols-3 border-t border-line bg-nav pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              tab === t.key ? "text-accent" : "text-faint"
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
