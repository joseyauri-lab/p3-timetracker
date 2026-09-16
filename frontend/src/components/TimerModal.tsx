import { useEffect, useState } from "react";

interface TimerModalProps {
  cardName: string;
  startedAt: Date;
  onStop: () => void;
}

// Mientras este modal está montado, cubre toda la pantalla y no deja pasar
// clics a nada de atrás — así se cumple el requisito de "bloquear cualquier
// otra función de la ventana mientras el cronómetro corre".
// Calcula segundos transcurridos sin nunca devolver un valor negativo. En
// producción (latencia de red real, "cold start" del backend) puede pasar
// una fracción de segundo entre que se guarda `startedAt` y el primer tic del
// reloj visual, dando una resta levemente negativa — acá se recorta a 0 en
// vez de mostrar "-1:-1:-1". Esto es puramente cosmético: la duración real
// que se guarda y audita se calcula en el servidor, no con este reloj.
function computeElapsedSeconds(startedAt: Date): number {
  return Math.max(0, Math.floor((Date.now() - startedAt.getTime()) / 1000));
}

export function TimerModal({ cardName, startedAt, onStop }: TimerModalProps) {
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
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-black/80 text-white">
      <p className="text-sm uppercase tracking-wide text-white/60">Contabilizando tiempo en</p>
      <h2 className="max-w-md text-center text-2xl font-semibold">{cardName}</h2>
      <p className="font-mono text-6xl tabular-nums">
        {hh}:{mm}:{ss}
      </p>
      <button
        onClick={onStop}
        className="rounded-full bg-red-600 px-8 py-3 text-lg font-medium hover:bg-red-500"
      >
        Detener
      </button>
      <p className="text-xs text-white/40">
        El tiempo se calcula en el servidor — cerrar esta pestaña no lo pierde.
      </p>
    </div>
  );
}
