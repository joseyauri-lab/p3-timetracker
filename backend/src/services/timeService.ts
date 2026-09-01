import type { TimeEntryType } from "../types.js";

export function calculateDurationMinutes(startedAt: Date, stoppedAt: Date): number {
  const ms = stoppedAt.getTime() - startedAt.getTime();
  return Math.max(0, Math.round(ms / 60000));
}

export function assertJustificacionValida(justificacion: string | undefined): asserts justificacion is string {
  if (!justificacion || justificacion.trim().length === 0) {
    throw new Error("La justificación es obligatoria para una actualización manual de tiempo.");
  }
}

export function buildAuditCommentText(params: {
  tipo: TimeEntryType;
  durationMinutes: number;
  justificacion?: string;
}): string {
  const { tipo, durationMinutes, justificacion } = params;
  if (tipo === "contabilizado") {
    return `⏱️ Contabilizado: +${durationMinutes} min`;
  }
  return `✏️ Actualización manual: ${durationMinutes >= 0 ? "+" : ""}${durationMinutes} min — Justificación: ${justificacion}`;
}
