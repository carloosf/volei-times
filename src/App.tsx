import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { CloudBadge } from "./components/CloudBadge";
import { GroupSheet } from "./components/GroupSheet";
import { HistoryTab } from "./components/HistoryTab";
import { LiveBar } from "./components/LiveBar";
import type { LiveState } from "./components/MatchesPanel";
import { PlayersTab } from "./components/PlayersTab";
import { Scoreboard } from "./components/Scoreboard";
import { ShortcutsHelp } from "./components/ShortcutsHelp";
import { SidebarFooter } from "./components/SidebarFooter";
import { TeamsTab, type TeamsView } from "./components/TeamsTab";
import { useFeedback } from "./components/feedback";
import { Icons } from "./components/ui";
import { setKeepAwake } from "./lib/device";
import { addEntry, makeEntry } from "./lib/history";
import { type Match, liveMatch } from "./lib/schedule";
import { type Side, addPoint, finishMatch, swapSides } from "./lib/scoring";
import {
  type PointLogEntry,
  isActivatable,
  isTypingTarget,
  logPoint,
  popUndo,
  scoreAction,
} from "./lib/shortcuts";
import { K, useSynced } from "./lib/sync";
import { getCloudState } from "./lib/sync/cloudClient";
import { parseJoinInput } from "./lib/sync/group";
import { teamInfo } from "./lib/teams";
import { useWide } from "./lib/useMedia";
import { type SavedDraw, uid } from "./lib/utils";

type Tab = "players" | "teams" | "history";

