import { Link, useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { TimerModal } from "../components/TimerModal";
import { ManualUpdateForm } from "../components/ManualUpdateForm";
import { apiFetch } from "../lib/api";
import { getTrelloToken, getUserId } from "../lib/session";

type Mode = "idle" | "tracking" | "manual";

interface TrelloCardWithTime {
  id: string;
  name: string;
  accumulatedMinutes: number;
}

interface TimeEntry {
  id: number;
}

export function CardDetail() {
  const { boardId, cardId } = useParams();
  const navigate = useNavigate();

  const [card, setCard] = useState<TrelloCardWithTime | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<Mode>("idle");
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [activeEntryId, setActiveEntryId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const trelloToken = getTrelloToken();
  const userId = getUserId();

  useEffect(() => {
    if (!trelloToken || !userId) {
      navigate("/", { replace: true });
      return;
    }

    apiFetch<TrelloCardWithTime>(`/api/boards/${boardId}/cards/${cardId}`, { trelloToken })
      .then(setCard)
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar la tarjeta");
      })
      .finally(() => setLoading(false));
    // Solo al montar / si cambia la tarjeta — no queremos re-pedir en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId, cardId]);

  async function handleStart() {
    if (!trelloToken || !userId || !cardId) return;
    try {
      const entry = await apiFetch<TimeEntry>("/api/timer/start", {
        method: "POST",
        trelloToken,
        body: JSON.stringify({ cardId, userId }),
      });
      setActiveEntryId(entry.id);
      setStartedAt(new Date());
      setMode("tracking");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar el cronómetro");
    }
  }

  async function handleStop() {
    if (!trelloToken || !activeEntryId) return;
    setSaving(true);
    try {
      const updated = await apiFetch<{ accumulatedMinutes: number }>("/api/timer/stop", {
        method: "POST",
        trelloToken,
        body: JSON.stringify({ entryId: activeEntryId }),
      });
      setCard((prev) => (prev ? { ...prev, accumulatedMinutes: updated.accumulatedMinutes } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo detener el cronómetro");
    } finally {
      setSaving(false);
      setMode("idle");
      setStartedAt(null);
      setActiveEntryId(null);
    }
  }

  async function handleManualSubmit(minutes: number, justificacion: string) {
    if (!trelloToken || !userId || !cardId) return;
    setSaving(true);
    try {
      const updated = await apiFetch<{ accumulatedMinutes: number }>("/api/time/manual", {
        method: "POST",
        trelloToken,
        body: JSON.stringify({ cardId, userId, minutes, justificacion }),
      });
      setCard((prev) => (prev ? { ...prev, accumulatedMinutes: updated.accumulatedMinutes } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la actualización manual");
    } finally {
      setSaving(false);
      setMode("idle");
    }
  }

  if (mode === "tracking" && startedAt && card) {
    return <TimerModal cardName={card.name} startedAt={startedAt} onStop={handleStop} />;
  }

  if (loading) {
    return <p className="p-8 text-gray-600">Cargando tarjeta...</p>;
  }

  if (error && !card) {
    return <p className="p-8 text-red-600">{error}</p>;
  }

  return (
    <div className="mx-auto max-w-lg p-8">
      {boardId && (
        <Link to={`/boards/${boardId}`} className="mb-4 inline-block text-sm text-gray-500 underline">
          ← Volver a tarjetas
        </Link>
      )}
      <h1 className="mb-2 text-2xl font-semibold">{card?.name ?? `Tarjeta ${cardId}`}</h1>
      <p className="mb-6 text-gray-600">
        Tiempo acumulado hasta ahora: <strong>{card?.accumulatedMinutes ?? 0} min</strong>
      </p>

      {error && <p className="mb-4 text-red-600">{error}</p>}

      {mode === "idle" && (
        <div className="flex gap-3">
          <button
            onClick={handleStart}
            disabled={saving}
            className="rounded bg-green-600 px-5 py-3 text-white hover:bg-green-500 disabled:opacity-60"
          >
            Contabilizar
          </button>
          <button
            onClick={() => setMode("manual")}
            disabled={saving}
            className="rounded bg-gray-700 px-5 py-3 text-white hover:bg-gray-600 disabled:opacity-60"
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
