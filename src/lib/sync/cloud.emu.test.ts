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
import type { Player } from "../drawTeams";
import type { HistoryEntry } from "../history";
import type { PairRule } from "../rules";
import { roundRobin } from "../schedule";
import type { SavedDraw } from "../utils";
import { CloudSync, createGroup, fetchGroupData, groupExists, uploadPlan } from "./cloud";
import { generateGroupCode } from "./group";
import { K } from "./keys";
import { LocalStore, MemoryStorage } from "./localStore";
import { planMigration } from "./migration";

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

const P = (id: string, name: string, over: Partial<Player> = {}): Player => ({
  id,
  name,
  isBeginner: false,
  invitedBy: null,
  present: true,
  ...over,
});
const players = (d: { local: LocalStore }) => d.local.read(K.players);

/** Espera um documento qualquer chegar ao servidor (para o segundo aparelho começar depois). */
const docOnServer = async (db: Firestore, path: string) => {
  const t0 = Date.now();
  for (;;) {
    if ((await getDocFromServer(doc(db, path))).exists()) return;
    if (Date.now() - t0 > 8000) throw new Error(`não chegou ao servidor: ${path}`);
    await new Promise((r) => setTimeout(r, 50));
  }
};

describe("jogadores, regras e configurações entre dois aparelhos", () => {
  it("a lista do aparelho sobe para um grupo vazio e o outro aparelho a recebe na ordem", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    const B = device(code, "b");
    await createGroup(A.db, code);
    A.local.write(K.players, [P("p1", "Ana"), P("p2", "Bia"), P("p3", "Carlos")]);
    A.sync.start();
    await docOnServer(A.db, `grupos/${code}/players/p3`);
    B.sync.start();
    await waitFor(() => players(B).length === 3, "B recebe 3 jogadores");
    expect(players(B).map((p) => p.name)).toEqual(["Ana", "Bia", "Carlos"]);
    A.sync.stop();
    B.sync.stop();
  });

  it("adicionar, editar, apagar e desfazer chegam ao outro aparelho; edições de campos diferentes se somam", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    const B = device(code, "b");
    await createGroup(A.db, code);
    A.local.write(K.players, [P("p1", "Ana"), P("p2", "Bia")]);
    A.sync.start();
    await docOnServer(A.db, `grupos/${code}/players/p2`);
    B.sync.start();
    await waitFor(() => players(B).length === 2, "B recebe");
    await waitFor(() => A.local.status() === "online" && B.local.status() === "online", "online");

    // adicionar no meio da lista: fica entre os vizinhos nos dois aparelhos
    A.local.update(K.players, (l) => [l[0], P("p3", "Duda"), l[1]]);
    await waitFor(() => players(B).length === 3, "novo jogador");
    expect(players(B).map((p) => p.name)).toEqual(["Ana", "Duda", "Bia"]);

    // campos diferentes do mesmo jogador, ao mesmo tempo
    A.local.update(K.players, (l) =>
      l.map((p) => (p.id === "p1" ? { ...p, name: "Ana Paula" } : p)),
    );
    B.local.update(K.players, (l) => l.map((p) => (p.id === "p1" ? { ...p, present: false } : p)));
    const done = (d: { local: LocalStore }) =>
      players(d).find((p) => p.id === "p1")?.name === "Ana Paula" &&
      players(d).find((p) => p.id === "p1")?.present === false;
    await waitFor(() => done(A) && done(B), "as duas edições se somam");

    // apagar e desfazer
    const before = players(A);
    A.local.update(K.players, (l) => l.filter((p) => p.id !== "p2"));
    await waitFor(() => players(B).every((p) => p.id !== "p2"), "apagado");
    A.local.write(K.players, before);
    await waitFor(() => players(B).some((p) => p.id === "p2"), "desfeito");
    expect(players(B).map((p) => p.id)).toEqual(["p1", "p3", "p2"]);
    A.sync.stop();
    B.sync.stop();
  });

  it("regras e configurações do grupo sincronizam", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    const B = device(code, "b");
    await createGroup(A.db, code);
    A.local.write(K.config, { mode: "perTeam", value: 6 });
    A.sync.start();
    await docOnServer(A.db, `grupos/${code}/state/settings`);
    B.sync.start();
    await waitFor(() => B.local.read(K.config).value === 6, "B adota a configuração do grupo");

    const rule: PairRule = { id: "r1", a: "p1", b: "p2", type: "apart" };
    A.local.write(K.rules, [rule]);
    await waitFor(() => B.local.read(K.rules).length === 1, "regra");
    B.local.write(K.rules, [{ ...rule, type: "together" }]);
    await waitFor(() => A.local.read(K.rules)[0]?.type === "together", "tipo da regra");
    B.local.write(K.rules, []);
    await waitFor(() => A.local.read(K.rules).length === 0, "regra removida");

    B.local.write(K.jokers, false);
    await waitFor(() => A.local.read(K.jokers) === false, "coringas");
    A.local.write(K.config, { mode: "teams", value: 3 });
    await waitFor(() => B.local.read(K.config).mode === "teams", "modo");
    A.sync.stop();
    B.sync.stop();
  });

  it("primeira sincronização: junta pelo nome e grava só o que falta no grupo", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    await createGroup(A.db, code);
    A.local.write(K.players, [P("r1", "Ana"), P("r2", "Bia")]);
    A.sync.start();
    await docOnServer(A.db, `grupos/${code}/players/r2`);
    A.sync.stop();

    // aparelho novo, com lista própria (Ana repetida + Carlos) e uma regra
    const C = device(code, "c");
    const mine = [P("l1", "ana"), P("l2", "Carlos")];
    const myRules: PairRule[] = [{ id: "x1", a: "l1", b: "l2", type: "together" }];
    const { data, playerOrds } = await fetchGroupData(C.db, code);
    const plan = planMigration({ players: mine, rules: myRules, history: [] }, data);
    expect(plan.matchedPlayers).toBe(1);
    await uploadPlan(C.db, code, plan, playerOrds);
    C.local.write(K.players, plan.players);
    C.local.write(K.rules, plan.rules);
    C.sync.start();
    await waitFor(() => C.local.status() === "online", "C online");

    const after = await fetchGroupData(C.db, code);
    expect(after.data.players.map((p) => p.name)).toEqual(["Ana", "Bia", "Carlos"]);
    expect(after.data.rules).toEqual([{ id: "x1", a: "r1", b: "l2", type: "together" }]);
    // aplicar a mesma junção de novo não acrescenta nada
    const again = planMigration({ players: mine, rules: myRules, history: [] }, after.data);
    expect(again.addedPlayers).toEqual([]);
    expect(again.addedRules).toEqual([]);
    C.sync.stop();
  });
});

