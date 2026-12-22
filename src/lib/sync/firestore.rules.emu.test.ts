import { readFileSync } from "node:fs";
import {
  type RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const CODE = "ABCDEFGHJK23456789AB";
const g = (p: string) => `grupos/${CODE}/${p}`;
let env: RulesTestEnvironment;

beforeAll(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080").split(":");
  env = await initializeTestEnvironment({
    projectId: "demo-vt-rules",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host, port: Number(port) },
  });
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
});

const db = () => env.unauthenticatedContext().firestore();
const player = (over: object = {}) => ({
  name: "Ana",
  isBeginner: false,
  invitedBy: null,
  present: true,
  ord: 0,
  deleted: false,
  ...over,
});

describe("acesso pelo código do grupo", () => {
  it("lê e grava com um código válido", async () => {
    await assertSucceeds(db().doc(g("players/p1")).set(player()));
    await assertSucceeds(db().doc(g("players/p1")).get());
    await assertSucceeds(db().collection(g("players")).get());
  });

  it("recusa código curto demais e longo demais", async () => {
    await assertFails(db().doc("grupos/CURTO/players/p1").set(player()));
    await assertFails(
      db()
        .doc(`grupos/${"A".repeat(41)}/players/p1`)
        .set(player()),
    );
    await assertFails(db().doc("grupos/CURTO/players/p1").get());
  });

  it("não deixa listar os grupos nem ler/gravar o documento raiz", async () => {
    await assertFails(db().collection("grupos").get());
    await assertFails(db().doc(`grupos/${CODE}`).get());
    await assertFails(db().doc(`grupos/${CODE}`).set({ x: 1 }));
  });

  it("não há acesso fora de /grupos", async () => {
    await assertFails(db().doc("outro/x").set({ a: 1 }));
    await assertFails(db().doc("outro/x").get());
  });

  it("não deixa gravar em coleções desconhecidas", async () => {
    await assertFails(db().doc(g("lixo/x")).set({ a: 1 }));
  });
});

describe("validação dos dados", () => {
  it("jogador: campos obrigatórios, tipos e tamanhos", async () => {
    await assertFails(
      db()
        .doc(g("players/p1"))
        .set(player({ name: 5 })),
    );
    await assertFails(
      db()
        .doc(g("players/p1"))
        .set(player({ name: "x".repeat(81) })),
    );
    await assertFails(
      db()
        .doc(g("players/p1"))
        .set(player({ isBeginner: "sim" })),
    );
    await assertFails(
      db()
        .doc(g("players/p1"))
        .set(player({ extra: 1 })),
    );
    await assertFails(db().doc(g("players/p1")).set({ name: "Ana" }));
    await assertSucceeds(
      db()
        .doc(g("players/p1"))
        .set(player({ invitedBy: "p2" })),
    );
  });

  it("regra entre jogadores", async () => {
    const r = { a: "x", b: "y", type: "together", deleted: false };
    await assertSucceeds(db().doc(g("rules/x|y")).set(r));
    await assertFails(
      db()
        .doc(g("rules/x|y"))
        .set({ ...r, type: "enemies" }),
    );
  });

  it("histórico: json de tamanho limitado", async () => {
    const h = { json: "{}", savedAt: "2026-01-01T00:00:00.000Z", deleted: false };
    await assertSucceeds(db().doc(g("history/h1")).set(h));
    await assertFails(
      db()
        .doc(g("history/h2"))
        .set({ ...h, json: "x".repeat(600001) }),
    );
  });

  it("configurações do grupo", async () => {
    const ok = { config: { mode: "perTeam", value: 4 }, jokers: true };
    await assertSucceeds(db().doc(g("state/settings")).set(ok));
    await assertFails(
      db()
        .doc(g("state/settings"))
        .set({ config: { mode: "x", value: 4 } }),
    );
    await assertFails(
      db()
        .doc(g("state/settings"))
        .set({ config: { mode: "teams", value: 0 } }),
    );
    await assertFails(db().doc(g("state/settings")).set({ jokers: "sim" }));
    await assertFails(db().doc(g("state/outro")).set({ json: "{}" }));
  });

  it("sorteio atual pode ser regravado (esvaziado ao encerrar) mas nunca apagado", async () => {
    await assertSucceeds(db().doc(g("state/draw")).set({ json: "{}" }));
    await assertSucceeds(db().doc(g("state/draw")).set({ json: "" }));
    await assertFails(db().doc(g("state/draw")).delete());
    await assertFails(db().doc(g("state/settings")).delete());
  });
});

describe("eventos do placar", () => {
  const ev = {
    drawId: "d",
    matchId: "0-0-0",
    type: "point",
    team: 0,
    delta: 1,
    ts: 1,
    client: "c",
    seq: 1,
  };

  it("cria, mas nunca edita; apagar é permitido (encerrar a pelada)", async () => {
    await assertSucceeds(db().doc(g("events/e1")).set(ev));
    await assertFails(
      db()
        .doc(g("events/e1"))
        .set({ ...ev, delta: 5 }),
    );
    await assertSucceeds(db().doc(g("events/e1")).delete());
  });

  it("recusa tipo inválido e campos extras", async () => {
    await assertFails(
      db()
        .doc(g("events/e2"))
        .set({ ...ev, type: "hack" }),
    );
    await assertFails(
      db()
        .doc(g("events/e2"))
        .set({ ...ev, extra: 1 }),
    );
    await assertFails(db().doc(g("events/e2")).set({ drawId: "d", type: "point" }));
  });
});

describe("grupo e backups", () => {
  it("cria o documento do grupo uma vez e não o altera", async () => {
    await assertSucceeds(db().doc(g("meta/group")).set({ createdAt: Date.now(), v: 1 }));
    await assertFails(db().doc(g("meta/group")).set({ createdAt: 1, v: 1 }));
    await assertFails(db().doc(g("meta/group")).delete());
    await assertFails(db().doc(g("meta/outro")).set({ createdAt: 1, v: 1 }));
  });
});
