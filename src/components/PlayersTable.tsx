import { useState } from "react";
import type { Player } from "../lib/drawTeams";
import { type PlayerSort, type SortDir, nextSort } from "../lib/playerView";
import type { PairRule } from "../lib/rules";
import { Icons } from "./ui";

interface Props {
  players: Player[];
  /** todos os jogadores (para achar o anfitrião de quem está filtrado) */
  all: Player[];
  rules: PairRule[];
  sort: { by: PlayerSort; dir: SortDir };
  setSort: (s: { by: PlayerSort; dir: SortDir }) => void;
  onTogglePresent: (id: string) => void;
  onPatch: (id: string, patch: Partial<Player>) => void;
  onRemove: (p: Player) => void;
  onDropRule: (r: PairRule) => void;
}

const cell = "px-3 py-1.5";

function Head({
  label,
  col,
  sort,
  setSort,
  className = "",
}: {
  label: string;
  col: PlayerSort;
  sort: Props["sort"];
  setSort: Props["setSort"];
  className?: string;
}) {
  const active = sort.by === col;
  return (
    <th
      className={`${cell} font-semibold ${className}`}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => setSort(nextSort(sort, col))}
        className={`inline-flex items-center gap-1 ${active ? "text-accent" : ""}`}
      >
        {label}
        <span aria-hidden="true" className="text-[10px]">
          {active ? (sort.dir === "asc" ? "▲" : "▼") : ""}
        </span>
      </button>
    </th>
  );
}

/** Nome editável na própria linha: Enter ou sair do campo confirma, Esc cancela. */
function NameCell({ p, onRename }: { p: Player; onRename: (name: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const clean = (draft ?? "").trim();
    if (draft !== null && clean && clean !== p.name) onRename(clean);
    setDraft(null);
  };
  return (
    <input
      aria-label={`Nome de ${p.name}`}
      value={draft ?? p.name}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
      className={`h-8 w-full min-w-0 rounded-md bg-transparent px-2 text-base hover:bg-field focus:bg-field focus:outline-none focus:ring-2 focus:ring-accent/60 ${
        p.present ? "" : "opacity-50"
      }`}
    />
  );
}

/** Tabela densa de jogadores (computador): tudo se edita na própria linha. */
export function PlayersTable({
  players,
  all,
  rules,
  sort,
  setSort,
  onTogglePresent,
  onPatch,
  onRemove,
  onDropRule,
}: Props) {
  const nameOf = (id: string) => all.find((x) => x.id === id)?.name;
  const hasGuests = (id: string) => all.some((x) => x.invitedBy === id);
  const hosts = all.filter((x) => !x.invitedBy);

  return (
    <div className="overflow-hidden rounded-2xl bg-item">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="sticky top-0 z-10 bg-item text-xs uppercase tracking-wide text-muted">
          <tr className="border-b border-line">
            <Head label="Presente" col="present" sort={sort} setSort={setSort} className="w-24" />
            <Head label="Nome" col="name" sort={sort} setSort={setSort} />
            <th className={`${cell} w-24 font-semibold`}>Iniciante</th>
            <th className={`${cell} w-56 font-semibold`}>Convidado de</th>
            <th className={`${cell} font-semibold`}>Regras</th>
            <th className={`${cell} w-14`}>
              <span className="sr-only">Remover</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {players.map((p) => {
            const mine = rules.filter(
              (r) => (r.a === p.id || r.b === p.id) && nameOf(r.a) && nameOf(r.b),
            );
            return (
              <tr key={p.id} className="row-hover">
                <td className={cell}>
                  <button
                    type="button"
                    aria-label={
                      p.present ? `Marcar ${p.name} ausente` : `Marcar ${p.name} presente`
                    }
                    aria-pressed={p.present}
                    onClick={() => onTogglePresent(p.id)}
                    className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                      p.present ? "border-accent bg-accent text-white" : "border-faint/60"
                    }`}
                  >
                    {p.present && Icons.check}
                  </button>
                </td>
                <td className="py-1 pl-1 pr-3">
                  <NameCell p={p} onRename={(name) => onPatch(p.id, { name })} />
                </td>
                <td className={cell}>
                  <input
                    type="checkbox"
                    aria-label={`${p.name} é iniciante`}
                    checked={p.isBeginner}
                    onChange={(e) => onPatch(p.id, { isBeginner: e.target.checked })}
                    className="h-4 w-4 accent-[rgb(var(--accent))]"
                  />
                  {p.isBeginner && <span className="ml-1.5">🔰</span>}
                </td>
                <td className={cell}>
                  <select
                    aria-label={`Convidado de (${p.name})`}
                    value={p.invitedBy ?? ""}
                    disabled={hasGuests(p.id)}
                    title={hasGuests(p.id) ? "Tem convidados: não pode ser convidado" : undefined}
                    onChange={(e) => onPatch(p.id, { invitedBy: e.target.value || null })}
                    className="h-8 w-full rounded-md bg-field px-2 text-sm disabled:opacity-40"
                  >
                    <option value="">—</option>
                    {hosts
                      .filter((h) => h.id !== p.id)
                      .map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                  </select>
                </td>
                <td className={cell}>
                  <div className="flex flex-wrap gap-1">
                    {mine.map((r) => {
                      const other = r.a === p.id ? r.b : r.a;
                      return (
                        <span
                          key={r.id}
                          className="inline-flex items-center gap-1 rounded-full bg-accent/10 py-0.5 pl-2 pr-1 text-xs text-accent"
                        >
                          {r.type === "together" ? "🤝" : "↔️"} {nameOf(other)}
                          <button
                            type="button"
                            aria-label={`Remover regra com ${nameOf(other)}`}
                            onClick={() => onDropRule(r)}
                            className="flex h-4 w-4 items-center justify-center rounded-full hover:bg-accent/20"
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                  </div>
                </td>
                <td className={`${cell} text-right`}>
                  <button
                    type="button"
                    aria-label={`Remover ${p.name}`}
                    onClick={() => onRemove(p)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-danger hover:bg-danger/10"
                  >
                    {Icons.trash}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
