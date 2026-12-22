/** Regra entre dois jogadores: sempre no mesmo time ("together") ou em times diferentes ("apart"). */
export interface PairRule {
  id: string;
  a: string;
  b: string;
  type: "together" | "apart";
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Adiciona uma regra. Uma dupla só pode ter uma regra: se já existir (de qualquer tipo),
 * ela é substituída. Duplas inválidas (mesmo jogador) são ignoradas.
 */
export function addRule(
  rules: readonly PairRule[],
  rule: Omit<PairRule, "id"> & { id: string },
): PairRule[] {
  if (rule.a === rule.b) return [...rules];
  const key = pairKey(rule.a, rule.b);
  return [...rules.filter((r) => pairKey(r.a, r.b) !== key), rule];
}

export const removeRule = (rules: readonly PairRule[], id: string): PairRule[] =>
  rules.filter((r) => r.id !== id);

/** Só as regras cujos dois jogadores existem e estão presentes. */
export function activeRules(
  rules: readonly PairRule[],
  presentIds: ReadonlySet<string>,
): PairRule[] {
  return rules.filter((r) => presentIds.has(r.a) && presentIds.has(r.b));
}