describe("histórico entre dois aparelhos", () => {
  const H = (id: string, savedAt: string, ids: string[] = []): HistoryEntry => ({
    id,
    savedAt,
    teams: [ids.map((i) => ({ id: i, name: i, isBeginner: false })), []],
    matches: [],
    ranking: [],
  });

  it("encerrar a pelada em um aparelho aparece no outro; editar, apagar tudo e desfazer também", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    const B = device(code, "b");
    await createGroup(A.db, code);
    A.sync.start();
    B.sync.start();
    await waitFor(() => A.local.status() === "online" && B.local.status() === "online", "online");

    A.local.write(K.history, [H("h1", "2026-03-01T10:00:00.000Z", ["p1"])]);
    await waitFor(() => B.local.read(K.history).length === 1, "B recebe a pelada");

    B.local.update(K.history, (l) => [H("h2", "2026-03-08T10:00:00.000Z", ["p2"]), ...l]);
    await waitFor(() => A.local.read(K.history).length === 2, "A recebe a segunda");
    expect(A.local.read(K.history).map((h) => h.id)).toEqual(["h2", "h1"]);

    // corrigir o resultado de um jogo na pelada mais antiga
    A.local.update(K.history, (l) =>
      l.map((h) =>
        h.id === "h1" ? { ...h, matches: [{ id: "0-0-0", round: 1, a: 0, b: 1, winner: 1 }] } : h,
      ),
    );
    await waitFor(
      () => B.local.read(K.history).find((h) => h.id === "h1")?.matches[0]?.winner === 1,
      "edição",
    );

    // apagar tudo e desfazer
    const before = A.local.read(K.history);
    A.local.write(K.history, []);
    await waitFor(() => B.local.read(K.history).length === 0, "apagado");
    A.local.write(K.history, before);
    await waitFor(() => B.local.read(K.history).length === 2, "desfeito");
    A.sync.stop();
    B.sync.stop();
  });

  it("primeira sincronização leva o histórico do aparelho, ligado aos jogadores do grupo", async () => {
    const code = generateGroupCode();
    const A = device(code, "a");
    await createGroup(A.db, code);
    A.local.write(K.players, [P("r1", "Ana")]);
    A.local.write(K.history, [H("h1", "2026-03-01T10:00:00.000Z", ["r1"])]);
    A.sync.start();
    await docOnServer(A.db, `grupos/${code}/history/h1`);
    A.sync.stop();

    const C = device(code, "c");
    const { data, playerOrds } = await fetchGroupData(C.db, code);
    const mine = {
      players: [P("l1", "ANA")],
      rules: [],
      history: [
        H("h1", "2026-03-01T10:00:00.000Z", ["l1"]),
        H("h0", "2026-02-01T10:00:00.000Z", ["l1"]),
      ],
    };
    const plan = planMigration(mine, data);
    expect(plan.addedHistory.map((h) => h.id)).toEqual(["h0"]);
    await uploadPlan(C.db, code, plan, playerOrds);
    const after = await fetchGroupData(C.db, code);
    expect(after.data.history.map((h) => h.id)).toEqual(["h1", "h0"]);
    expect(after.data.history[1].teams[0][0].id).toBe("r1");
  });
});
