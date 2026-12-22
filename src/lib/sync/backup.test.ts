import { describe, expect, it } from "vitest";
import {
  type BackupData,
  type BackupInfo,
  CHUNK_CHARS,
  backupLabel,
  dailyId,
  dayKey,
  expired,
  extraId,
  hasDaily,
  parseBackup,
  serializeBackup,
  splitChunks,
} from "./backup";

const data = (over: Partial<Omit<BackupData, "v">> = {}): Omit<BackupData, "v"> => ({
  players: [{ id: "p1", name: "Ana", isBeginner: false, invitedBy: null, present: true }],
  rules: [],
  history: [],
  config: { mode: "perTeam", value: 4 },
  jokers: true,
  ...over,
});
const info = (id: string, createdAt: number): BackupInfo => ({
  id,
  createdAt,
  counts: { players: 1, rules: 0, history: 0 },
  parts: 1,
});
const DAY = 86_400_000;

describe("serializar e ler o backup", () => {
  it("ida e volta preserva tudo e conta os itens", () => {
    const d = data({ rules: [{ id: "r", a: "p1", b: "p2", type: "apart" }] });
    const { parts, counts } = serializeBackup(d);
    expect(counts).toEqual({ players: 1, rules: 1, history: 0 });
    expect(parseBackup(parts)).toEqual({ v: 1, ...d });
  });

  it("backup grande vira vários pedaços e volta inteiro (com acentos)", () => {
    const names = Array.from({ length: 12000 }, (_, i) => `Jogador ação ${i} ✓`);
    const players = names.map((name, i) => ({
      id: `p${i}`,
      name,
      isBeginner: false,
      invitedBy: null,
      present: true,
    }));
    const { parts } = serializeBackup(data({ players }));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= CHUNK_CHARS)).toBe(true);
    expect(parseBackup(parts)?.players).toHaveLength(12000);
  });

  it("faltando um pedaço ou dado ruim, devolve null", () => {
    const players = Array.from({ length: 12000 }, (_, i) => ({
      id: `p${i}`,
      name: `Jogador ${i}`,
      isBeginner: false,
      invitedBy: null,
      present: true,
    }));
    const { parts } = serializeBackup(data({ players }));
    expect(parseBackup(parts.slice(1))).toBeNull();
    expect(parseBackup(["{quebrado"])).toBeNull();
    expect(
      parseBackup([
        '{"v":2,"players":[],"rules":[],"history":[],"jokers":true,"config":{"mode":"teams","value":2}}',
      ]),
    ).toBeNull();
    expect(
      parseBackup([
        '{"v":1,"players":[],"rules":[],"history":[],"jokers":true,"config":{"mode":"x","value":2}}',
      ]),
    ).toBeNull();
  });

  it("splitChunks sempre devolve ao menos um pedaço", () => {
    expect(splitChunks("")).toEqual([""]);
    expect(splitChunks("abcdef", 4)).toEqual(["abcd", "ef"]);
  });
});

describe("ids e rótulos", () => {
  const d = new Date(2026, 2, 9, 8, 5, 3); // 09/03/2026 08:05:03 (local)

  it("dia e extras", () => {
    expect(dayKey(d)).toBe("2026-03-09");
    expect(dailyId(d)).toBe("dia-2026-03-09");
    expect(extraId("antes", d)).toBe("antes-2026-03-09-080503");
    expect(extraId("manual", d)).toBe("manual-2026-03-09-080503");
  });

  it("rótulos: hoje, ontem e data", () => {
    const now = new Date(2026, 2, 9, 12, 0, 0);
    const at = (dd: Date, id = "dia-x") => info(id, dd.getTime());
    expect(backupLabel(at(new Date(2026, 2, 9, 10, 30)), now)).toBe("Hoje às 10:30");
    expect(backupLabel(at(new Date(2026, 2, 8, 19, 0)), now)).toBe("Ontem às 19:00");
    expect(backupLabel(at(new Date(2026, 1, 20, 7, 5)), now)).toBe("20/02 às 07:05");
    expect(backupLabel(at(new Date(2026, 2, 9, 11, 0), "antes-x"), now)).toContain(
      "antes de restaurar",
    );
    expect(backupLabel(at(new Date(2026, 2, 9, 11, 0), "manual-x"), now)).toContain("manual");
  });
});

describe("retenção", () => {
  const now = Date.UTC(2026, 2, 31);

  it("só vence quem tem mais de 30 dias", () => {
    const list = [info("a", now - 29 * DAY), info("b", now - 31 * DAY), info("c", now - 90 * DAY)];
    expect(expired(list, now).map((b) => b.id)).toEqual(["b", "c"]);
    expect(expired(list, now, 14).map((b) => b.id)).toEqual(["a", "b", "c"]);
  });

  it("hasDaily reconhece o backup do dia", () => {
    const d = new Date(2026, 2, 9, 9, 0);
    expect(hasDaily([info("dia-2026-03-09", 0)], d)).toBe(true);
    expect(hasDaily([info("dia-2026-03-08", 0), info("manual-2026-03-09-090000", 0)], d)).toBe(
      false,
    );
  });
});
