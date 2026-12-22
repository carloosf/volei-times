import { describe, expect, it } from "vitest";
import { isActivatable, isTypingTarget, logPoint, popUndo, scoreAction } from "./shortcuts";

describe("scoreAction", () => {
  it("setas somam ponto, com Shift tiram", () => {
    expect(scoreAction({ key: "ArrowLeft" })).toEqual({ type: "point", side: "A", delta: 1 });
    expect(scoreAction({ key: "ArrowRight" })).toEqual({ type: "point", side: "B", delta: 1 });
    expect(scoreAction({ key: "ArrowLeft", shiftKey: true })).toEqual({
      type: "point",
      side: "A",
      delta: -1,
    });
    expect(scoreAction({ key: "ArrowRight", shiftKey: true })).toEqual({
      type: "point",
      side: "B",
      delta: -1,
    });
  });

  it("Z desfaz (minúscula, maiúscula e com Ctrl/Cmd)", () => {
    for (const e of [
      { key: "z" },
      { key: "Z" },
      { key: "z", ctrlKey: true },
      { key: "z", metaKey: true },
    ]) {
      expect(scoreAction(e)).toEqual({ type: "undo" });
    }
  });

  it("espaço finaliza, I inverte, F tela cheia, ? ajuda, Esc fecha", () => {
    expect(scoreAction({ key: " " })).toEqual({ type: "finish" });
    expect(scoreAction({ key: "i" })).toEqual({ type: "swap" });
    expect(scoreAction({ key: "F" })).toEqual({ type: "fullscreen" });
    expect(scoreAction({ key: "?", shiftKey: true })).toEqual({ type: "help" });
    expect(scoreAction({ key: "Escape" })).toEqual({ type: "close" });
  });

  it("não rouba atalhos do navegador nem teclas comuns", () => {
    expect(scoreAction({ key: "ArrowLeft", altKey: true })).toBeNull(); // voltar página
    expect(scoreAction({ key: "ArrowLeft", ctrlKey: true })).toBeNull();
    expect(scoreAction({ key: "f", ctrlKey: true })).toBeNull(); // buscar
    expect(scoreAction({ key: "i", metaKey: true })).toBeNull();
    expect(scoreAction({ key: "a" })).toBeNull();
    expect(scoreAction({ key: "Tab" })).toBeNull();
  });
});

describe("alvo do teclado", () => {
  it("campos de texto não viram atalho; botões mantêm o espaço", () => {
    expect(isTypingTarget({ tagName: "INPUT" })).toBe(true);
    expect(isTypingTarget({ tagName: "select" })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: "BUTTON" })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
    expect(isActivatable({ tagName: "BUTTON" })).toBe(true);
    expect(isActivatable({ tagName: "BODY" })).toBe(false);
  });
});

describe("desfazer ponto", () => {
  it("desfaz na ordem inversa e ignora jogos encerrados", () => {
    let log = logPoint([], "m1", "A", 1);
    log = logPoint(log, "m1", "B", 1);
    log = logPoint(log, "m2", "A", 1);
    const open = (id: string) => id !== "m2"; // m2 já encerrou
    const r1 = popUndo(log, open);
    expect(r1.entry).toEqual({ matchId: "m1", side: "B" });
    const r2 = popUndo(r1.log, open);
    expect(r2.entry).toEqual({ matchId: "m1", side: "A" });
    expect(popUndo(r2.log, open).entry).toBeNull();
  });

  it("ponto tirado à mão sai da lista (o Z não tira de novo)", () => {
    let log = logPoint([], "m1", "A", 1);
    log = logPoint(log, "m1", "A", 1);
    log = logPoint(log, "m1", "A", -1);
    expect(log).toHaveLength(1);
    expect(logPoint(log, "m9", "B", -1)).toEqual(log); // nada a remover
  });

  it("a lista tem tamanho máximo", () => {
    let log: ReturnType<typeof logPoint> = [];
    for (let i = 0; i < 300; i++) log = logPoint(log, "m1", "A", 1);
    expect(log.length).toBe(200);
  });
});
