import { useState } from "react";

interface ManualUpdateFormProps {
  onSubmit: (minutes: number, justificacion: string) => void;
  onCancel: () => void;
}

export function ManualUpdateForm({ onSubmit, onCancel }: ManualUpdateFormProps) {
  const [minutes, setMinutes] = useState("");
  const [justificacion, setJustificacion] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsedMinutes = Number(minutes);

    if (!minutes || Number.isNaN(parsedMinutes)) {
      setError("Ingresa una cantidad de minutos válida.");
      return;
    }
    // La justificación es obligatoria — sin ella no se puede enviar el ajuste.
    if (justificacion.trim().length === 0) {
      setError("La justificación es obligatoria para una actualización manual.");
      return;
    }

    setError(null);
    onSubmit(parsedMinutes, justificacion.trim());
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-lg border p-6">
      <div>
        <label className="mb-1 block text-sm font-medium">Minutos a ajustar</label>
        <input
          type="number"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          className="w-full rounded border px-3 py-2"
          placeholder="Ej: 45"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">
          Justificación <span className="text-red-600">(obligatoria)</span>
        </label>
        <textarea
          value={justificacion}
          onChange={(e) => setJustificacion(e.target.value)}
          className="w-full rounded border px-3 py-2"
          rows={3}
          placeholder="Por qué se necesita este ajuste manual..."
        />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-3">
        <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-500">
          Guardar actualización
        </button>
        <button type="button" onClick={onCancel} className="rounded border px-4 py-2">
          Cancelar
        </button>
      </div>
    </form>
  );
}
