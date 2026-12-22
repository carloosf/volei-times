import { defineConfig } from "vitest/config";

// Testes que falam com o emulador do Firestore (regras de segurança e sincronização entre
// aparelhos). Rodar com `npm run test:emulator`, que sobe o emulador antes.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.emu.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
    // O emulador do Firestore às vezes não entrega uma atualização ao segundo cliente (acontece
    // até com um listener cru do SDK, sem código do app no meio), então os testes de
    // sincronização entre aparelhos podem tentar de novo.
    retry: 2,
  },
});
