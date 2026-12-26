import type { Messages } from "../i18n/en";
import type { Person } from "./api";

const pad = (n: number) => String(n).padStart(2, "0");

// Mismo estándar de visualización que el backend (ver backend/src/services/timeService.ts):
// el tiempo se calcula siempre en minutos, pero se muestra como "00h 00m" —
// el formato que se usa en gestión de proyectos, más legible que un número
// grande de minutos una vez que se pasa de una hora.
export function formatMinutes(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  return `${pad(Math.floor(safeMinutes / 60))}h ${pad(safeMinutes % 60)}m`;
}

// Con signo, para las correcciones, que pueden restar tiempo.
export function formatSignedMinutes(minutes: number): string {
  return `${minutes < 0 ? "−" : "+"}${formatMinutes(Math.abs(minutes))}`;
}

// Como en el PDF y en la hoja de horas: "h:mm".
export function formatHours(minutes: number): string {
  const total = Math.abs(minutes);
  return `${minutes < 0 ? "−" : ""}${Math.floor(total / 60)}:${pad(total % 60)}`;
}

// El día de hoy en Vancouver, que desde marzo de 2026 es UTC-7 todo el año (ver
// backend/src/services/reports/weeks.ts).
export const today = () => new Date(Date.now() - 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Tiempo transcurrido de un cronómetro. Nunca negativo: entre que el servidor guarda la
// hora de inicio y el primer tic, el reloj del navegador puede ir un poco atrás. Es solo
// lo que se ve; la duración real la calcula el servidor.
export function formatClock(startedAt: string, now: number): string {
  const seconds = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

export function formatPeople(t: Messages, people: Person[]): string {
  return people.map(({ name, isMe }) => (isMe ? t.task.you : name)).join(", ") || t.task.unassigned;
}
