import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { decodeQr } from "./qr";
import { generateGroupCode, joinLink, parseJoinInput } from "./sync/group";

/** Desenha um QR de verdade em pixels RGBA (módulos pretos em fundo branco). */
function render(text: string, scale = 6, quiet = 4) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const size = (n + quiet * 2) * scale;
  const px = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!qr.modules.get(x, y)) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const i = (((y + quiet) * scale + dy) * size + (x + quiet) * scale + dx) * 4;
          px[i] = px[i + 1] = px[i + 2] = 0;
        }
      }
    }
  }
  return { px, size };
}

describe("QR do convite", () => {
  it("o link de convite gerado é lido de volta e vira o mesmo código", () => {
    const code = generateGroupCode();
    const link = joinLink("https://exemplo.github.io/volei-times/", code);
    const { px, size } = render(link);
    const read = decodeQr(px, size, size);
    expect(read).toBe(link);
    expect(parseJoinInput(read as string)).toBe(code);
  });

  it("imagem sem QR devolve null", () => {
    const blank = new Uint8ClampedArray(100 * 100 * 4).fill(255);
    expect(decodeQr(blank, 100, 100)).toBeNull();
  });
});
