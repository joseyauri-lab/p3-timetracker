// Mismo estándar de visualización que el backend (ver backend/src/services/timeService.ts):
// el tiempo se calcula siempre en minutos, pero se muestra como "00h 00m" —
// el formato que se usa en gestión de proyectos, más legible que un número
// grande de minutos una vez que se pasa de una hora.
export function formatMinutes(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return `${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m`;
}

// Aviso de que otras personas están contabilizando la misma tarjeta.
export function othersLabel(count: number): string {
  return count === 1 ? "Otra persona en curso" : `Otras ${count} personas en curso`;
}
