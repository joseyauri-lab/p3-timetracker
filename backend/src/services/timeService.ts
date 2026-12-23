import { HttpError } from "../httpError.js";
import type { TimeRecord } from "./providers/types.js";

// Tope de horas que un cronómetro puede quedar "abierto" (started_at sin
// stopped_at) antes de considerarse abandonado. No hay ningún proceso
// corriendo en el servidor mientras tanto — un TimeEntry abierto es solo una
// fila con una fecha de inicio, no consume CPU ni memoria — pero si nadie lo
// detiene nunca, el dato deja de ser confiable para reportar (¿de verdad se
// trabajaron 3 días seguidos en una tarjeta?). Este valor decide cuándo la
// app deja de confiar en ese timestamp y lo cierra por su cuenta.
export const TIMER_AUTO_CLOSE_HOURS = 12;

export function isTimerExpired(startedAt: Date, now: Date = new Date()): boolean {
  const elapsedMs = now.getTime() - startedAt.getTime();
  return elapsedMs > TIMER_AUTO_CLOSE_HOURS * 60 * 60 * 1000;
}

export function calculateDurationMinutes(startedAt: Date, stoppedAt: Date): number {
  const ms = stoppedAt.getTime() - startedAt.getTime();
  return Math.max(0, Math.round(ms / 60000));
}

export function assertJustificacionValida(justificacion: unknown): asserts justificacion is string {
  if (typeof justificacion !== "string" || justificacion.trim().length === 0) {
    throw new HttpError(400, "La justificación es obligatoria para una actualización manual de tiempo.");
  }
}

// Formatea minutos totales como "00h 00m" — el estándar de visualización del
// proyecto para cualquier tiempo acumulado (la unidad mínima de cálculo sigue
// siendo el minuto; esto solo cambia cómo se muestra).
export function formatHoursMinutes(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return `${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m`;
}

// Igual que formatHoursMinutes, pero con signo — para deltas que pueden ser
// negativos (una actualización manual puede restar tiempo, ej. una corrección).
export function formatSignedHoursMinutes(deltaMinutes: number): string {
  const sign = deltaMinutes < 0 ? "-" : "+";
  return `${sign}${formatHoursMinutes(Math.abs(deltaMinutes))}`;
}

// Texto del comentario que queda en la tarjeta de Trello.
//
// En el cierre automático (nadie le dio "Detener" en más de TIMER_AUTO_CLOSE_HOURS
// horas) a propósito NO se acredita tiempo: si se sumara la duración real, cualquiera
// podría "olvidar" el cronómetro para sumar horas que no trabajó. El comentario deja
// rastro para que el supervisor pueda preguntar qué pasó; si el olvido fue real, la
// persona corrige sus horas con "Actualizar", que exige justificación.
export function buildAuditCommentText(record: TimeRecord): string {
  const acumulado = formatHoursMinutes(record.totalMinutes);
  switch (record.kind) {
    case "timer":
      return `⏱️ Contabilizado: ${formatSignedHoursMinutes(record.durationMinutes)} — Acumulado: ${acumulado}`;
    case "manual":
      return (
        `✏️ Actualización manual: ${formatSignedHoursMinutes(record.durationMinutes)} — ` +
        `Acumulado: ${acumulado} — Justificación: ${record.justificacion}`
      );
    case "expired":
      return (
        `⚠️ Cronómetro cerrado automáticamente — llevaba más de ${TIMER_AUTO_CLOSE_HOURS}h corriendo sin detenerse. ` +
        `No se acreditó tiempo por este cierre (Acumulado sigue en: ${acumulado}). ` +
        `Si el tiempo sí se trabajó, corregir con "Actualizar" indicando el motivo.`
      );
  }
}
