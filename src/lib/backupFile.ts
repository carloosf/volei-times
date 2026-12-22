import type { Player } from "./drawTeams";
import type { HistoryEntry } from "./history";
import type { PairRule } from "./rules";
import { BACKUP_VERSION, type BackupData } from "./sync/backup";

/**
 * Arquivo de backup manual (exportar/importar JSON). Tem o mesmo conteúdo do backup da nuvem
 * (jogadores, regras, histórico e configurações) mais um cabeçalho para reconhecer o arquivo.
 */

export const FILE_APP = "pelada-volei";

export interface BackupFile extends BackupData {
  app: typeof FILE_APP;
  exportedAt: string;
}

export function makeBackupFile(data: Omit<BackupData, "v">, now: Date = new Date()): string {
  const file: BackupFile = {
    app: FILE_APP,
    exportedAt: now.toISOString(),
    v: BACKUP_VERSION,
    ...data,
  };
  return JSON.stringify(file, null, 2);
}

const pad = (n: number) => String(n).padStart(2, "0");

export function backupFileName(now: Date = new Date()): string {
  return `pelada-volei-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export type ParsedBackup =
  | { ok: true; data: BackupData; exportedAt: string | null; skipped: number }
  | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
const isStr = (v: unknown): v is string => typeof v === "string";

/**
 * Lê e confere um arquivo de backup. Itens inválidos são descartados (e contados em `skipped`)
 * em vez de derrubar o app mais tarde; um arquivo que não é do app é recusado.
 */
export function parseBackupFile(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "O arquivo não é um JSON válido." };
  }
  if (!isObj(raw) || raw.app !== FILE_APP) {
    return { ok: false, error: "Este arquivo não é um backup do Pelada Vôlei." };
  }
  if (raw.v !== BACKUP_VERSION) {
    return { ok: false, error: "Versão de backup não suportada. Atualize o app." };
  }
  const config = raw.config;
  if (
    !isObj(config) ||
    (config.mode !== "teams" && config.mode !== "perTeam") ||
    !Number.isInteger(config.value) ||
    (config.value as number) < 1 ||
    (config.value as number) > 99
  ) {
    return { ok: false, error: "O backup está sem as configurações do sorteio." };
  }
  if (!Array.isArray(raw.players) || !Array.isArray(raw.rules) || !Array.isArray(raw.history)) {
    return { ok: false, error: "O backup está incompleto." };
  }

  let skipped = 0;
  const players: Player[] = [];
  const seen = new Set<string>();
  for (const p of raw.players) {
    if (!isObj(p) || !isStr(p.id) || !isStr(p.name) || !p.name.trim() || seen.has(p.id)) {
      skipped++;
      continue;
    }
    seen.add(p.id);
    players.push({
      id: p.id,
      name: p.name,
      isBeginner: p.isBeginner === true,
      invitedBy: isStr(p.invitedBy) ? p.invitedBy : null,
      present: p.present !== false,
    });
  }
  // convidado cujo anfitrião não existe no arquivo vira um jogador comum
  for (const p of players) if (p.invitedBy && !seen.has(p.invitedBy)) p.invitedBy = null;

  const rules: PairRule[] = [];
  for (const r of raw.rules) {
    if (
      !isObj(r) ||
      !isStr(r.id) ||
      !isStr(r.a) ||
      !isStr(r.b) ||
      r.a === r.b ||
      !seen.has(r.a) ||
      !seen.has(r.b) ||
      (r.type !== "together" && r.type !== "apart")
    ) {
      skipped++;
      continue;
    }
    rules.push({ id: r.id, a: r.a, b: r.b, type: r.type });
  }

  const history: HistoryEntry[] = [];
  const hseen = new Set<string>();
  for (const h of raw.history) {
    if (
      !isObj(h) ||
      !isStr(h.id) ||
      !isStr(h.savedAt) ||
      !Array.isArray(h.teams) ||
      !Array.isArray(h.matches) ||
      !Array.isArray(h.ranking) ||
      hseen.has(h.id)
    ) {
      skipped++;
      continue;
    }
    hseen.add(h.id);
    history.push(h as unknown as HistoryEntry);
  }

  return {
    ok: true,
    skipped,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : null,
    data: {
      v: BACKUP_VERSION,
      players,
      rules,
      history,
      config: { mode: config.mode as "teams" | "perTeam", value: config.value as number },
      jokers: raw.jokers !== false,
    },
  };
}
