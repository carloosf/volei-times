import { describe, expect, it } from "vitest";
import {
  CODE_LENGTH,
  formatCode,
  generateGroupCode,
  inviteBase,
  isValidCode,
  joinLink,
  normalizeCode,
  parseJoinInput,
  readGroup,
  writeGroup,
} from "./group";

const fakeRandom = (seq: number[]) => {
  let i = 0;
  return (n: number) => Uint8Array.from({ length: n }, () => seq[i++ % seq.length]);
};

describe("código do grupo", () => {
  it("gera códigos válidos, de tamanho fixo e diferentes entre si", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const c = generateGroupCode();
      expect(c).toHaveLength(CODE_LENGTH);
      expect(isValidCode(c)).toBe(true);
      seen.add(c);
    }
    expect(seen.size).toBe(200);
  });

  it("não usa símbolos ambíguos (I, L, O, 0, 1)", () => {
    const all = Array.from({ length: 50 }, () => generateGroupCode()).join("");
    expect(all).not.toMatch(/[ILO01]/);
  });

  it("descarta bytes que enviesariam o sorteio (rejeição) e ainda completa o código", () => {
    // 255 está acima do limite (248 = 8*31): tem que ser ignorado
    const c = generateGroupCode(fakeRandom([255, 255, 0, 1, 2]));
    expect(c).toHaveLength(CODE_LENGTH);
    expect(isValidCode(c)).toBe(true);
  });

  it("normaliza o que a pessoa digita ou cola", () => {
    expect(normalizeCode(" abcde-fghjk 23456_789ab ")).toBe("ABCDEFGHJK23456789AB");
    const c = generateGroupCode();
    expect(normalizeCode(formatCode(c).toLowerCase())).toBe(c);
  });

  it("formata em 4 blocos de 5", () => {
    expect(formatCode("ABCDEFGHJK23456789AB")).toBe("ABCDE-FGHJK-23456-789AB");
  });

  it("valida tamanho e alfabeto", () => {
    expect(isValidCode("ABC")).toBe(false);
    expect(isValidCode("ABCDEFGHJK23456789AO")).toBe(false); // O não existe no alfabeto
    expect(isValidCode("ABCDEFGHJK23456789AB")).toBe(true);
  });
});

describe("link de entrada", () => {
  const code = "ABCDEFGHJK23456789AB";

  it("monta o link com o código depois do # (o # não vai ao servidor)", () => {
    expect(joinLink("https://x.github.io/volei-times/", code)).toBe(
      `https://x.github.io/volei-times/#grupo=${code}`,
    );
    expect(joinLink("https://x.io/app/#grupo=ANTIGO", code)).toBe(
      `https://x.io/app/#grupo=${code}`,
    );
  });

  it("lê o código do link, do texto formatado ou puro", () => {
    expect(parseJoinInput(`https://x.io/app/#grupo=${code}`)).toBe(code);
    expect(parseJoinInput(`#grupo=${code}`)).toBe(code);
    expect(parseJoinInput(formatCode(code))).toBe(code);
    expect(parseJoinInput(code.toLowerCase())).toBe(code);
  });

  it("recusa texto sem código válido", () => {
    expect(parseJoinInput("")).toBeNull();
    expect(parseJoinInput("https://x.io/app/")).toBeNull();
    expect(parseJoinInput("#grupo=CURTO")).toBeNull();
  });
});

describe("base do link de convite", () => {
  const loc = (protocol: string, hostname: string, pathname = "/volei-times/") => ({
    protocol,
    hostname,
    origin: `${protocol}//${hostname}`,
    pathname,
  });

  it("usa o endereço atual quando é uma página web pública", () => {
    expect(inviteBase(loc("https:", "exemplo.github.io"))).toBe(
      "https://exemplo.github.io/volei-times/",
    );
  });

  it("no APK (capacitor/file) e em localhost usa o endereço público", () => {
    expect(inviteBase(loc("capacitor:", "localhost"))).toMatch(/^https:\/\//);
    expect(inviteBase(loc("http:", "localhost", "/"))).toMatch(/^https:\/\//);
    expect(inviteBase(loc("file:", "", "/index.html"))).toMatch(/^https:\/\//);
  });
});

describe("grupo deste aparelho", () => {
  it("grava e lê; sem nada salvo (ou dado ruim) fica sem grupo", () => {
    const mem = new Map<string, string>();
    const st = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    expect(readGroup(st)).toEqual({ code: null, migrated: false });
    writeGroup({ code: "ABCDEFGHJK23456789AB", migrated: true }, st);
    expect(readGroup(st)).toEqual({ code: "ABCDEFGHJK23456789AB", migrated: true });
    mem.set("vt.group", '{"code":"curto"}');
    expect(readGroup(st).code).toBeNull();
    mem.set("vt.group", "{quebrado");
    expect(readGroup(st).code).toBeNull();
    writeGroup({ code: null, migrated: false }, st);
    expect(mem.has("vt.group")).toBe(false);
  });
});
