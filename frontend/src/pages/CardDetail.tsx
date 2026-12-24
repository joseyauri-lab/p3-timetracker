import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { TimerModal } from "../components/TimerModal";
import { ManualUpdateForm } from "../components/ManualUpdateForm";
import { apiFetch } from "../lib/api";
import { formatMinutes } from "../lib/format";

type Mode = "idle" | "tracking" | "manual";

interface Totals {
  myMinutes: number;
  totalMinutes: number; // entre todas las personas
}

interface Card extends Totals {
  id: number;
  name: string;
  timers: { mine: { entryId: number; startedAt: string } | null; others: number };
}

interface TimeEntry {
  id: number;
  startedAt: string;
}

export function CardDetail() {
  const { boardId, cardId } = useParams();

  const [card, setCard] = useState<Card | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<Mode>("idle");
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [activeEntryId, setActiveEntryId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [expiredNotice, setExpiredNotice] = useState(false);

  useEffect(() => {
    apiFetch<Card>(`/api/boards/${boardId}/cards/${cardId}`)
      .then((data) => {
        setCard(data);
        // Resume real: si el backend nos dice que la persona ya tiene un
        // cronómetro vigente en esta tarjeta (no venció el tope de horas), volvemos
        // directo a la pantalla de conteo en vez de mostrar los botones.
        if (data.timers.mine) {
          setActiveEntryId(data.timers.mine.entryId);
          setStartedAt(new Date(data.timers.mine.startedAt));
          setMode("tracking");
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar la tarjeta");
      })
      .finally(() => setLoading(false));
  }, [boardId, cardId]);

  function showTotals({ myMinutes, totalMinutes }: Totals) {
    setCard((prev) => prev && { ...prev, myMinutes, totalMinutes });
  }

  async function handleStart() {
    if (!card) return;
    setExpiredNotice(false);
    setSaving(true); // evita que un doble clic inicie dos cronómetros
    setError(null);
    try {
      const entry = await apiFetch<TimeEntry>("/api/timer/start", {
        method: "POST",
        body: JSON.stringify({ cardId: card.id }),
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
    if (!activeEntryId) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await apiFetch<Totals & { expired: boolean }>("/api/timer/stop", {
        method: "POST",
        body: JSON.stringify({ entryId: activeEntryId }),
      });
      showTotals(updated);
      setExpiredNotice(updated.expired);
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

  // La actualización manual reemplaza el tiempo propio (no lo suma, ni toca el de los
  // demás) — ver docs/como-funciona-registro-de-tiempo.md.
  async function handleManualSubmit(myMinutes: number, justificacion: string) {
    if (!card) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await apiFetch<Totals>("/api/time/manual", {
        method: "POST",
        body: JSON.stringify({ cardId: card.id, myMinutes, justificacion }),
      });
      showTotals(updated);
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
      <p className="text-ink-soft">
        Tu tiempo: <strong className="font-mono text-ink">{formatMinutes(card?.myMinutes ?? 0)}</strong>
      </p>
      <p className="mb-6 text-sm text-ink-soft">
        Entre todos: <span className="font-mono">{formatMinutes(card?.totalMinutes ?? 0)}</span>
      </p>

      {error && <p className="mb-4 text-red-600">{error}</p>}

      {expiredNotice && (
        <p className="mb-4 rounded-lg bg-warm-tint p-3 text-sm text-warm-dark">
          El cronómetro llevaba más de 12 horas abierto y se cerró sin sumar tiempo. Si trabajaste ese
          tiempo, regístralo con "Actualizar" indicando el motivo.
        </p>
      )}

      {card != null && card.timers.others > 0 && (
        <p className="mb-4 rounded-lg bg-warm-tint p-3 text-sm text-warm-dark">
          {card.timers.others === 1
            ? "Otra persona está contabilizando esta tarjeta."
            : `Otras ${card.timers.others} personas están contabilizando esta tarjeta.`}{" "}
          Puedes contabilizar tu tiempo a la vez.
        </p>
      )}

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
          currentMinutes={Math.max(0, card?.myMinutes ?? 0)}
          onSubmit={handleManualSubmit}
          onCancel={() => setMode("idle")}
        />
      )}
    </div>
  );
}
