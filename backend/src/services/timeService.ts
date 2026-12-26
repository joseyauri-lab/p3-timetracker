import type { Language } from "../generated/prisma/client.js";
import { HttpError } from "../httpError.js";
import type { TimeRecord } from "./providers/types.js";
import { isDate, localDate, toDateString } from "./reports/weeks.js";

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

// Momento que representa a una corrección: cuando se escribió o, si es de otro día, el
// mediodía de ese día, que cae en la misma fecha en casi cualquier zona horaria.
export function workedAt({ workDate, createdAt }: { workDate: Date | null; createdAt: Date }): Date {
  if (!workDate || toDateString(workDate) === localDate(createdAt)) return createdAt;
  return new Date(`${toDateString(workDate)}T12:00:00-07:00`);
}

// El día en que se trabajó el tiempo de una corrección; si no llega, hoy.
export function parseWorkDate(value: unknown): Date {
  const today = localDate(new Date());
  const date = value ?? today;
  if (typeof date !== "string" || !isDate(date) || date > today) throw new HttpError(400, "invalid_work_date");
  return new Date(date);
}

export function assertJustificacionValida(justificacion: unknown): asserts justificacion is string {
  if (typeof justificacion !== "string" || justificacion.trim().length === 0) {
    throw new HttpError(400, "reason_required");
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

// Texto del comentario que queda en la tarjeta de Trello, en el idioma de quien registra
// el tiempo.
//
// En el cierre automático (nadie detuvo el cronómetro en más de TIMER_AUTO_CLOSE_HOURS
// horas) a propósito NO se acredita tiempo: si se sumara la duración real, cualquiera
// podría "olvidar" el cronómetro para sumar horas que no trabajó. El comentario deja
// rastro para que el supervisor pueda preguntar qué pasó; si el olvido fue real, la
// persona corrige sus horas, y eso exige justificación.
interface CommentTexts {
  timer: (added: string, total: string) => string;
  manual: (change: string, total: string, reason: string) => string;
  expired: (total: string) => string;
  worklog: (change: string, reason: string) => string; // en Jira, que ya lleva sus totales
}

const COMMENTS: Record<Language, CommentTexts> = {
  en: {
    timer: (added, total) => `⏱️ Time tracked: ${added} — Total: ${total}`,
    manual: (change, total, reason) => `✏️ Time corrected: ${change} — Total: ${total} — Reason: ${reason}`,
    expired: (total) =>
      `⚠️ Timer closed automatically after running for more than ${TIMER_AUTO_CLOSE_HOURS}h. ` +
      `No time was added (the total is still ${total}). ` +
      `If the time was worked, add it with "Correct my time" and give the reason.`,
    worklog: (change, reason) => `Time corrected: ${change}. Reason: ${reason}`,
  },
  fr: {
    timer: (added, total) => `⏱️ Temps enregistré : ${added} — Total : ${total}`,
    manual: (change, total, reason) => `✏️ Temps corrigé : ${change} — Total : ${total} — Motif : ${reason}`,
    expired: (total) =>
      `⚠️ Chronomètre fermé automatiquement après plus de ${TIMER_AUTO_CLOSE_HOURS} h. ` +
      `Aucun temps n’a été ajouté (le total reste de ${total}). ` +
      `Si ce temps a bien été travaillé, ajoutez-le avec « Corriger mon temps » en indiquant le motif.`,
    worklog: (change, reason) => `Temps corrigé : ${change}. Motif : ${reason}`,
  },
  es: {
    timer: (added, total) => `⏱️ Tiempo registrado: ${added} — Total: ${total}`,
    manual: (change, total, reason) => `✏️ Tiempo corregido: ${change} — Total: ${total} — Motivo: ${reason}`,
    expired: (total) =>
      `⚠️ Cronómetro cerrado automáticamente tras más de ${TIMER_AUTO_CLOSE_HOURS} h en marcha. ` +
      `No se sumó tiempo (el total sigue en ${total}). ` +
      `Si ese tiempo sí se trabajó, agrégalo con "Corregir mi tiempo" indicando el motivo.`,
    worklog: (change, reason) => `Tiempo corregido: ${change}. Motivo: ${reason}`,
  },
};

export function buildAuditCommentText(record: TimeRecord, language: Language): string {
  const texts = COMMENTS[language];
  const total = formatHoursMinutes(record.totalMinutes);
  switch (record.kind) {
    case "timer":
      return texts.timer(formatSignedHoursMinutes(record.durationMinutes), total);
    case "manual":
      return texts.manual(formatSignedHoursMinutes(record.durationMinutes), total, record.justificacion);
    case "expired":
      return texts.expired(total);
  }
}

// Comentario del registro de trabajo en Jira que refleja una corrección.
export function buildWorklogComment(deltaMinutes: number, reason: string, language: Language): string {
  return COMMENTS[language].worklog(formatSignedHoursMinutes(deltaMinutes), reason);
}
