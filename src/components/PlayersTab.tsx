import { type FormEvent, useState } from "react";
import { shareText } from "../lib/device";
import type { Player } from "../lib/drawTeams";
import { type PairRule, addRule, removeRule } from "../lib/rules";
import { copyText, formatPlayerList, parseNames, samplePlayers, uid } from "../lib/utils";
import { useFeedback } from "./feedback";
import { Icons, SectionTitle, Segmented, SwitchRow } from "./ui";

interface Props {
  players: Player[];
  setPlayers: (fn: (prev: Player[]) => Player[]) => void;
  rules: PairRule[];
  setRules: (fn: (prev: PairRule[]) => PairRule[]) => void;
}

const field =
  "h-12 w-full rounded-xl bg-field px-3 text-base text-main placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent/60";
const chip = "h-9 rounded-full bg-accent/10 px-3.5 text-sm font-medium text-accent";

export function PlayersTab({ players, setPlayers, rules, setRules }: Props) {
  const { toast } = useFeedback();
  const [name, setName] = useState("");
  const [beginner, setBeginner] = useState(false);
  const [host, setHost] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [copied, setCopied] = useState(false);
  const [ruleA, setRuleA] = useState("");
  const [ruleB, setRuleB] = useState("");
  const [ruleType, setRuleType] = useState<PairRule["type"]>("together");

  const guestsOf = (id: string) => players.filter((p) => p.invitedBy === id);
  const nameOf = (id: string | null) => players.find((p) => p.id === id)?.name;
  const editingHasGuests = editingId ? guestsOf(editingId).length > 0 : false;
  // anfitriões possíveis: quem não é convidado de ninguém (e não é o próprio jogador)
  const hostOptions = players.filter((p) => !p.invitedBy && p.id !== editingId);

  const reset = () => {
    setName("");
    setBeginner(false);
    setHost("");
    setEditingId(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    const invitedBy = host || null;
    if (editingId) {
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === editingId ? { ...p, name: clean, isBeginner: beginner, invitedBy } : p,
        ),
      );
    } else {
      setPlayers((prev) => [
        ...prev,
        { id: uid(), name: clean, isBeginner: beginner, invitedBy, present: true },
      ]);
    }
    reset();
  };

  const startEdit = (p: Player) => {
    setEditingId(p.id);
    setName(p.name);
    setBeginner(p.isBeginner);
    setHost(p.invitedBy ?? "");
    window.scrollTo({ top: 0 });
  };

  const remove = (p: Player) => {
    const snapshot = players;
    setPlayers((prev) =>
      prev
        .filter((x) => x.id !== p.id)
        .map((x) => (x.invitedBy === p.id ? { ...x, invitedBy: null } : x)),
    );
    if (editingId === p.id) reset();
    const guests = guestsOf(p.id);
    toast(
      guests.length
        ? `${p.name} removido · ${guests.length} convidado(s) desvinculado(s)`
        : `${p.name} removido`,
      () => setPlayers(() => snapshot),
    );
  };

  const shownRules = rules.filter((r) => nameOf(r.a) && nameOf(r.b));

  const submitRule = () => {
    if (!ruleA || !ruleB || ruleA === ruleB) return;
    setRules((prev) => addRule(prev, { id: uid(), a: ruleA, b: ruleB, type: ruleType }));
    setRuleA("");
    setRuleB("");
  };

  const dropRule = (r: PairRule) => {
    const snapshot = rules;
    setRules((prev) => removeRule(prev, r.id));
    toast("Regra removida", () => setRules(() => snapshot));
  };

  const togglePresent = (id: string) =>
    setPlayers((prev) => prev.map((p) => (p.id === id ? { ...p, present: !p.present } : p)));

  const setAllPresent = (present: boolean) =>
    setPlayers((prev) => prev.map((p) => ({ ...p, present })));

  const importPaste = () => {
    const names = parseNames(
      pasteText,
      players.map((p) => p.name),
    );
    if (names.length) {
      setPlayers((prev) => [
        ...prev,
        ...names.map((n) => ({
          id: uid(),
          name: n,
          isBeginner: false,
          invitedBy: null,
          present: true,
        })),
      ]);
    }
    setPasteText("");
    setShowPaste(false);
  };

  const loadSample = () => {
    const snapshot = players;
    setPlayers(() => samplePlayers());
    reset();
    if (snapshot.length) toast("Lista substituída pelo exemplo", () => setPlayers(() => snapshot));
  };

  const shareList = async () => {
    const r = await shareText(formatPlayerList(players), "Lista da pelada");
    if (r === "copied") toast("Lista copiada");
  };

  const copyList = async () => {
    const ok = await copyText(formatPlayerList(players));
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-5 lg:gap-y-5 lg:space-y-0 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]">
      <section className="lg:col-start-1">
        <SectionTitle>{editingId ? "Editar jogador" : "Novo jogador"}</SectionTitle>
        <form onSubmit={submit} className="space-y-2.5 rounded-2xl bg-panel p-3">
          <input
            className={field}
            placeholder="Nome do jogador"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <SwitchRow label="🔰 Iniciante" checked={beginner} onChange={setBeginner} />
          <select
            className={field}
            value={host}
            disabled={editingHasGuests}
            onChange={(e) => setHost(e.target.value)}
          >
            <option value="">
              {editingHasGuests
                ? "Tem convidados — não pode ser convidado"
                : "Convidado de… (ninguém)"}
            </option>
            {hostOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              className="h-12 flex-1 rounded-xl bg-accent text-base font-semibold text-white"
            >
              {editingId ? "Salvar" : "Adicionar"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={reset}
                className="h-12 rounded-xl bg-btn px-5 text-base font-medium text-accent"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>
      </section>

      <div className="flex flex-wrap gap-2 lg:col-start-1">
        <button type="button" onClick={shareList} className={chip}>
          Compartilhar lista
        </button>
        <button type="button" onClick={copyList} className={chip}>
          {copied ? "Copiado ✓" : "Copiar lista"}
        </button>
        <button type="button" onClick={() => setShowPaste((v) => !v)} className={chip}>
          Colar lista
        </button>
        <button type="button" onClick={loadSample} className={chip}>
          Exemplo
        </button>
        <button type="button" onClick={() => setAllPresent(true)} className={chip}>
          Todos presentes
        </button>
        <button type="button" onClick={() => setAllPresent(false)} className={chip}>
          Nenhum
        </button>
      </div>

      {showPaste && (
        <div className="space-y-2 rounded-2xl bg-panel p-3 lg:col-start-1">
          <textarea
            className={`${field} h-32 py-2`}
            placeholder={"Um nome por linha\nAna\nBruno\nCarla"}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
          />
          <button
            type="button"
            onClick={importPaste}
            className="h-12 w-full rounded-xl bg-ok font-semibold text-white"
          >
            Cadastrar nomes
          </button>
        </div>
      )}

      <section className="lg:col-start-2 lg:row-span-4 lg:row-start-1 2xl:col-start-3">
        <SectionTitle>
          Jogadores · {players.filter((p) => p.present).length}/{players.length}
        </SectionTitle>
        {players.length === 0 ? (
          <p className="py-8 text-center text-faint">Nenhum jogador. Adicione acima.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-item">
            {players.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 pl-3 pr-1.5">
                <button
                  type="button"
                  aria-label={p.present ? "Marcar ausente" : "Marcar presente"}
                  aria-pressed={p.present}
                  onClick={() => togglePresent(p.id)}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                    p.present ? "border-accent bg-accent text-white" : "border-faint/60"
                  }`}
                >
                  {p.present && Icons.check}
                </button>
                <div className={`min-w-0 flex-1 ${p.present ? "" : "opacity-50"}`}>
                  <div className="truncate text-base">
                    {p.name} {p.isBeginner && <span title="Iniciante">🔰</span>}
                  </div>
                  {p.invitedBy && (
                    <div className="truncate text-xs text-muted">
                      convidado de {nameOf(p.invitedBy)}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Editar"
                  onClick={() => startEdit(p)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center text-accent"
                >
                  {Icons.edit}
                </button>
                <button
                  type="button"
                  aria-label="Remover"
                  onClick={() => remove(p)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center text-danger"
                >
                  {Icons.trash}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="lg:col-start-1 2xl:col-start-2 2xl:row-start-1">
        <SectionTitle>Regras do sorteio</SectionTitle>
        <div className="space-y-2.5 rounded-2xl bg-panel p-3">
          <Segmented
            value={ruleType}
            onChange={setRuleType}
            options={[
              { value: "together", label: "🤝 Juntos" },
              { value: "apart", label: "↔️ Separados" },
            ]}
          />
          <div className="grid grid-cols-2 gap-2">
            {[
              { v: ruleA, set: setRuleA, label: "Jogador 1", other: ruleB },
              { v: ruleB, set: setRuleB, label: "Jogador 2", other: ruleA },
            ].map((f) => (
              <select
                key={f.label}
                aria-label={f.label}
                className={field}
                value={f.v}
                onChange={(e) => f.set(e.target.value)}
              >
                <option value="">{f.label}</option>
                {players
                  .filter((p) => p.id !== f.other)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            ))}
          </div>
          <button
            type="button"
            onClick={submitRule}
            disabled={!ruleA || !ruleB}
            className="h-12 w-full rounded-xl bg-accent text-base font-semibold text-white disabled:opacity-40"
          >
            Adicionar regra
          </button>
        </div>
        {shownRules.length > 0 ? (
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl bg-item">
            {shownRules.map((r) => (
              <li key={r.id} className="flex items-center gap-2 py-1 pl-3 pr-1.5">
                <span className="min-w-0 flex-1 truncate text-sm">
                  {r.type === "together" ? "🤝" : "↔️"} {nameOf(r.a)}{" "}
                  <span className="text-muted">
                    {r.type === "together" ? "sempre com" : "nunca com"}
                  </span>{" "}
                  {nameOf(r.b)}
                </span>
                <button
                  type="button"
                  aria-label="Remover regra"
                  onClick={() => dropRule(r)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center text-danger"
                >
                  {Icons.trash}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1 pt-2 text-xs text-faint">
            Ex.: "Juntos" para casal ou dupla entrosada; "Separados" para quem joga muito bem. Valem
            só para quem está presente.
          </p>
        )}
      </section>
    </div>
  );
}
