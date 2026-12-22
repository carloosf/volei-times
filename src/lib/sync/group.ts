/**
 * Código do grupo: é a "chave" que dá acesso aos dados na nuvem (o caminho no banco é
 * `grupos/{código}`), então é longo e aleatório: 20 caracteres de um alfabeto de 31 símbolos
 * (sem I, L, O, 0 e 1, que se confundem), ≈ 99 bits.
 */
export const CODE_LENGTH = 20;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

type RandomBytes = (n: number) => Uint8Array;

const browserRandom: RandomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

/** Gera um código novo. Usa sorteio por rejeição para não favorecer nenhum símbolo. */
export function generateGroupCode(random: RandomBytes = browserRandom): string {
  const limit = 256 - (256 % ALPHABET.length);
  let out = "";
  while (out.length < CODE_LENGTH) {
    for (const b of random(CODE_LENGTH * 2)) {
      if (b < limit && out.length < CODE_LENGTH) out += ALPHABET[b % ALPHABET.length];
    }
  }
  return out;
}

/** Maiúsculas e sem espaços, traços ou qualquer símbolo (aceita o código colado como veio). */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c));
}

/** XXXXX-XXXXX-XXXXX-XXXXX, para ler e digitar. */
export function formatCode(code: string): string {
  return code.match(/.{1,5}/g)?.join("-") ?? code;
}

const HASH_KEY = "grupo";

/** Endereço público da versão web, usado nos links e QR (o APK não tem um endereço próprio). */
export const WEB_URL = "https://carloosf.github.io/volei-times/";

/** Base do link de convite: o endereço atual se for uma página web de verdade, senão `WEB_URL`. */
export function inviteBase(
  loc: Pick<Location, "protocol" | "hostname" | "origin" | "pathname">,
): string {
  const web = loc.protocol === "https:" || loc.protocol === "http:";
  const local = loc.hostname === "localhost" || loc.hostname === "127.0.0.1";
  return web && !local ? `${loc.origin}${loc.pathname}` : WEB_URL;
}

/** Link que abre a versão web já pedindo para entrar no grupo (o código vai depois do #). */
export function joinLink(baseUrl: string, code: string): string {
  return `${baseUrl.split("#")[0]}#${HASH_KEY}=${code}`;
}

/**
 * Extrai o código de um texto colado ou lido de um QR: o código puro, formatado com traços
 * ou o link completo. Devolve null se não houver um código válido.
 */
export function parseJoinInput(text: string): string | null {
  const m = text.match(new RegExp(`[#&?]${HASH_KEY}=([^&\\s]+)`));
  const code = normalizeCode(m ? m[1] : text);
  return isValidCode(code) ? code : null;
}

// --- Qual grupo este aparelho usa -------------------------------------------------------------
// É lido ANTES de existir um `DataStore` (é ele que decide qual usar), por isso fica fora dele.

export interface GroupState {
  code: string | null;
  /** já passou pela tela da primeira sincronização (escolha de qual dado vale) */
  migrated: boolean;
}

const GROUP_KEY = "vt.group";

export function readGroup(storage: Pick<Storage, "getItem"> = localStorage): GroupState {
  try {
    const raw = storage.getItem(GROUP_KEY);
    if (raw) {
      const g = JSON.parse(raw) as Partial<GroupState>;
      if (typeof g.code === "string" && isValidCode(g.code)) {
        return { code: g.code, migrated: g.migrated === true };
      }
    }
  } catch {
    /* ignora */
  }
  return { code: null, migrated: false };
}

export function writeGroup(
  state: GroupState,
  storage: Pick<Storage, "setItem" | "removeItem"> = localStorage,
): void {
  if (state.code) storage.setItem(GROUP_KEY, JSON.stringify(state));
  else storage.removeItem(GROUP_KEY);
}
