import { describe, expect, it, vi } from "vitest";
import { K } from "./keys";
import { LocalStore, MemoryStorage, type StorageLike } from "./localStore";
import { storeKey } from "./store";

const list = storeKey<string[]>("vt.test.list", "shared", () => ["a"]);
const flag = storeKey<boolean>("vt.test.flag", "device", () => false);

describe("LocalStore", () => {
  it("cria e grava o valor inicial na primeira leitura, sempre com a mesma referência", () => {
    const storage = new MemoryStorage();
    const s = new LocalStore(storage);
    const first = s.read(list);
    expect(first).toEqual(["a"]);
    expect(JSON.parse(storage.getItem("vt.test.list") as string)).toEqual(["a"]);
    expect(s.read(list)).toBe(first);
  });

  it("lê o que já estava salvo no formato antigo (mesma chave, JSON puro)", () => {
    const storage = new MemoryStorage();
    storage.setItem("vt.test.list", JSON.stringify(["x", "y"]));
    storage.setItem("vt.test.flag", "true");
    const s = new LocalStore(storage);
    expect(s.read(list)).toEqual(["x", "y"]);
    expect(s.read(flag)).toBe(true);
  });

  it("dado corrompido cai no valor inicial", () => {
    const storage = new MemoryStorage();
    storage.setItem("vt.test.list", "{não é json");
    expect(new LocalStore(storage).read(list)).toEqual(["a"]);
  });

  it("aceita null salvo (ex.: sem sorteio atual)", () => {
    const storage = new MemoryStorage();
    storage.setItem("vt.test.draw", "null");
    const draw = storeKey<{ x: number } | null>("vt.test.draw", "shared", () => ({ x: 1 }));
    expect(new LocalStore(storage).read(draw)).toBeNull();
  });

  it("write persiste e avisa só quem ouve aquela chave", () => {
    const storage = new MemoryStorage();
    const s = new LocalStore(storage);
    const onList = vi.fn();
    const onFlag = vi.fn();
    s.subscribe(list.key, onList);
    s.subscribe(flag.key, onFlag);
    s.write(list, ["b"]);
    expect(onList).toHaveBeenCalledTimes(1);
    expect(onFlag).not.toHaveBeenCalled();
    expect(storage.getItem("vt.test.list")).toBe('["b"]');
    expect(s.read(list)).toEqual(["b"]);
  });

  it("update com função encadeia chamadas seguidas (como o setState funcional)", () => {
    const s = new LocalStore(new MemoryStorage());
    s.update(list, (p) => [...p, "b"]);
    s.update(list, (p) => [...p, "c"]);
    expect(s.read(list)).toEqual(["a", "b", "c"]);
    s.update(flag, true);
    expect(s.read(flag)).toBe(true);
  });

  it("cancelar a inscrição para de avisar", () => {
    const s = new LocalStore(new MemoryStorage());
    const fn = vi.fn();
    const off = s.subscribe(list.key, fn);
    off();
    s.write(list, ["z"]);
    expect(fn).not.toHaveBeenCalled();
  });

  it("mudança externa (outra aba) descarta o cache e avisa", () => {
    const storage = new MemoryStorage();
    const s = new LocalStore(storage);
    expect(s.read(list)).toEqual(["a"]);
    const fn = vi.fn();
    s.subscribe(list.key, fn);
    storage.setItem("vt.test.list", '["de-fora"]');
    s.externalChange(list.key);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.read(list)).toEqual(["de-fora"]);
  });

  it("storage que falha ao gravar não derruba o app: o valor vale em memória", () => {
    const broken: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("cheio");
      },
    };
    const s = new LocalStore(broken);
    expect(() => s.write(list, ["q"])).not.toThrow();
    expect(s.read(list)).toEqual(["q"]);
  });

  it("status é 'local' e a inscrição de status é inofensiva", () => {
    const s = new LocalStore(new MemoryStorage());
    expect(s.status()).toBe("local");
    expect(() => s.subscribeStatus(() => {})()).not.toThrow();
  });

  it("addWriteHook avisa das gravações do usuário (valor anterior e novo), mas não das remotas", () => {
    const s = new LocalStore(new MemoryStorage());
    const seen: unknown[][] = [];
    const off = s.addWriteHook((key, prev, next) => seen.push([key, prev, next]));
    s.write(K.target, 21);
    s.update(K.target, (n) => n + 1);
    s.writeRemote(K.target.key, 99); // vindo da nuvem: sem aviso
    expect(seen).toEqual([
      ["vt.target", 15, 21],
      ["vt.target", 21, 22],
    ]);
    expect(s.read(K.target)).toBe(99);
    off();
    s.write(K.target, 1);
    expect(seen).toHaveLength(2);
  });

  it("writeRemote atualiza as telas e persiste", () => {
    const mem = new MemoryStorage();
    const s = new LocalStore(mem);
    let calls = 0;
    s.subscribe(K.target.key, () => calls++);
    s.writeRemote(K.target.key, 30);
    expect(calls).toBe(1);
    expect(mem.getItem(K.target.key)).toBe("30");
  });

  it("setStatus muda o estado e avisa só quando muda", () => {
    const s = new LocalStore(new MemoryStorage());
    let calls = 0;
    const off = s.subscribeStatus(() => calls++);
    s.setStatus("syncing");
    s.setStatus("syncing");
    s.setStatus("online");
    expect(s.status()).toBe("online");
    expect(calls).toBe(2);
    off();
    s.setStatus("offline");
    expect(calls).toBe(2);
  });
});
