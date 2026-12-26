import { useState, type FormEvent } from "react";
import { useI18n } from "../i18n";
import { ApiError, errorText } from "../lib/api";
import { today } from "../lib/format";

interface CorrectionFormProps {
  currentMinutes: number; // de esta persona
  onSubmit: (myMinutes: number, reason: string, workDate: string) => Promise<void>;
  onCancel: () => void;
}

const inputStyle = "rounded-lg border border-field bg-surface text-ink";
const isWhole = (value: string) => /^\d{1,6}$/.test(value);

// La corrección REEMPLAZA el tiempo propio en la tarea (no lo suma), y nunca toca el de
// otras personas. Arranca con el valor actual, para corregirlo en vez de recalcularlo de
// memoria.
export function CorrectionForm({ currentMinutes, onSubmit, onCancel }: CorrectionFormProps) {
  const { t } = useI18n();
  const [hours, setHours] = useState(String(Math.floor(currentMinutes / 60)));
  const [minutes, setMinutes] = useState(String(currentMinutes % 60));
  const [reason, setReason] = useState("");
  const [workDate, setWorkDate] = useState(today);
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isWhole(hours) || !isWhole(minutes)) return setError(new ApiError("invalid_time"));
    if (!workDate || workDate > today()) return setError(new ApiError("invalid_work_date"));
    if (!reason.trim()) return setError(new ApiError("reason_required"));

    setError(null);
    setSaving(true);
    try {
      await onSubmit(Number(hours) * 60 + Number(minutes), reason.trim(), workDate);
    } catch (err) {
      setError(err); // lo escrito se conserva, para volver a intentar
      setSaving(false);
    }
  }

  const numberField = (label: string, value: string, onChange: (value: string) => void) => (
    <label className="flex items-center gap-2">
      <input
        type="number"
        inputMode="numeric"
        min={0}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`min-h-12 w-22 px-3 font-mono text-lg ${inputStyle}`}
      />
      <span>{label}</span>
    </label>
  );

  return (
    // noValidate: los avisos propios del navegador salen en su idioma, no en el elegido.
    <form
      noValidate
      onSubmit={handleSubmit}
      className="flex flex-col gap-4.5 border-t border-border pt-5.5"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">{t.correction.newTotal}</legend>
        <div className="flex flex-wrap gap-3.5">
          {numberField(t.correction.hours, hours, setHours)}
          {numberField(t.correction.minutes, minutes, setMinutes)}
        </div>
        <p className="text-sm text-ink-soft">{t.correction.replaces}</p>
      </fieldset>
      <label className="flex flex-col items-start gap-2">
        <span className="font-semibold">{t.correction.date}</span>
        <input
          type="date"
          max={today()}
          value={workDate}
          onChange={(e) => setWorkDate(e.target.value)}
          className={`min-h-12 px-3 ${inputStyle}`}
        />
        <span className="text-sm text-ink-soft">{t.correction.dateHint}</span>
      </label>
      <label className="flex flex-col gap-2">
        <span className="font-semibold">{t.correction.reason}</span>
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className={`w-full resize-y px-3 py-2.5 ${inputStyle}`}
        />
      </label>
      {error !== null && (
        <p role="alert" className="text-danger">
          {errorText(t, error)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={saving}
          className="min-h-12 rounded-[10px] bg-primary px-5.5 font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
        >
          {t.correction.save}
        </button>
        <button type="button" onClick={onCancel} className="link min-h-12 px-3">
          {t.correction.cancel}
        </button>
      </div>
    </form>
  );
}
