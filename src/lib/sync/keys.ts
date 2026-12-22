import type { DrawConfig, Player } from "../drawTeams";
import type { HistoryEntry } from "../history";
import type { PairRule } from "../rules";
import { type SavedDraw, samplePlayers } from "../utils";
import { storeKey } from "./store";

/**
 * Todos os dados persistidos do app, num lugar só. As chaves são as mesmas de antes (`vt.*`),
 * então o que já está salvo nos aparelhos continua valendo.
 *
 * `shared`: dados do grupo (vão para a nuvem quando a sincronização estiver ligada).
 * `device`: preferências pessoais, que ficam só neste aparelho.
 */
export const K = {
  players: storeKey<Player[]>("vt.players", "shared", samplePlayers),
  rules: storeKey<PairRule[]>("vt.rules", "shared", () => []),
  draw: storeKey<SavedDraw | null>("vt.draw", "shared", () => null),
  history: storeKey<HistoryEntry[]>("vt.history", "shared", () => []),
  config: storeKey<DrawConfig>("vt.config", "shared", () => ({ mode: "perTeam", value: 4 })),
  jokers: storeKey<boolean>("vt.jokers", "shared", () => true),

  theme: storeKey<"dark" | "light">("vt.theme", "device", () => "dark"),
  scoreMode: storeKey<boolean>("vt.scoreMode", "device", () => false),
  target: storeKey<number>("vt.target", "device", () => 15),
} as const;
