import { Link, useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { TimerModal } from "../components/TimerModal";
import { ManualUpdateForm } from "../components/ManualUpdateForm";
import { apiFetch } from "../lib/api";
import { getTrelloToken, getUserId } from "../lib/session";
import { formatMinutes } from "../lib/format";

type Mode = "idle" | "tracking" | "manual";

interface ActiveTimerInfo {
  entryId: number;
  startedAt: string;
}

interface TrelloCardWithTime {
  id: string;
  name: string;
  accumulatedMinutes: number;
  activeTimer: ActiveTimerInfo | null;
}

interface TimeEntry {
  id: number;
  startedAt: string;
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
      .then((data) => {
        setCard(data);
        // Resume real: si el backend nos dice que ya hay un cronómetro
        // vigente para esta tarjeta (no venció el tope de horas), volvemos
        // directo a la pantalla de conteo en vez de mostrar los botones.
        if (data.activeTimer) {
          setActiveEntryId(data.activeTimer.entryId);
          setStartedAt(new Date(data.activeTimer.startedAt));
          setMode("tracking");
        }
      })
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
      setStartedAt(new Date(entry.startedAt));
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

  // La actualización manual reemplaza el acumulado total (no lo suma) — ver
  // docs/como-funciona-registro-de-tiempo.md.
  async function handleManualSubmit(nuevoTotalMinutos: number, justificacion: string) {
    if (!trelloToken || !userId || !cardId) return;
    setSaving(true);
    try {
      const updated = await apiFetch<{ accumulatedMinutes: number }>("/api/time/manual", {
        method: "POST",
        trelloToken,
        body: JSON.stringify({ cardId, userId, totalMinutes: nuevoTotalMinutos, justificacion }),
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
    return <TimerModal cardName={card.name} startedAt={startedAt} onStop={handleStop} boardId={boardId} />;
  }

  if (loading) {
    return <p className="p-4 text-ink-soft sm:p-8">Cargando tarjeta...</p>;
  }

  if (error && !card) {
    return <p className="p-4 text-red-600 sm:p-8">{error}</p>;
  }

  return (
    <div className="mx-auto max-w-lg p-4 sm:p-8">
      {boardId && (
        <Link
          to={`/boards/${boardId}`}
          className="mb-4 inline-block text-sm text-ink-soft underline hover:text-ink"
        >
          ← Volver a tarjetas
        </Link>
      )}
      <h1 className="mb-2 break-words font-heading text-2xl font-semibold">
        {card?.name ?? `Tarjeta ${cardId}`}
      </h1>
      <p className="mb-6 text-ink-soft">
        Tiempo acumulado hasta ahora: <strong className="font-mono text-ink">{formatMinutes(card?.accumulatedMinutes ?? 0)}</strong>
      </p>

      {error && <p className="mb-4 text-red-600">{error}</p>}

      {mode === "idle" && (
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleStart}
            disabled={saving}
            className="rounded-lg bg-primary px-5 py-3 font-medium text-white transition-colors hover:bg-primary-dark disabled:opacity-60"
          >
            Contabilizar
          </button>
          <button
            onClick={() => setMode("manual")}
            disabled={saving}
            className="rounded-lg border border-secondary bg-secondary-tint px-5 py-3 font-medium text-secondary-dark transition-colors hover:bg-secondary hover:text-white disabled:opacity-60"
          >
            Actualizar
          </button>
        </div>
      )}

      {mode === "manual" && (
        <ManualUpdateForm
          currentAccumulatedMinutes={card?.accumulatedMinutes ?? 0}
          onSubmit={handleManualSubmit}
          onCancel={() => setMode("idle")}
        />
      )}
    </div>
  );
}
