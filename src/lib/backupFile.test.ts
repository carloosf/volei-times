import { describe, expect, it } from "vitest";
import { backupFileName, makeBackupFile, parseBackupFile } from "./backupFile";

const base = () => ({
  players: [
    { id: "p1", name: "Ana", isBeginner: false, invitedBy: null, present: true },
    { id: "p2", name: "Bia", isBeginner: true, invitedBy: "p1", present: false },
  ],
  rules: [{ id: "r1", a: "p1", b: "p2", type: "apart" as const }],
  history: [
    {
      id: "h1",
      savedAt: "2026-03-01T10:00:00.000Z",
      teams: [[], []],
      matches: [],
      ranking: [],
    },
  ],
  config: { mode: "perTeam" as const, value: 4 },
  jokers: false,
});

describe("arquivo de backup", () => {
  it("ida e volta preserva tudo", () => {
    const text = makeBackupFile(base(), new Date("2026-03-09T12:00:00Z"));
    const res = parseBackupFile(text);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.skipped).toBe(0);
    expect(res.exportedAt).toBe("2026-03-09T12:00:00.000Z");
    expect(res.data).toMatchObject(base());
  });

  it("nome do arquivo com a data", () => {
    expect(backupFileName(new Date(2026, 2, 9))).toBe("pelada-volei-backup-2026-03-09.json");
  });

  it("recusa o que não é um backup do app, JSON ruim e versão desconhecida", () => {
    expect(parseBackupFile("{quebrado")).toMatchObject({ ok: false });
    expect(parseBackupFile('{"players":[]}')).toMatchObject({ ok: false });
    expect(parseBackupFile("[1,2]")).toMatchObject({ ok: false });
    const futuro = JSON.stringify({ ...JSON.parse(makeBackupFile(base())), v: 99 });
    expect(parseBackupFile(futuro)).toMatchObject({ ok: false });
  });

  it("recusa backup sem configurações ou incompleto", () => {
    const f = JSON.parse(makeBackupFile(base()));
    expect(
      parseBackupFile(JSON.stringify({ ...f, config: { mode: "x", value: 4 } })),
    ).toMatchObject({ ok: false });
    expect(
      parseBackupFile(JSON.stringify({ ...f, config: { mode: "teams", value: 0 } })),
    ).toMatchObject({ ok: false });
    expect(parseBackupFile(JSON.stringify({ ...f, history: undefined }))).toMatchObject({
      ok: false,
    });
  });

  it("descarta itens inválidos e conta quantos", () => {
    const f = JSON.parse(makeBackupFile(base()));
    f.players.push({ id: "p1", name: "Repetido" }); // id repetido
    f.players.push({ id: "p3", name: "  " }); // sem nome
    f.players.push("lixo");
    f.rules.push({ id: "r2", a: "p1", b: "fantasma", type: "apart" });
    f.rules.push({ id: "r3", a: "p1", b: "p2", type: "inimigos" });
    f.history.push({ id: "h2" });
    const res = parseBackupFile(JSON.stringify(f));
    expect(res.ok && res.skipped).toBe(6);
    if (res.ok) {
      expect(res.data.players).toHaveLength(2);
      expect(res.data.rules).toHaveLength(1);
      expect(res.data.history).toHaveLength(1);
    }
  });

  it("convidado de anfitrião que não está no arquivo vira jogador comum", () => {
    const b = base();
    b.players = [
      { id: "p2", name: "Bia", isBeginner: true, invitedBy: "sumiu" as never, present: true },
    ];
    b.rules = [];
    const res = parseBackupFile(makeBackupFile(b));
    expect(res.ok && res.data.players[0].invitedBy).toBeNull();
  });
});
