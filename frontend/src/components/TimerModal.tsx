import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

interface TimerModalProps {
  cardName: string;
  startedAt: Date;
  onStop: () => void;
  stopping: boolean;
  error: string | null;
  boardId?: string;
}

// Calcula segundos transcurridos sin nunca devolver un valor negativo. En
// producción (latencia de red real, "cold start" del backend) puede pasar
// una fracción de segundo entre que se guarda `startedAt` y el primer tic del
// reloj visual, dando una resta levemente negativa — acá se recorta a 0 en
// vez de mostrar "-1:-1:-1". Esto es puramente cosmético: la duración real
// que se guarda y audita se calcula en el servidor, no con este reloj.
function computeElapsedSeconds(startedAt: Date): number {
  return Math.max(0, Math.floor((Date.now() - startedAt.getTime()) / 1000));
}

// Mientras este modal está montado, cubre toda la pantalla y no deja pasar
// clics a nada de atrás mientras se está sobre ESTA tarjeta. Ya no bloquea la
// navegación entera: como es válido contabilizar varias tarjetas en paralelo
// (ver ajuste del 2026-09-12), se deja un enlace de salida hacia la lista de
// tarjetas — el cronómetro sigue corriendo del lado del servidor aunque se
// salga de esta pantalla, así que no hace falta detenerlo para atender otra.
export function TimerModal({ cardName, startedAt, onStop, stopping, error, boardId }: TimerModalProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(() => computeElapsedSeconds(startedAt));

  useEffect(() => {
    const tick = () => setElapsedSeconds(computeElapsedSeconds(startedAt));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  const hh = String(Math.floor(elapsedSeconds / 3600)).padStart(2, "0");
  const mm = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, "0");
  const ss = String(elapsedSeconds % 60).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-ink/90 px-6 text-center text-white">
      {boardId && (
        <Link
          to={`/boards/${boardId}`}
          className="absolute left-4 top-4 text-sm text-white/60 underline hover:text-white sm:left-6 sm:top-6"
        >
          ← Volver a tarjetas
        </Link>
      )}
      <p className="text-sm uppercase tracking-wide text-white/60">Contabilizando tiempo en</p>
      <h2 className="max-w-md break-words font-heading text-xl font-semibold sm:text-2xl">{cardName}</h2>
      <p className="font-mono text-5xl tabular-nums sm:text-6xl">
        {hh}:{mm}:{ss}
      </p>
      <button
        onClick={onStop}
        disabled={stopping}
        className="rounded-full bg-warm px-8 py-3 text-lg font-medium transition-colors hover:bg-warm-dark disabled:opacity-60"
      >
        {stopping ? "Deteniendo..." : "Detener"}
      </button>
      {error && <p className="max-w-md text-sm text-red-300">{error}</p>}
      <p className="text-xs text-white/40">
        El tiempo se calcula en el servidor — puedes cerrar esta pestaña y volver más tarde a esta
        misma tarjeta sin perderlo (máximo 12h; pasado ese tiempo se cierra solo, sin acreditar
        horas, y queda registrado en Trello para revisión).
      </p>
    </div>
  );
}
