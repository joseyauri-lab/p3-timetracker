import { useState } from "react";

interface ManualUpdateFormProps {
  currentAccumulatedMinutes: number;
  onSubmit: (nuevoTotalMinutos: number, justificacion: string) => void;
  onCancel: () => void;
}

// La actualización manual REEMPLAZA el acumulado total (no lo suma) — por
// eso el formulario arranca precargado con el valor actual, para que el
// usuario lo corrija en vez de tener que recalcularlo de memoria.
export function ManualUpdateForm({
  currentAccumulatedMinutes,
  onSubmit,
  onCancel,
}: ManualUpdateFormProps) {
  const [horas, setHoras] = useState(String(Math.floor(currentAccumulatedMinutes / 60)));
  const [minutos, setMinutos] = useState(String(currentAccumulatedMinutes % 60));
  const [justificacion, setJustificacion] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsedHoras = Number(horas);
    const parsedMinutos = Number(minutos);

    if (horas === "" || minutos === "" || Number.isNaN(parsedHoras) || Number.isNaN(parsedMinutos)) {
      setError("Ingresa horas y minutos válidos.");
      return;
    }
    if (parsedHoras < 0 || parsedMinutos < 0) {
      setError("Las horas y los minutos no pueden ser negativos.");
      return;
    }
    // La justificación es obligatoria — sin ella no se puede enviar el reemplazo.
    if (justificacion.trim().length === 0) {
      setError("La justificación es obligatoria para una actualización manual.");
      return;
    }

    setError(null);
    onSubmit(parsedHoras * 60 + parsedMinutos, justificacion.trim());
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
      <p className="text-sm text-ink-soft">
        Tiempo acumulado actual:{" "}
        <strong className="font-mono text-ink">
          {String(Math.floor(currentAccumulatedMinutes / 60)).padStart(2, "0")}h{" "}
          {String(currentAccumulatedMinutes % 60).padStart(2, "0")}m
        </strong>
      </p>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink">Nuevo tiempo acumulado total</label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            min={0}
            value={horas}
            onChange={(e) => setHoras(e.target.value)}
            className="w-20 rounded-lg border border-border bg-surface px-3 py-2 font-mono focus:border-primary focus:outline-none"
          />
          <span className="text-sm text-ink-soft">h</span>
          <input
            type="number"
            min={0}
            max={59}
            value={minutos}
            onChange={(e) => setMinutos(e.target.value)}
            className="w-20 rounded-lg border border-border bg-surface px-3 py-2 font-mono focus:border-primary focus:outline-none"
          />
          <span className="text-sm text-ink-soft">m</span>
        </div>
        <p className="mt-1 text-xs text-ink-soft">
          Este valor reemplaza el acumulado total de la tarjeta — no se suma al que ya existe.
        </p>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink">
          Justificación <span className="text-warm-dark">(obligatoria)</span>
        </label>
        <textarea
          value={justificacion}
          onChange={(e) => setJustificacion(e.target.value)}
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 focus:border-primary focus:outline-none"
          rows={3}
          placeholder="Por qué se necesita este ajuste manual..."
        />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          className="rounded-lg bg-primary px-4 py-2 font-medium text-white transition-colors hover:bg-primary-dark"
        >
          Guardar actualización
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-border px-4 py-2 text-ink-soft transition-colors hover:bg-surface-2"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
