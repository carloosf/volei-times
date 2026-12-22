import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  base: "./",
  // os testes `*.emu.test.ts` precisam do emulador do Firestore: `npm run test:emulator`
  test: { environment: "node", exclude: [...configDefaults.exclude, "**/*.emu.test.ts"] },
});
