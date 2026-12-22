import { KeepAwake } from "@capacitor-community/keep-awake";
import { Haptics } from "@capacitor/haptics";
import { useRef } from "react";

/** Vibração (ms). No Android usa o plugin nativo; na web cai em navigator.vibrate. Nunca lança erro. */
export async function vibrate(ms: number): Promise<void> {
  try {
    await Haptics.vibrate({ duration: ms });
  } catch {
    try {
      if (typeof navigator.vibrate === "function") navigator.vibrate(ms);
    } catch {
      /* sem suporte */
    }
  }
}

/** Mantém a tela acesa (true) ou libera (false). Silencioso se indisponível. */
export async function setKeepAwake(on: boolean): Promise<void> {
  try {
    if (on) await KeepAwake.keepAwake();
    else await KeepAwake.allowSleep();
  } catch {
    /* sem suporte */
  }
}

/** Toque curto = onTap, toque longo (500 ms) = onLong. Espalhe o retorno no <button>. */
export function useLongPress(onTap: () => void, onLong: () => void, ms = 500) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);

  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  return {
    onPointerDown: () => {
      fired.current = false;
      clear();
      timer.current = window.setTimeout(() => {
        fired.current = true;
        onLong();
      }, ms);
    },
    onPointerUp: () => {
      const wasLong = fired.current;
      clear();
      if (!wasLong) onTap();
    },
    onPointerLeave: clear,
    onPointerCancel: clear,
    // teclado/leitor de tela: clique sem ponteiro (detail === 0)
    onClick: (e: { detail: number }) => {
      if (e.detail === 0) onTap();
    },
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    style: { touchAction: "manipulation", userSelect: "none" } as const,
  };
}
