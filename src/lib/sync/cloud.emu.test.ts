import { initializeApp } from "firebase/app";
import {
  type Firestore,
  collection,
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getDocsFromServer,
  initializeFirestore,
  memoryLocalCache,
} from "firebase/firestore";
import { afterAll, describe, expect, it } from "vitest";
import { roundRobin } from "../schedule";
import type { SavedDraw } from "../utils";
import { CloudSync, createGroup, groupExists } from "./cloud";
import { generateGroupCode } from "./group";
import { K } from "./keys";
import { LocalStore, MemoryStorage } from "./localStore";

const [HOST, PORT] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080").split(":");
let n = 0;
const opened: Firestore[] = [];

/** Um "celular": banco próprio + armazenamento local próprio, ligados ao mesmo grupo. */
function device(code: string, name: string) {
  const app = initializeApp({ projectId: "demo-vt", apiKey: "x", appId: "x" }, `${name}-${n++}`);
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  connectFirestoreEmulator(db, HOST, Number(PORT));
  opened.push(db);
  const local = new LocalStore(new MemoryStorage());
  const sync = new CloudSync(db, code, local, name);
  return { db, local, sync };
}

const waitFor = async (cond: () => boolean, what: string, ms = 8000) => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`tempo esgotado: ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
};

/** Espera o sorteio já estar gravado no servidor (e não só no aparelho que o criou). */
const onServer = async (db: Firestore, code: string) => {
  const ref = doc(db, `grupos/${code}/state/draw`);
  const t0 = Date.now();
  for (;;) {
    if ((await getDocFromServer(ref)).exists()) return;
    if (Date.now() - t0 > 8000) throw new Error("sorteio não chegou ao servidor");
    await new Promise((r) => setTimeout(r, 50));
  }
};

const mkDraw = (extra: Partial<SavedDraw> = {}): SavedDraw => ({
  teams: [[], [], []],
  warnings: [],
  matches: roundRobin(3, 0),
  ...extra,
});

afterAll(async () => {
  // cada teste usa apps próprios; o processo termina ao fim
});

describe("grupo", () => {
  it("cria o grupo e reconhece que existe; código desconhecido não existe", async () => {
    const code = generateGroupCode();
    const { db } = device(code, "a");
    expect(await groupExists(db, code)).toBe(false);
    await createGroup(db, code);
    expect(await groupExists(db, code)).toBe(true);
    await expect(createGroup(db, code)).rejects.toThrow();
  });
});

describe("sorteio e placar entre dois aparelhos", () => {
  it("um sorteia, o outro vê; toques simultâneos somem; encerrar limpa tudo", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    const B = device(code, "b");
    await createGroup(A.db, code);
    A.sync.start();
    B.sync.start();
    await waitFor(() => A.local.status() === "online" && B.local.status() === "online", "online");

    // A faz o sorteio
    A.local.write(K.draw, mkDraw({ meta: [{ name: "Azuis", color: "#0af" }] }));
    await waitFor(() => B.local.read(K.draw) !== null, "B recebe o sorteio");
    const seen = B.local.read(K.draw) as SavedDraw;
    expect(seen.drawId).toBeTruthy();
    expect(seen.drawId).toBe((A.local.read(K.draw) as SavedDraw).drawId);
    expect(seen.meta?.[0].name).toBe("Azuis");
    expect(seen.matches).toHaveLength(roundRobin(3, 0).length);

    // os dois marcam ponto para o mesmo time ao mesmo tempo
    const m0 = (draw: SavedDraw | null) => (draw as SavedDraw).matches?.[0];
    const bump = (dev: typeof A, d: number) =>
      dev.local.update(K.draw, (cur) => {
        const c = cur as SavedDraw;
        const ms = (c.matches ?? []).map((m, i) =>
          i === 0 ? { ...m, scoreA: Math.max(0, (m.scoreA ?? 0) + d) } : m,
        );
        return { ...c, matches: ms };
      });
    bump(A, 1);
    bump(B, 1);
    bump(B, 1);
    await waitFor(
      () => m0(A.local.read(K.draw))?.scoreA === 3 && m0(B.local.read(K.draw))?.scoreA === 3,
      "os 3 pontos somam nos dois",
    );

    // B define o vencedor; A vê
    B.local.update(K.draw, (cur) => {
      const c = cur as SavedDraw;
      const ms = (c.matches ?? []).map((m, i) => (i === 0 ? { ...m, winner: m.a } : m));
      return { ...c, matches: ms };
    });
    await waitFor(
      () => m0(A.local.read(K.draw))?.winner === m0(B.local.read(K.draw))?.a,
      "vencedor",
    );

    // renomear um time (estrutura) chega ao outro aparelho
    A.local.update(K.draw, (cur) => ({
      ...(cur as SavedDraw),
      meta: [{ name: "Verdes", color: "#0f0" }],
    }));
    await waitFor(() => (B.local.read(K.draw) as SavedDraw).meta?.[0].name === "Verdes", "meta");

    // encerrar a pelada: sorteio nulo some dos dois e os eventos são apagados
    A.local.write(K.draw, null);
    await waitFor(() => B.local.read(K.draw) === null, "B vê o sorteio encerrado");
    // os eventos do sorteio encerrado somem do servidor
    for (let t = 0; t < 80; t++) {
      if ((await getDocsFromServer(collection(A.db, `grupos/${code}/events`))).size === 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const left = await getDocsFromServer(collection(A.db, `grupos/${code}/events`));
    expect(left.size).toBe(0);

    A.sync.stop();
    B.sync.stop();
  });

  it("sorteio que já estava no aparelho sobe para um grupo vazio; o outro aparelho recebe", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    const B = device(code, "b");
    await createGroup(A.db, code);
    const m = roundRobin(3, 0);
    m[0] = { ...m[0], scoreA: 15, scoreB: 9, winner: m[0].a };
    A.local.write(K.draw, mkDraw({ matches: m })); // antes de ligar a nuvem (sem drawId)
    A.sync.start();
    await waitFor(() => (A.local.read(K.draw) as SavedDraw).drawId !== undefined, "A ganha id");
    await onServer(A.db, code);
    B.sync.start();
    await waitFor(() => B.local.read(K.draw) !== null, "B recebe");
    const got = (B.local.read(K.draw) as SavedDraw).matches?.[0];
    expect(got).toMatchObject({ scoreA: 15, scoreB: 9, winner: m[0].a });
    A.sync.stop();
    B.sync.stop();
  });

  it("grupo que já tem sorteio vence o do aparelho que entra", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    const B = device(code, "b");
    await createGroup(A.db, code);
    A.sync.start();
    A.local.write(K.draw, mkDraw({ meta: [{ name: "Do grupo", color: "#fff" }] }));
    await waitFor(() => (A.local.read(K.draw) as SavedDraw).drawId !== undefined, "A ganha id");
    await onServer(A.db, code);
    B.local.write(K.draw, mkDraw({ meta: [{ name: "Do B", color: "#000" }] }));
    B.sync.start();
    await waitFor(
      () => (B.local.read(K.draw) as SavedDraw)?.meta?.[0].name === "Do grupo",
      "B adota o do grupo",
    );
    A.sync.stop();
    B.sync.stop();
  });

  it("novo sorteio troca o anterior e descarta o placar antigo", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    const B = device(code, "b");
    await createGroup(A.db, code);
    A.sync.start();
    B.sync.start();
    A.local.write(K.draw, mkDraw());
    await waitFor(() => B.local.read(K.draw) !== null, "B recebe o 1º");
    A.local.update(K.draw, (c) => ({
      ...(c as SavedDraw),
      matches: (c as SavedDraw).matches?.map((m, i) => (i === 0 ? { ...m, scoreA: 7 } : m)),
    }));
    await waitFor(() => (B.local.read(K.draw) as SavedDraw).matches?.[0].scoreA === 7, "placar");
    const firstId = (B.local.read(K.draw) as SavedDraw).drawId;
    A.local.write(K.draw, mkDraw({ meta: [{ name: "Novo", color: "#abc" }] }));
    await waitFor(
      () => (B.local.read(K.draw) as SavedDraw)?.meta?.[0]?.name === "Novo",
      "2º sorteio",
    );
    const second = B.local.read(K.draw) as SavedDraw;
    expect(second.drawId).not.toBe(firstId);
    expect(second.matches?.[0].scoreA).toBeUndefined();
    A.sync.stop();
    B.sync.stop();
  });
});
