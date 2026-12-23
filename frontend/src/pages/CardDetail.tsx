import { Link, useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { TimerModal } from "../components/TimerModal";
import { ManualUpdateForm } from "../components/ManualUpdateForm";
import { apiFetch } from "../lib/api";
import { getTrelloToken } from "../lib/session";
import { formatMinutes } from "../lib/format";

type Mode = "idle" | "tracking" | "manual";

interface ActiveTimerInfo {
  entryId: number;
  startedAt: string;
  isMine: boolean;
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
  const [expiredNotice, setExpiredNotice] = useState(false);

  const trelloToken = getTrelloToken();

  useEffect(() => {
    if (!trelloToken) {
      navigate("/", { replace: true });
      return;
    }

    apiFetch<TrelloCardWithTime>(`/api/boards/${boardId}/cards/${cardId}`, { trelloToken })
      .then((data) => {
        setCard(data);
        // Resume real: si el backend nos dice que ya hay un cronómetro
        // vigente para esta tarjeta (no venció el tope de horas), volvemos
        // directo a la pantalla de conteo en vez de mostrar los botones.
        if (data.activeTimer?.isMine) {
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
    if (!trelloToken || !cardId) return;
    setExpiredNotice(false);
    setSaving(true); // evita que un doble clic inicie dos cronómetros
    setError(null);
    try {
      const entry = await apiFetch<TimeEntry>("/api/timer/start", {
        method: "POST",
        trelloToken,
        body: JSON.stringify({ cardId }),
      });
      setActiveEntryId(entry.id);
      setStartedAt(new Date(entry.startedAt));
      setMode("tracking");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar el cronómetro");
    } finally {
      setSaving(false);
    }
  }

  async function handleStop() {
    if (!trelloToken || !activeEntryId) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await apiFetch<{ accumulatedMinutes: number; expired?: boolean }>("/api/timer/stop", {
        method: "POST",
        trelloToken,
        body: JSON.stringify({ entryId: activeEntryId }),
      });
      setCard((prev) => (prev ? { ...prev, accumulatedMinutes: updated.accumulatedMinutes } : prev));
      setExpiredNotice(updated.expired === true);
      setMode("idle");
      setStartedAt(null);
      setActiveEntryId(null);
    } catch (err) {
      // Se sigue en la pantalla de conteo: el cronómetro continúa abierto en el
      // servidor y se puede volver a intentar.
      setError(err instanceof Error ? err.message : "No se pudo detener el cronómetro");
    } finally {
      setSaving(false);
    }
  }

  // La actualización manual reemplaza el acumulado total (no lo suma) — ver
  // docs/como-funciona-registro-de-tiempo.md.
  async function handleManualSubmit(nuevoTotalMinutos: number, justificacion: string) {
    if (!trelloToken || !cardId) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await apiFetch<{ accumulatedMinutes: number }>("/api/time/manual", {
        method: "POST",
        trelloToken,
        body: JSON.stringify({ cardId, totalMinutes: nuevoTotalMinutos, justificacion }),
      });
      setCard((prev) => (prev ? { ...prev, accumulatedMinutes: updated.accumulatedMinutes } : prev));
      setExpiredNotice(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la actualización manual");
    } finally {
      setSaving(false);
      setMode("idle");
    }
  }

  if (mode === "tracking" && startedAt && card) {
    return (
      <TimerModal
        cardName={card.name}
        startedAt={startedAt}
        onStop={handleStop}
        stopping={saving}
        error={error}
        boardId={boardId}
      />
    );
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

      {expiredNotice && (
        <p className="mb-4 rounded-lg bg-warm-tint p-3 text-sm text-warm-dark">
          El cronómetro llevaba más de 12 horas abierto y se cerró sin sumar tiempo. Si trabajaste ese
          tiempo, regístralo con "Actualizar" indicando el motivo.
        </p>
      )}

      {card?.activeTimer && !card.activeTimer.isMine && (
        <p className="mb-4 rounded-lg bg-warm-tint p-3 text-sm text-warm-dark">
          Otra persona está contabilizando tiempo en esta tarjeta. Podrás iniciar el tuyo cuando termine.
        </p>
      )}

      {mode === "idle" && (
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleStart}
            disabled={saving || (card?.activeTimer != null && !card.activeTimer.isMine)}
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
