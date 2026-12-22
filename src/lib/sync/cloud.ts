import { type FirebaseApp, type FirebaseOptions, getApp, initializeApp } from "firebase/app";
import {
  type CollectionReference,
  type DocumentReference,
  type Firestore,
  type Unsubscribe as FsUnsubscribe,
  type SnapshotMetadata,
  collection,
  doc,
  getDocFromServer,
  initializeFirestore,
  memoryLocalCache,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { type SavedDraw, uid } from "../utils";
import {
  type DrawStructure,
  assembleDraw,
  diffMatchEvents,
  ensureDrawId,
  parseStructure,
  structureJson,
} from "./drawSync";
import { K } from "./keys";
import type { LocalStore } from "./localStore";
import { EventClock, type MatchEvent, eventsFromMatches } from "./matchEvents";
import { sameValue } from "./stable";
import type { SyncStatus } from "./store";

// --- Abertura do banco -------------------------------------------------------------------------

/** Abre o Firestore com cache em disco (funciona sem sinal); sem suporte, cai para memória. */
export function openFirestore(config: FirebaseOptions, name = "[DEFAULT]"): Firestore {
  let app: FirebaseApp;
  try {
    app = getApp(name);
  } catch {
    app = initializeApp(config, name);
  }
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    try {
      return initializeFirestore(app, { localCache: memoryLocalCache() });
    } catch {
      // já inicializado com outra opção
      return initializeFirestore(app, {});
    }
  }
}

export const groupRoot = (code: string) => `grupos/${code}`;

/** O grupo existe? (lê do servidor, para um erro de digitação não parecer um grupo novo) */
export async function groupExists(db: Firestore, code: string): Promise<boolean> {
  const snap = await getDocFromServer(doc(db, `${groupRoot(code)}/meta/group`));
  return snap.exists();
}

/** Cria o grupo (precisa de internet). */
export async function createGroup(db: Firestore, code: string): Promise<void> {
  const ref = doc(db, `${groupRoot(code)}/meta/group`);
  if ((await getDocFromServer(ref)).exists()) throw new Error("código já existe");
  await setDoc(ref, { createdAt: Date.now(), v: 1 });
}

// --- Sincronização -----------------------------------------------------------------------------

interface Ctx {
  db: Firestore;
  root: string;
  local: LocalStore;
  clock: EventClock;
  clientId: string;
  col(name: string): CollectionReference;
  ref(path: string): DocumentReference;
  report(id: string, meta: SnapshotMetadata): void;
  fail(e: unknown): void;
}

interface Binding {
  key: string;
  start(ctx: Ctx): FsUnsubscribe;
  push(prev: unknown, next: unknown): void;
}

/** Operações em lotes de até 400 (o limite do Firestore é 500 por lote). */
async function commitChunks(db: Firestore, ops: ((b: ReturnType<typeof writeBatch>) => void)[]) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + 400)) op(batch);
    await batch.commit();
  }
}

const SERVER_WAIT_MS = 8000;

export class CloudSync {
  private ctx: Ctx;
  private bindings = new Map<string, Binding>();
  private unsubs: FsUnsubscribe[] = [];
  private reports = new Map<string, SnapshotMetadata>();
  private errored: string | null = null;
  private offlineTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private unhook: (() => void) | null = null;
  private onNet = () => this.recomputeStatus();

  constructor(
    db: Firestore,
    readonly code: string,
    private local: LocalStore,
    clientId: string,
  ) {
    const root = groupRoot(code);
    this.ctx = {
      db,
      root,
      local,
      clock: new EventClock(clientId, uid),
      clientId,
      col: (name) => collection(db, `${root}/${name}`),
      ref: (path) => doc(db, `${root}/${path}`),
      report: (id, meta) => {
        this.reports.set(id, meta);
        this.recomputeStatus();
      },
      fail: (e) => {
        this.errored = e instanceof Error ? e.message : String(e);
        this.recomputeStatus();
      },
    };
    for (const b of [new DrawBinding()]) this.bindings.set(b.key, b);
  }

