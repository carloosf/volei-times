import { useEffect, useRef, useState } from "react";
import { decodeQr } from "../lib/qr";
import { parseJoinInput } from "../lib/sync/group";

/** Lê o QR do convite com a câmera. Devolve só o código do grupo (já validado). */
export function QrScanner({
  onCode,
  onClose,
}: {
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let done = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    const tick = () => {
      const v = video.current;
      if (done || !v || !ctx) return;
      if (v.readyState >= 2 && v.videoWidth > 0) {
        const scale = Math.min(1, 640 / v.videoWidth);
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const text = decodeQr(img.data, img.width, img.height);
        const code = text ? parseJoinInput(text) : null;
        if (code) {
          done = true;
          onCodeRef.current(code);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        if (done) {
          for (const t of s.getTracks()) t.stop();
          return;
        }
        stream = s;
        const v = video.current;
        if (v) {
          v.srcObject = s;
          void v.play();
        }
        raf = requestAnimationFrame(tick);
      })
      .catch(() =>
        setError("Não foi possível abrir a câmera. Cole o código ou o link do convite."),
      );
    if (!navigator.mediaDevices) setError("Este aparelho não permite usar a câmera aqui.");

    return () => {
      done = true;
      cancelAnimationFrame(raf);
      for (const t of stream?.getTracks() ?? []) t.stop();
    };
  }, []);

  return (
    <div className="space-y-3">
      {error ? (
        <p className="rounded-xl bg-field p-3 text-sm text-danger">{error}</p>
      ) : (
        <div className="overflow-hidden rounded-xl bg-black">
          <video ref={video} muted playsInline className="aspect-square w-full object-cover">
            <track kind="captions" />
          </video>
        </div>
      )}
      <button
        type="button"
        onClick={onClose}
        className="h-11 w-full rounded-xl bg-btn text-[15px] font-semibold text-accent"
      >
        Cancelar leitura
      </button>
    </div>
  );
}
