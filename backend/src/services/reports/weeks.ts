// Fechas de los reportes. Los días van como "AAAA-MM-DD" en hora de Vancouver, que desde
// marzo de 2026 es UTC-7 todo el año. Se usa ese desfase fijo y no la zona
// "America/Vancouver" porque un servidor con datos de zonas horarias viejos volvería a UTC-8
// en invierno, y correría una hora el corte entre días.
const OFFSET = "-07:00";
const OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const toDateString = (date: Date) => date.toISOString().slice(0, 10);
export const localDate = (instant: Date) => toDateString(new Date(instant.getTime() - OFFSET_MS));
export const startOfDay = (date: string) => new Date(`${date}T00:00:00${OFFSET}`);
export const addDays = (date: string, days: number) => toDateString(new Date(Date.parse(date) + days * DAY_MS));

export function isDate(value: string): boolean {
  const time = /^\d{4}-\d\d-\d\d$/.test(value) ? Date.parse(value) : NaN;
  return !Number.isNaN(time) && toDateString(new Date(time)) === value;
}

// Semana ISO: de lunes a domingo, y del año al que pertenece su jueves.
export interface Week {
  year: number;
  week: number;
  from: string; // lunes
  to: string; // domingo
}

export function weekOf(date: string): Week {
  const weekday = (new Date(date).getUTCDay() + 6) % 7; // lunes = 0
  const from = addDays(date, -weekday);
  const thursday = addDays(from, 3);
  const year = Number(thursday.slice(0, 4));
  const week = Math.floor((Date.parse(thursday) - Date.parse(`${year}-01-01`)) / (7 * DAY_MS)) + 1;
  return { year, week, from, to: addDays(from, 6) };
}

// Las semanas que se pueden generar, de la actual a la primera.
export function availableWeeks(startDate: string, now = new Date()): Week[] {
  const weeks: Week[] = [];
  for (let week = weekOf(localDate(now)); week.from >= startDate; week = weekOf(addDays(week.from, -7))) {
    weeks.push(week);
  }
  return weeks;
}
