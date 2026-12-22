import { readFileSync } from "node:fs";
import { type RulesTestEnvironment, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { initializeApp } from "firebase/app";
import {
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  initializeFirestore,
  memoryLocalCache,
  setDoc,
} from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Player } from "../drawTeams";
import { dailyId, extraId, hasDaily } from "./backup";
import { createGroup, deleteExpiredBackups, listBackups, readBackup, writeBackup } from "./cloud";
import { generateGroupCode } from "./group";

const [HOST, PORT] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080").split(":");
let env: RulesTestEnvironment;
let n = 0;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-vt",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: HOST, port: Number(PORT) },
  });
});
afterAll(async () => {
  await env.cleanup();
});

const client = () => {
  const app = initializeApp({ projectId: "demo-vt", apiKey: "x", appId: "x" }, `bk-${n++}`);
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  connectFirestoreEmulator(db, HOST, Number(PORT));
  return db;
};

const P = (id: string, name: string): Player => ({
  id,
  name,
  isBeginner: false,
  invitedBy: null,
  present: true,
});
const data = (players: Player[]) => ({
  players,
  rules: [],
  history: [],
  config: { mode: "perTeam" as const, value: 4 },
  jokers: true,
});

describe("backups na nuvem", () => {
  it("grava, lista e lê de volta; o mesmo id não grava duas vezes", async () => {
    const db = client();
    const code = generateGroupCode();
    await createGroup(db, code);
    const id = dailyId(new Date());
    expect(await writeBackup(db, code, id, data([P("p1", "Ana"), P("p2", "Bia")]))).toBe(true);
    expect(await writeBackup(db, code, id, data([P("p9", "Outro")]))).toBe(false);

    const list = await listBackups(db, code);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id, counts: { players: 2, rules: 0, history: 0 }, parts: 1 });
    expect(Math.abs(list[0].createdAt - Date.now())).toBeLessThan(60_000); // relógio do servidor
    expect(hasDaily(list, new Date())).toBe(true);

    const back = await readBackup(db, code, list[0]);
    expect(back?.players.map((p) => p.name)).toEqual(["Ana", "Bia"]);
  });

  it("backup grande é dividido em partes e volta inteiro", async () => {
    const db = client();
    const code = generateGroupCode();
    await createGroup(db, code);
    const many = Array.from({ length: 9000 }, (_, i) => P(`p${i}`, `Jogador número ${i} ação`));
    await writeBackup(db, code, extraId("manual", new Date()), data(many));
    const [info] = await listBackups(db, code);
    expect(info.parts).toBeGreaterThan(1);
    expect((await readBackup(db, code, info))?.players).toHaveLength(9000);
  });

  it("é imutável: não dá para alterar nem apagar um backup recente", async () => {
    const db = client();
    const code = generateGroupCode();
    await createGroup(db, code);
    const id = dailyId(new Date());
    await writeBackup(db, code, id, data([P("p1", "Ana")]));
    const ref = doc(db, `grupos/${code}/backups/${id}`);
    await expect(setDoc(ref, { createdAt: new Date(), counts: {}, parts: 1 })).rejects.toThrow();
    const [info] = await listBackups(db, code);
    // o relógio "de 40 dias depois" é só do cliente: o servidor ainda vê um backup novo
    await expect(
      deleteExpiredBackups(db, code, [info], Date.now() + 40 * 86_400_000),
    ).rejects.toThrow();
    expect((await getDocFromServer(ref)).exists()).toBe(true);
  });

  it("backup com mais de 30 dias pode ser apagado (com as partes)", async () => {
    const db = client();
    const code = generateGroupCode();
    await createGroup(db, code);
    const old = new Date(Date.now() - 40 * 86_400_000);
    await env.withSecurityRulesDisabled(async (ctx) => {
      const fs = ctx.firestore();
      await fs
        .doc(`grupos/${code}/backups/dia-velho`)
        .set({ createdAt: old, counts: {}, parts: 1 });
      await fs.doc(`grupos/${code}/backups/dia-velho/parts/p0`).set({ json: "{}" });
    });
    const list = await listBackups(db, code);
    expect(list.map((b) => b.id)).toEqual(["dia-velho"]);
    expect(await deleteExpiredBackups(db, code, list)).toBe(1);
    expect(await listBackups(db, code)).toEqual([]);
    expect(
      (await getDocFromServer(doc(db, `grupos/${code}/backups/dia-velho/parts/p0`))).exists(),
    ).toBe(false);
  });
});
