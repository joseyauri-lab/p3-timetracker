import { useParams } from "react-router-dom";
import { useState } from "react";
import { TimerModal } from "../components/TimerModal";
import { ManualUpdateForm } from "../components/ManualUpdateForm";

type Mode = "idle" | "tracking" | "manual";

// TODO (siguiente iteración): traer el acumulado real con
// GET /api/boards/:boardId/cards y llamar a POST /api/timer/start,
// /api/timer/stop y /api/time/manual (ver src/lib/api.ts).
export function CardDetail() {
  const { cardId } = useParams();
  const [mode, setMode] = useState<Mode>("idle");
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const accumulatedMinutes = 0; // placeholder — vendrá del backend

  function handleStart() {
    setStartedAt(new Date());
    setMode("tracking");
  }

  function handleStop() {
    // TODO: POST /api/timer/stop con el id de la entrada creada en handleStart
    setMode("idle");
    setStartedAt(null);
  }

  function handleManualSubmit(minutes: number, justificacion: string) {
    // TODO: POST /api/time/manual con { cardId, minutes, justificacion }
    console.log("Actualización manual", { cardId, minutes, justificacion });
    setMode("idle");
  }

  if (mode === "tracking" && startedAt) {
    return (
      <TimerModal cardName={`Tarjeta ${cardId}`} startedAt={startedAt} onStop={handleStop} />
    );
  }

  return (
    <div className="mx-auto max-w-lg p-8">
      <h1 className="mb-2 text-2xl font-semibold">Tarjeta {cardId}</h1>
      <p className="mb-6 text-gray-600">
        Tiempo acumulado hasta ahora: <strong>{accumulatedMinutes} min</strong>
      </p>

      {mode === "idle" && (
        <div className="flex gap-3">
          <button
            onClick={handleStart}
            className="rounded bg-green-600 px-5 py-3 text-white hover:bg-green-500"
          >
            Contabilizar
          </button>
          <button
            onClick={() => setMode("manual")}
            className="rounded bg-gray-700 px-5 py-3 text-white hover:bg-gray-600"
          >
            Actualizar
          </button>
        </div>
      )}

      {mode === "manual" && (
        <ManualUpdateForm onSubmit={handleManualSubmit} onCancel={() => setMode("idle")} />
      )}
    </div>
  );
}