  /** Último erro de comunicação (permissão negada, por exemplo), se houver. */
  get error(): string | null {
    return this.errored;
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.local.setStatus("syncing");
    this.unhook = this.local.addWriteHook((key, prev, next) => {
      try {
        this.bindings.get(key)?.push(prev, next);
      } catch (e) {
        this.ctx.fail(e);
      }
    });
    for (const b of this.bindings.values()) this.unsubs.push(b.start(this.ctx));
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.onNet);
      window.addEventListener("offline", this.onNet);
    }
  }

  stop(): void {
    this.stopped = true;
    this.unhook?.();
    this.unhook = null;
    for (const u of this.unsubs.splice(0)) u();
    if (this.offlineTimer) clearTimeout(this.offlineTimer);
    this.offlineTimer = null;
    if (typeof window !== "undefined") {
      window.removeEventListener("online", this.onNet);
      window.removeEventListener("offline", this.onNet);
    }
    this.local.setStatus("local");
  }

  private recomputeStatus(): void {
    if (this.stopped) return;
    const online = typeof navigator === "undefined" || navigator.onLine !== false;
    const metas = [...this.reports.values()];
    const allServer = metas.length > 0 && metas.every((m) => !m.fromCache);
    const pending = metas.some((m) => m.hasPendingWrites);
    let status: SyncStatus;
    if (this.errored || !online) status = "offline";
    else if (allServer && !pending) status = "online";
    else status = "syncing";
    // muito tempo só com dados do cache = sem conexão com o servidor
    if (this.offlineTimer) {
      clearTimeout(this.offlineTimer);
      this.offlineTimer = null;
    }
    if (status === "syncing") {
      this.offlineTimer = setTimeout(() => {
        if (!this.stopped && this.local.status() === "syncing") this.local.setStatus("offline");
      }, SERVER_WAIT_MS);
    }
    this.local.setStatus(status);
  }
}

// --- Sorteio atual + placar (eventos) ----------------------------------------------------------

const EVENT_TYPES = new Set(["point", "winner", "swap", "reset", "cycle"]);
const STRUCTURE_DEBOUNCE_MS = 350;

class DrawBinding implements Binding {
  key = K.draw.key;
  private ctx!: Ctx;
  private structure: DrawStructure | null = null;
  private docSeen = false;
  private docServer = false;
  private events: MatchEvent[] = [];
  private eventsSeen = false;
  private eventsServer = false;
  private initialDone = false;
  /** id do sorteio que vale agora (atualizado também ao gravar, antes do eco da nuvem) */
  private knownId: string | null = null;
  private lastJson: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pendingJson: string | null = null;
  /** uma troca de sorteio está sendo gravada: ignora ecos antigos da nuvem até terminar */
  private replacing = 0;

  start(ctx: Ctx): FsUnsubscribe {
    this.ctx = ctx;
    const u1 = onSnapshot(
      ctx.ref("state/draw"),
      { includeMetadataChanges: true },
      (snap) => {
        ctx.report("draw", snap.metadata);
        this.docSeen = true;
        if (!snap.metadata.fromCache) this.docServer = true;
        // O documento nunca é apagado (encerrar grava `json: ""`), então "não existe" depois de já
        // ter existido é uma leitura atrasada do servidor e não pode apagar o sorteio da tela.
        if (!snap.exists() && this.structure) return;
        const json = snap.exists() ? (snap.data().json as string) : null;
        this.structure = json ? parseStructure(json) : null;
        console.log(
          "docsnap",
          ctx.clientId,
          snap.exists(),
          "cache",
          snap.metadata.fromCache,
          "pending",
          snap.metadata.hasPendingWrites,
          "replacing",
          this.replacing,
        );
        if (!this.replacing) {
          this.knownId = this.structure?.drawId ?? null;
          this.lastJson = json;
          this.recompute();
        }
      },
      (e) => ctx.fail(e),
    );
    const u2 = onSnapshot(
      ctx.col("events"),
      { includeMetadataChanges: true },
      (snap) => {
        ctx.report("events", snap.metadata);
        this.eventsSeen = true;
        if (!snap.metadata.fromCache) this.eventsServer = true;
        this.events = snap.docs
          .map((d) => ({ ...(d.data() as Omit<MatchEvent, "id">), id: d.id }) as MatchEvent)
          .filter((e) => EVENT_TYPES.has(e.type));
        ctx.clock.observe(this.events);
        this.recompute();
      },
      (e) => ctx.fail(e),
    );
    return () => {
      u1();
      u2();
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
    };
  }

