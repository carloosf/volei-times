import type { ReactNode } from "react";

/** Interruptor estilo iOS dentro de uma linha: rótulo à esquerda, switch à direita. */
export function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex h-12 items-center justify-between rounded-xl bg-field px-3 text-base">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={typeof label === "string" ? label : undefined}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-[52px] rounded-full ${checked ? "bg-ok" : "bg-faint/40"}`}
      >
        <span
          className={`absolute top-0.5 h-7 w-7 rounded-full bg-white shadow transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

/** Controle segmentado estilo iOS. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-[10px] bg-btn p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`h-9 flex-1 rounded-lg px-2 text-sm font-semibold ${
            value === o.value ? "bg-item text-main shadow" : "text-muted"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Bolinha com a cor do time. */
export function TeamDot({ color, size = 12 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full align-middle"
      style={{ backgroundColor: color, width: size, height: size }}
    />
  );
}

/** Título de seção em caixa-alta, como nas listas do iOS. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="px-1 pb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
      {children}
    </h2>
  );
}

const icon = {
  width: 26,
  height: 26,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export const Icons = {
  players: (
    <svg {...icon} aria-hidden="true">
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.8 19c.4-3.2 3-5 6.2-5s5.8 1.8 6.2 5" />
      <path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.3c1.8.6 3 2.2 3.2 4.7" />
    </svg>
  ),
  teams: (
    <svg {...icon} aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="13" width="8" height="8" rx="2" />
      <path d="M17 3v6M14 6h6M7 13v6M4 16h6" />
    </svg>
  ),
  history: (
    <svg {...icon} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.2 2" />
    </svg>
  ),
  sun: (
    <svg {...icon} width={22} height={22} aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </svg>
  ),
  moon: (
    <svg {...icon} width={22} height={22} aria-hidden="true">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  ),
  edit: (
    <svg {...icon} width={20} height={20} aria-hidden="true">
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
    </svg>
  ),
  trash: (
    <svg {...icon} width={20} height={20} aria-hidden="true">
      <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
    </svg>
  ),
  check: (
    <svg {...icon} width={18} height={18} strokeWidth={3} aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  ),
};
