import jsQR from "jsqr";

/** Lê o texto de um QR code a partir dos pixels (RGBA) de uma imagem; null se não achar. */
export function decodeQr(data: Uint8ClampedArray, width: number, height: number): string | null {
  return jsQR(data, width, height, { inversionAttempts: "dontInvert" })?.data ?? null;
}