  private recompute(): void {
    if (!this.docSeen || !this.eventsSeen || this.timer || this.replacing) return;
    const { local } = this.ctx;
    if (!this.initialDone && this.docServer && this.eventsServer) {
      this.initialDone = true;
      const mine = local.read(K.draw);
      // o grupo ainda não tem sorteio e este aparelho tem: sobe o do aparelho
      if (!this.structure && mine) {
        void this.replace(mine);
        return;
      }
    }
    if (!this.structure && !this.initialDone) return; // ainda só o cache vazio: espera o servidor
    const next = assembleDraw(this.structure, this.events);
    console.log(
      "recompute",
      this.ctx.clientId,
      "structure",
      this.structure?.drawId,
      "events",
      this.events.length,
      "initialDone",
      this.initialDone,
      "docServer",
      this.docServer,
    );
    if (!sameValue(next, local.read(K.draw))) local.writeRemote(K.draw.key, next);
  }

  push(prev: unknown, next: unknown): void {
    const p = prev as SavedDrawOrNull;
    const n = next as SavedDrawOrNull;
    if (n === null) {
      void this.clear();
      return;
    }
    if (!n.drawId || n.drawId !== this.knownId) {
      void this.replace(n);
      return;
    }
    // mesmo sorteio: jogos viram eventos, estrutura vai (com pequeno atraso) para o documento
    const events = diffMatchEvents(
      n.teams.length,
      n.drawId,
      p?.drawId === n.drawId ? (p.matches ?? []) : [],
      n.matches ?? [],
      this.ctx.clock,
    );
    if (events.length) void this.writeEvents(events);
    const json = structureJson(n);
    if (json !== (this.pendingJson ?? this.lastJson)) {
      this.pendingJson = json;
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.flushStructure(), STRUCTURE_DEBOUNCE_MS);
    }
  }

  private async flushStructure(): Promise<void> {
    this.timer = null;
    const json = this.pendingJson;
    this.pendingJson = null;
    if (json === null) return;
    this.lastJson = json;
    try {
      await setDoc(this.ctx.ref("state/draw"), { json });
    } catch (e) {
      this.ctx.fail(e);
    }
    this.recompute();
  }

  private async writeEvents(events: MatchEvent[]): Promise<void> {
    const { db, col } = this.ctx;
    try {
      await commitChunks(
        db,
        events.map((e) => (b) => {
          const { id, ...data } = e;
          b.set(doc(col("events"), id), stripUndefined(data));
        }),
      );
    } catch (err) {
      this.ctx.fail(err);
    }
  }

  /** Novo sorteio (ou sorteio antigo vindo do aparelho): troca o que há na nuvem. */
  private async replace(draw: NonNullable<SavedDrawOrNull>): Promise<void> {
    const { db, ref, col, local, clock } = this.ctx;
    console.log(
      "REPLACE by",
      (clock as unknown as { client: string }).client,
      "events",
      this.events.length,
    );
    const withId = ensureDrawId(draw);
    const id = withId.drawId as string;
    this.knownId = id;
    const json = structureJson(withId);
    this.lastJson = json;
    this.pendingJson = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (withId !== draw) local.writeRemote(K.draw.key, withId);
    const events = eventsFromMatches(id, draw.matches ?? [], clock);
    const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [
      ...this.events.map(
        (e) => (b: ReturnType<typeof writeBatch>) => b.delete(doc(col("events"), e.id)),
      ),
      (b) => b.set(ref("state/draw"), { json }),
      ...events.map((e) => (b: ReturnType<typeof writeBatch>) => {
        const { id: eid, ...data } = e;
        b.set(doc(col("events"), eid), stripUndefined(data));
      }),
    ];
    this.replacing++;
    try {
      await commitChunks(db, ops);
    } catch (err) {
      this.ctx.fail(err);
    } finally {
      this.replacing--;
      this.recompute();
    }
  }

  /** Pelada encerrada (sorteio descartado): esvazia o sorteio e apaga os eventos. */
  private async clear(): Promise<void> {
    const { db, ref, col } = this.ctx;
    console.log(
      "CLEAR by",
      (this.ctx.clock as unknown as { client: string }).client,
      new Error().stack?.split("\n").slice(2, 6).join(" | "),
    );
    this.knownId = null;
    this.lastJson = null;
    this.pendingJson = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try {
      await commitChunks(db, [
        (b) => b.set(ref("state/draw"), { json: "" }),
        ...this.events.map(
          (e) => (b: ReturnType<typeof writeBatch>) => b.delete(doc(col("events"), e.id)),
        ),
      ]);
    } catch (err) {
      this.ctx.fail(err);
    }
  }
}

type SavedDrawOrNull = SavedDraw | null;

function stripUndefined<T extends object>(o: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}