const TABS: { key: Tab; label: string; icon: ReactNode }[] = [
  { key: "players", label: "Jogadores", icon: Icons.players },
  { key: "teams", label: "Times", icon: Icons.teams },
  { key: "history", label: "Histórico", icon: Icons.history },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("players");
  const [teamsView, setTeamsView] = useState<TeamsView>("draw");
  const [groupOpen, setGroupOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState<string | null>(null);

  // link de convite (…/#grupo=CÓDIGO): abre a tela do grupo já com o código preenchido
  useEffect(() => {
    const code = parseJoinInput(window.location.hash);
    if (!code) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    if (getCloudState().group.code !== code) {
      setInviteCode(code);
      setGroupOpen(true);
    }
  }, []);
  const [theme, setTheme] = useSynced(K.theme);
  const [players, setPlayers] = useSynced(K.players);
  const [history, setHistory] = useSynced(K.history);
  const [config, setConfig] = useSynced(K.config);
  const [rules, setRules] = useSynced(K.rules);
  const [draw, setDraw] = useSynced(K.draw);

  const [scoreMode, setScoreMode] = useSynced(K.scoreMode);
  const [target, setTarget] = useSynced(K.target);
  const [activeId, setActiveId] = useState<string | null>(null);
  const wide = useWide();
  const { toast } = useFeedback();
  const [boardOpen, setBoardOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const pointLog = useRef<PointLogEntry[]>([]);
  const onPoint = useCallback((matchId: string, side: Side, delta: number) => {
    pointLog.current = logPoint(pointLog.current, matchId, side, delta);
  }, []);
  const live: LiveState = {
    scoreMode,
    setScoreMode,
    target,
    setTarget,
    activeId,
    setActiveId,
    onPoint,
    openBoard: wide ? () => setBoardOpen(true) : undefined,
  };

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

  // placar em tela cheia só faz sentido com um jogo em andamento
  const boardMatch = boardOpen && scoreMode ? liveM : undefined;
  useEffect(() => {
    if (boardOpen && !boardMatch) setBoardOpen(false);
  }, [boardOpen, boardMatch]);

  // atalhos de teclado (computador): placar na aba Times ou na tela cheia
  const shortcutsActive = wide && (tab === "teams" || boardOpen || helpOpen);
  const keysRef = useRef({ draw, liveM, scoreMode, boardOpen, helpOpen });
  keysRef.current = { draw, liveM, scoreMode, boardOpen, helpOpen };
  useEffect(() => {
    if (!shortcutsActive) return;
    const handler = (e: KeyboardEvent) => {
      const action = scoreAction(e);
      if (!action) return;
      const t = e.target as HTMLElement | null;
      if (isTypingTarget(t)) return;
      const { draw: d, liveM: m, scoreMode: sm, boardOpen: bo, helpOpen: ho } = keysRef.current;
      // com uma janela de confirmação aberta, o teclado é dela
      if (document.querySelector("dialog[open]") && !bo && !ho) return;
      if (action.type === "help") {
        e.preventDefault();
        setHelpOpen((v) => !v);
        return;
      }
      if (action.type === "close") {
        if (ho) setHelpOpen(false);
        else if (bo) setBoardOpen(false);
        return;
      }
      if (ho) return;
      if (action.type === "fullscreen") {
        if (!sm || !m) return;
        e.preventDefault();
        setBoardOpen((v) => !v);
        return;
      }
      if (!sm || !m || !d) return;
      // espaço em botão/link já aciona o próprio botão
      if (action.type === "finish" && isActivatable(t)) return;
      e.preventDefault();
      const setMatches = (fn: (ms: Match[]) => Match[]) =>
        setDraw((cur) => (cur ? { ...cur, matches: fn(cur.matches ?? []) } : cur));
      if (action.type === "point") {
        setMatches((ms) => addPoint(ms, m.id, action.side, action.delta));
        onPoint(m.id, action.side, action.delta);
        setActiveId(m.id);
      } else if (action.type === "undo") {
        const open = (id: string) =>
          (d.matches ?? []).some((x) => x.id === id && x.winner === null);
        const { entry, log } = popUndo(pointLog.current, open);
        pointLog.current = log;
        if (entry) setMatches((ms) => addPoint(ms, entry.matchId, entry.side, -1));
        else toast("Nada para desfazer");
      } else if (action.type === "swap") {
        setMatches((ms) => swapSides(ms, m.id));
      } else if (action.type === "finish") {
        const done = finishMatch(d.matches ?? [], m.id);
        if (!done) {
          toast("Empate: marque um ponto de diferença para finalizar");
          return;
        }
        const w = done.find((x) => x.id === m.id)?.winner;
        setDraw((cur) =>
          cur ? { ...cur, matches: finishMatch(cur.matches ?? [], m.id) ?? cur.matches } : cur,
        );
        setActiveId(null);
        if (w !== null && w !== undefined) toast(`${teamInfo(d.meta, w).name} venceu`);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [shortcutsActive, setDraw, onPoint, toast]);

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
        <div className="flex items-center gap-2">
          <CloudBadge onOpen={() => setGroupOpen(true)} />
          <button
            type="button"
            aria-label="Alternar tema claro/escuro"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-btn text-accent"
          >
            {theme === "dark" ? Icons.sun : Icons.moon}
          </button>
        </div>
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
        <SidebarFooter onGroup={() => setGroupOpen(true)} onShortcuts={() => setHelpOpen(true)} />
      </nav>

      {boardMatch && (
        <Scoreboard
          match={boardMatch}
          meta={draw?.meta}
          target={target}
          onPoint={(side, delta) => {
            setDraw((cur) =>
              cur
                ? { ...cur, matches: addPoint(cur.matches ?? [], boardMatch.id, side, delta) }
                : cur,
            );
            onPoint(boardMatch.id, side, delta);
            setActiveId(boardMatch.id);
          }}
          onFinish={() => {
            setDraw((cur) =>
              cur
                ? { ...cur, matches: finishMatch(cur.matches ?? [], boardMatch.id) ?? cur.matches }
                : cur,
            );
            setActiveId(null);
          }}
          onSwap={() =>
            setDraw((cur) =>
              cur ? { ...cur, matches: swapSides(cur.matches ?? [], boardMatch.id) } : cur,
            )
          }
          onClose={() => setBoardOpen(false)}
        />
      )}
      {helpOpen && <ShortcutsHelp onClose={() => setHelpOpen(false)} />}

      {groupOpen && (
        <GroupSheet
          initialCode={inviteCode}
          onClose={() => {
            setGroupOpen(false);
            setInviteCode(null);
          }}
        />
      )}
    </div>
  );
}
