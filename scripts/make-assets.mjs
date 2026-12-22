// Gera assets/icon*.png e assets/splash.png a partir de SVGs (usa o sharp que vem com @capacitor/assets).
// Uso: node scripts/make-assets.mjs   e depois   npx capacitor-assets generate --android
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const BG = "#0b1020";

/** Bola de vôlei centrada em (0,0) com raio r. */
const ball = (r) => `
  <defs>
    <radialGradient id="g" cx="35%" cy="30%" r="80%">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#cbd5e1"/>
    </radialGradient>
    <clipPath id="c"><circle r="${r}"/></clipPath>
  </defs>
  <circle r="${r}" fill="url(#g)"/>
  <g clip-path="url(#c)" fill="none" stroke="#4f46e5" stroke-width="${r * 0.075}" stroke-linecap="round">
    ${[0, 120, 240]
      .map(
        (a) =>
          `<g transform="rotate(${a})">
            <path d="M ${r * 0.02} ${-r * 0.1} C ${r * 0.45} ${-r * 0.1} ${r * 0.85} ${-r * 0.35} ${r * 1.0} ${-r * 0.95}"/>
            <path d="M ${r * -0.28} ${-r * 0.3} C ${r * 0.05} ${-r * 0.45} ${r * 0.3} ${-r * 0.75} ${r * 0.3} ${-r * 1.1}"/>
          </g>`,
      )
      .join("")}
  </g>
  <circle r="${r}" fill="none" stroke="#4f46e5" stroke-width="${r * 0.05}"/>`;

const svg = (size, body) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`,
  );

async function png(file, size, body) {
  await sharp(svg(size, body)).png().toFile(file);
  console.log("gerado", file);
}

mkdirSync("assets", { recursive: true });

// Ícone completo (1024) e camadas do ícone adaptativo do Android
const c = 512;
await png(
  "assets/icon.png",
  1024,
  `<rect width="1024" height="1024" fill="${BG}"/><g transform="translate(${c} ${c})">${ball(340)}</g>`,
);
await png(
  "assets/icon-only.png",
  1024,
  `<rect width="1024" height="1024" fill="${BG}"/><g transform="translate(${c} ${c})">${ball(340)}</g>`,
);
await png(
  "assets/icon-foreground.png",
  1024,
  `<g transform="translate(${c} ${c})">${ball(290)}</g>`,
);
await png("assets/icon-background.png", 1024, `<rect width="1024" height="1024" fill="${BG}"/>`);

// Splash escura 2732x2732: bola + nome
const s = 2732;
await png(
  "assets/splash.png",
  s,
  `<rect width="${s}" height="${s}" fill="${BG}"/>
   <g transform="translate(${s / 2} ${s / 2 - 150})">${ball(420)}</g>
   <text x="${s / 2}" y="${s / 2 + 640}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="190" fill="#ffffff">Pelada Vôlei</text>`,
);
await png(
  "assets/splash-dark.png",
  s,
  `<rect width="${s}" height="${s}" fill="${BG}"/>
   <g transform="translate(${s / 2} ${s / 2 - 150})">${ball(420)}</g>
   <text x="${s / 2}" y="${s / 2 + 640}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="190" fill="#ffffff">Pelada Vôlei</text>`,
);
