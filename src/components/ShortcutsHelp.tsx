const ROWS: { keys: string[]; what: string }[] = [
  { keys: ["←", "→"], what: "Ponto para o time da esquerda / direita" },
  { keys: ["Shift", "← →"], what: "Tirar um ponto" },
  { keys: ["Z"], what: "Desfazer o último ponto" },
  { keys: ["Espaço"], what: "Finalizar o jogo (precisa de vencedor)" },
  { keys: ["I"], what: "Inverter os lados do jogo" },
  { keys: ["F"], what: "Placar em tela cheia (TV)" },
  { keys: ["/"], what: "Buscar jogador (na aba Jogadores)" },
  { keys: ["?"], what: "Abrir/fechar esta ajuda" },
  { keys: ["Esc"], what: "Fechar" },
];

/** Lista de atalhos do computador. */
export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
      <dialog
        open
        aria-label="Atalhos de teclado"
        className="static m-0 w-full max-w-md rounded-2xl bg-panel p-5 text-main shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Atalhos de teclado</h2>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-full bg-btn px-4 text-sm font-medium text-accent"
          >
            Fechar
          </button>
        </div>
        <ul className="divide-y divide-line">
          {ROWS.map((r) => (
            <li key={r.what} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{r.what}</span>
              <span className="flex shrink-0 gap-1">
                {r.keys.map((k) => (
                  <kbd
                    key={k}
                    className="rounded-md border border-line bg-field px-2 py-0.5 text-xs font-semibold"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <p className="pt-3 text-xs text-muted">
          Os atalhos de placar valem com o modo placar ligado e um jogo em andamento.
        </p>
      </dialog>
    </div>
  );
}
