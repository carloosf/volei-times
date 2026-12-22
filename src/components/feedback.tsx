import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** botão de confirmação em vermelho */
  danger?: boolean;
}

interface ToastState {
  id: number;
  message: string;
  onUndo?: () => void;
}

interface Feedback {
  /** Diálogo de confirmação no estilo iOS (substitui window.confirm). */
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  /** Aviso temporário; com `onUndo` mostra o botão "Desfazer". */
  toast: (message: string, onUndo?: () => void) => void;
}

const Ctx = createContext<Feedback | null>(null);

export function useFeedback(): Feedback {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useFeedback precisa de <FeedbackProvider>");
  return ctx;
}

const TOAST_MS = 6000;

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<(ConfirmOptions & { id: number }) | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const seq = useRef(0);

  const close = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setDialog(null);
  };

  const confirm = useCallback((opts: ConfirmOptions) => {
    // se já houver um diálogo aberto, ele é cancelado
    resolver.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setDialog({ ...opts, id: ++seq.current });
    });
  }, []);

  const toast = useCallback((message: string, onUndo?: () => void) => {
    setToastState({ id: ++seq.current, message, onUndo });
  }, []);

  const toastId = toastState?.id;
  useEffect(() => {
    if (toastId === undefined) return;
    const t = window.setTimeout(() => setToastState(null), TOAST_MS);
    return () => window.clearTimeout(t);
  }, [toastId]);

  return (
    <Ctx.Provider value={{ confirm, toast }}>
      {children}

      {toastState && (
        <output className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 md:bottom-6">
          <div className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-main px-4 py-3 text-sm text-app shadow-lg">
            <span className="flex-1">{toastState.message}</span>
            {toastState.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toastState.onUndo?.();
                  setToastState(null);
                }}
                className="h-9 rounded-lg px-3 font-semibold text-accent"
              >
                Desfazer
              </button>
            )}
          </div>
        </output>
      )}

      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-8"
          onClick={() => close(false)}
          onKeyDown={(e) => e.key === "Escape" && close(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label={dialog.title}
            className="w-full max-w-xs overflow-hidden rounded-2xl bg-panel text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <div className="space-y-1 px-4 pb-4 pt-5">
              <h2 className="text-[17px] font-semibold">{dialog.title}</h2>
              {dialog.message && <p className="text-sm text-muted">{dialog.message}</p>}
            </div>
            <div className="grid grid-cols-2 border-t border-line">
              <button
                type="button"
                onClick={() => close(false)}
                className="h-12 border-r border-line text-[17px] text-accent"
              >
                {dialog.cancelLabel ?? "Cancelar"}
              </button>
              <button
                type="button"
                onClick={() => close(true)}
                className={`h-12 text-[17px] font-semibold ${
                  dialog.danger ? "text-danger" : "text-accent"
                }`}
              >
                {dialog.confirmLabel ?? "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
