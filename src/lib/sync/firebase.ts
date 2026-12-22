import type { FirebaseOptions } from "firebase/app";

/**
 * Configuração do Firebase, vinda de variáveis de ambiente (`VITE_FIREBASE_*`), nunca do código.
 * Esses valores identificam o projeto e não são segredos; a proteção dos dados está nas regras
 * do Firestore (`firestore.rules`). Sem as variáveis, o app funciona só neste aparelho.
 */
export function firebaseConfig(env: Record<string, string | undefined>): FirebaseOptions | null {
  const apiKey = env.VITE_FIREBASE_API_KEY;
  const projectId = env.VITE_FIREBASE_PROJECT_ID;
  const appId = env.VITE_FIREBASE_APP_ID;
  if (!apiKey || !projectId || !appId) return null;
  return {
    apiKey,
    projectId,
    appId,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  };
}

/** A sincronização está disponível nesta versão do app? */
export function cloudAvailable(): boolean {
  return firebaseConfig(import.meta.env as Record<string, string | undefined>) !== null;
}
