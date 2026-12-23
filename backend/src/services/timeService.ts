import type { TimeEntryType } from "../generated/prisma/client.js";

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

export function assertJustificacionValida(justificacion: string | undefined): asserts justificacion is string {
  if (!justificacion || justificacion.trim().length === 0) {
    throw new Error("La justificación es obligatoria para una actualización manual de tiempo.");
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

export function buildAuditCommentText(params: {
  tipo: TimeEntryType;
  durationMinutes: number;
  accumulatedMinutes: number;
  justificacion?: string;
}): string {
  const { tipo, durationMinutes, accumulatedMinutes, justificacion } = params;
  const delta = formatSignedHoursMinutes(durationMinutes);
  const acumulado = formatHoursMinutes(accumulatedMinutes);

  if (tipo === "contabilizado") {
    return `⏱️ Contabilizado: ${delta} — Acumulado: ${acumulado}`;
  }
  return `✏️ Actualización manual: ${delta} — Acumulado: ${acumulado} — Justificación: ${justificacion}`;
}

// Comentario que se postea cuando la app cierra un cronómetro por su cuenta
// (nadie le dio "Detener" en más de TIMER_AUTO_CLOSE_HOURS horas). A propósito
// NO se le acredita tiempo a la tarjeta — si se sumara la duración real, cualquiera
// podría "olvidar" el cronómetro para sumar horas que no trabajó. El comentario
// deja rastro para que el supervisor pueda preguntar qué pasó; si el olvido fue
// real, el usuario corrige el total a mano con "Actualizar" (que sí exige justificación).
export function buildTimeoutAuditCommentText(accumulatedMinutes: number): string {
  const acumulado = formatHoursMinutes(accumulatedMinutes);
  return (
    `⚠️ Cronómetro cerrado automáticamente — llevaba más de ${TIMER_AUTO_CLOSE_HOURS}h corriendo sin detenerse. ` +
    `No se acreditó tiempo por este cierre (Acumulado sigue en: ${acumulado}). ` +
    `Si el tiempo sí se trabajó, corregir con "Actualizar" indicando el motivo.`
  );
}
