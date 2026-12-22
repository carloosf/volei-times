/** JSON com as chaves em ordem fixa, para comparar valores sem depender da ordem dos campos. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_k, v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const o = v as Record<string, unknown>;
      return Object.fromEntries(
        Object.keys(o)
          .sort()
          .filter((k) => o[k] !== undefined)
          .map((k) => [k, o[k]]),
      );
    }
    return v;
  });
}

export const sameValue = (a: unknown, b: unknown): boolean =>
  stableStringify(a) === stableStringify(b);
