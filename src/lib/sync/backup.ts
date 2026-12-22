import type { DrawConfig, Player } from "../drawTeams";
import type { HistoryEntry } from "../history";
import type { PairRule } from "../rules";

/**
 * Backup do grupo: uma foto dos dados compartilhados guardada na própria nuvem, imutável (as
 * regras do Firestore não deixam alterar nem apagar antes de 30 dias). O primeiro aparelho que
 * abrir o app no dia grava a foto daquele dia.
 */

export const BACKUP_VERSION = 1;
export const RETENTION_DAYS = 30;
/** Cada pedaço fica bem abaixo do limite de 1 MiB por documento, mesmo com acentos. */
export const CHUNK_CHARS = 300_000;

export interface BackupData {
  v: number;
  players: Player[];
  rules: PairRule[];
  history: HistoryEntry[];
  config: DrawConfig;
  jokers: boolean;
}

export interface BackupCounts {
  players: number;
  rules: number;
  history: number;
}

export interface BackupInfo {
  id: string;
  /** instante da gravação (ms), pelo relógio do servidor */
  createdAt: number;
  counts: BackupCounts;
  parts: number;
}

export function splitChunks(text: string, size = CHUNK_CHARS): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out.length ? out : [""];
}

export function serializeBackup(data: Omit<BackupData, "v">): {
  parts: string[];
  counts: BackupCounts;
} {
  const full: BackupData = { v: BACKUP_VERSION, ...data };
  return {
    parts: splitChunks(JSON.stringify(full)),
    counts: {
      players: data.players.length,
      rules: data.rules.length,
      history: data.history.length,
    },
  };
}

/** Junta os pedaços (na ordem) e valida; null se estiver incompleto ou corrompido. */
export function parseBackup(parts: readonly string[]): BackupData | null {
  try {
    const d = JSON.parse(parts.join("")) as Partial<BackupData>;
    if (
      !d ||
      d.v !== BACKUP_VERSION ||
      !Array.isArray(d.players) ||
      !Array.isArray(d.rules) ||
      !Array.isArray(d.history) ||
      typeof d.jokers !== "boolean" ||
      !d.config ||
      (d.config.mode !== "teams" && d.config.mode !== "perTeam")
    ) {
      return null;
    }
    return d as BackupData;
  } catch {
    return null;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");

/** AAAA-MM-DD no fuso do aparelho. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const dailyId = (d: Date) => `dia-${dayKey(d)}`;

/** Foto extra: antes de restaurar um backup, ou a pedido. */
export function extraId(kind: "antes" | "manual", d: Date): string {
  return `${kind}-${dayKey(d)}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** Rótulo para a lista: "Hoje às 10:30", "ontem", "12/03 às 19:00" (+ tipo). */
export function backupLabel(b: BackupInfo, now: Date = new Date()): string {
  const d = new Date(b.createdAt);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const day =
    dayKey(d) === dayKey(now)
      ? "Hoje"
      : dayKey(d) === dayKey(new Date(now.getTime() - 86_400_000))
        ? "Ontem"
        : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  const kind = b.id.startsWith("antes-")
    ? " (antes de restaurar)"
    : b.id.startsWith("manual-")
      ? " (manual)"
      : "";
  return `${day} às ${time}${kind}`;
}

/** Backups com mais de `days` dias (os únicos que as regras deixam apagar). */
export function expired(
  list: readonly BackupInfo[],
  now: number,
  days = RETENTION_DAYS,
): BackupInfo[] {
  const limit = now - days * 86_400_000;
  return list.filter((b) => b.createdAt < limit);
}

/** Já existe o backup de hoje? */
export function hasDaily(list: readonly BackupInfo[], now: Date): boolean {
  const id = dailyId(now);
  return list.some((b) => b.id === id);
}
