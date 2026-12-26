import { prisma } from "../../db/prisma.js";
import type { Prisma, ReportPerson } from "../../generated/prisma/client.js";
import { openConnection } from "../connections.js";
import { isTimerExpired } from "../timeService.js";
import { saveItem } from "../workItems.js";
import { addDays, localDate, startOfDay, toDateString, type Week } from "./weeks.js";

// Cálculo de la semana de una persona. Los tiempos son los que registró la app, en minutos:
// no se redondean ni se mueven de día.

const MINUTE_MS = 60_000;

export interface DayProject {
  date: string;
  project: string;
  minutes: number;
}

export interface WeeklyReport {
  person: ReportPerson;
  week: Week;
  totalMinutes: number;
  rows: DayProject[]; // por fecha y proyecto; son las filas de la hoja
  projects: { name: string; minutes: number }[]; // de mayor a menor
  days: { date: string; projects: string[]; minutes: number }[];
  openTimers: { task: string; board: string; startedAt: Date }[]; // no se incluyen
  // Lo que impide generar el reporte.
  unassigned: { board: string; epic: string | null; minutes: number }[];
  negative: { date: string; project: string; minutes: number; entries: NegativeEntry[] }[];
}

interface NegativeEntry {
  task: string;
  minutes: number;
  reason: string | null;
}

export const isBlocked = ({ unassigned, negative }: WeeklyReport) => unassigned.length > 0 || negative.length > 0;

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const withTask = {
  workItem: { include: { board: true } },
  user: { include: { connections: true } },
} satisfies Prisma.TimeEntryInclude;
type Entry = Prisma.TimeEntryGetPayload<{ include: typeof withTask }>;

// Los minutos de un registro en cada día. Un cronómetro que cruza la medianoche se reparte
// entre los dos días, y la suma es siempre la duración guardada. No puede cruzar dos: se
// cierra a las 12 horas.
export function splitByDay(entry: Pick<Entry, "startedAt" | "stoppedAt" | "workDate" | "createdAt" | "durationMinutes">) {
  const { startedAt, stoppedAt, workDate, createdAt, durationMinutes } = entry;
  if (!startedAt || !stoppedAt) {
    return [{ date: workDate ? toDateString(workDate) : localDate(createdAt), minutes: durationMinutes }];
  }
  const date = localDate(startedAt);
  const next = addDays(date, 1);
  const untilMidnight = Math.round((startOfDay(next).getTime() - startedAt.getTime()) / MINUTE_MS);
  const first = Math.min(durationMinutes, untilMidnight);
  return [
    { date, minutes: first },
    { date: next, minutes: durationMinutes - first },
  ].filter(({ minutes }) => minutes !== 0);
}

// Con qué épica y tablero se busca el nombre oficial.
export const projectKey = (boardId: number, epicId: string | null) => `${boardId}:${epicId ?? ""}`;

// Las actividades de Jira guardadas antes de que la app llevara la épica: se consulta con la
// cuenta de quien registró el tiempo.
async function fillMissingEpics(entries: Entry[]): Promise<void> {
  const missing = new Map<number, Entry>();
  for (const entry of entries) {
    const { provider, epicId, id } = entry.workItem;
    if (provider === "jira" && epicId === null) missing.set(id, entry);
  }
  for (const { workItem, user } of missing.values()) {
    const { api, token } = await openConnection(user.connections, workItem.provider);
    const external = await api.getItem(workItem, token);
    const { epicId, epicName } = await saveItem(workItem.board, external, external.columnName);
    for (const entry of entries) if (entry.workItemId === workItem.id) Object.assign(entry.workItem, { epicId, epicName });
  }
}

export async function getWeeklyReport(person: ReportPerson, week: Week): Promise<WeeklyReport> {
  const start = startOfDay(week.from);
  const end = startOfDay(addDays(week.to, 1));
  const owner = { user: { personId: person.id } };

  const [found, open, assignments] = await Promise.all([
    prisma.timeEntry.findMany({
      where: {
        ...owner,
        durationMinutes: { not: 0 },
        OR: [
          { tipo: "contabilizado", startedAt: { lt: end }, stoppedAt: { gte: start } },
          { tipo: "actualizacion", workDate: { gte: new Date(week.from), lte: new Date(week.to) } },
          // La versión anterior de la app no guardaba workDate.
          { tipo: "actualizacion", workDate: null, createdAt: { gte: start, lt: end } },
        ],
      },
      include: withTask,
      orderBy: { id: "asc" },
    }),
    prisma.timeEntry.findMany({
      where: { ...owner, tipo: "contabilizado", stoppedAt: null, startedAt: { lt: end } },
      include: withTask,
    }),
    prisma.reportProject.findMany(),
  ]);
  await fillMissingEpics(found);

  const names = new Map(assignments.map((a) => [projectKey(a.boardId, a.epicId), a.reportName]));
  const unassigned = new Map<string, WeeklyReport["unassigned"][number]>();
  const cells = new Map<string, DayProject & { entries: NegativeEntry[] }>();
  for (const entry of found) {
    const { workItem } = entry;
    const key = projectKey(workItem.boardId, workItem.epicId);
    const project = names.get(key);
    for (const { date, minutes } of splitByDay(entry)) {
      if (date < week.from || date > week.to) continue;
      if (project === undefined) {
        const pending = unassigned.get(key) ?? { board: workItem.board.name, epic: workItem.epicName, minutes: 0 };
        pending.minutes += minutes;
        unassigned.set(key, pending);
      } else if (project !== null) {
        const cellKey = `${date} ${project}`;
        const cell = cells.get(cellKey) ?? { date, project, minutes: 0, entries: [] };
        cell.minutes += minutes;
        cell.entries.push({ task: workItem.name, minutes, reason: entry.justificacion });
        cells.set(cellKey, cell);
      }
    }
  }

  const all = [...cells.values()].sort((a, b) => compare(a.date, b.date) || compare(a.project, b.project));
  const rows = all.filter(({ minutes }) => minutes > 0).map(({ date, project, minutes }) => ({ date, project, minutes }));
  const byProject = new Map<string, number>();
  const byDay = new Map<string, WeeklyReport["days"][number]>();
  for (const { date, project, minutes } of rows) {
    byProject.set(project, (byProject.get(project) ?? 0) + minutes);
    const day = byDay.get(date) ?? { date, projects: [], minutes: 0 };
    day.projects.push(project);
    day.minutes += minutes;
    byDay.set(date, day);
  }

  return {
    person,
    week,
    totalMinutes: rows.reduce((sum, { minutes }) => sum + minutes, 0),
    rows,
    projects: [...byProject]
      .map(([name, minutes]) => ({ name, minutes }))
      .sort((a, b) => b.minutes - a.minutes || compare(a.name, b.name)),
    days: [...byDay.values()],
    // Los que pasaron las 12 horas van a cerrarse sin sumar tiempo: no hay nada que avisar.
    openTimers: open
      .filter(({ startedAt }) => startedAt && !isTimerExpired(startedAt))
      .map(({ workItem, startedAt }) => ({ task: workItem.name, board: workItem.board.name, startedAt: startedAt! })),
    unassigned: [...unassigned.values()],
    negative: all.filter(({ minutes }) => minutes < 0),
  };
}
