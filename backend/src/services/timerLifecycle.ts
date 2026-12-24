import { prisma } from "../db/prisma.js";
import { openConnection } from "./connections.js";
import { getProvider } from "./providers/index.js";
import type { TimeRecord } from "./providers/types.js";
import { isTimerExpired } from "./timeService.js";
import { getTotals } from "./workItems.js";
import { syncWorklogs } from "./worklogSync.js";

export interface ActiveTimers {
  mine: { entryId: number; startedAt: Date } | null;
  others: number; // cuántas otras personas están contabilizando en la misma tarea
}

// No existe ningún job/cron corriendo en segundo plano en este proyecto (eso
// tendría un costo de infraestructura que no aplica para un portafolio de
// costo cero). En su lugar, la expiración se revisa "de paso" cada vez que
// alguien consulta una tarjeta o la lista de tarjetas de un tablero — que es
// justo el momento en que ya necesitamos saber si hay un cronómetro activo,
// para mostrarlo (resume en el detalle, marca visual en la lista). Si nadie
// vuelve a mirar esa tarjeta, el TimeEntry se queda "abierto" en la base sin
// costo real (no hay ningún proceso vivo), y se cierra en cuanto alguien la
// vuelve a consultar.
//
// Devuelve los cronómetros vigentes de cada tarea, por id. Cada persona tiene el suyo,
// y varias pueden contabilizar la misma tarea a la vez (ver ADR-0010). Las tareas sin
// ninguno no aparecen en el resultado.
export async function getActiveTimers(workItemIds: number[], userId: number): Promise<Map<number, ActiveTimers>> {
  const openEntries = await prisma.timeEntry.findMany({
    where: { workItemId: { in: workItemIds }, tipo: "contabilizado", stoppedAt: null },
  });

  const active = new Map<number, ActiveTimers>();
  for (const { id, workItemId, startedAt, userId: ownerId } of openEntries) {
    if (!startedAt) continue;
    if (isTimerExpired(startedAt)) {
      await closeExpiredTimer(id);
      continue;
    }
    const timers = active.get(workItemId) ?? { mine: null, others: 0 };
    if (ownerId === userId) timers.mine = { entryId: id, startedAt };
    else timers.others++;
    active.set(workItemId, timers);
  }
  return active;
}

export async function getItemTimers(workItemId: number, userId: number): Promise<ActiveTimers> {
  return (await getActiveTimers([workItemId], userId)).get(workItemId) ?? { mine: null, others: 0 };
}

// Cierra un cronómetro vencido con duración 0: el acumulado NO se toca, solo queda la
// marca de auditoría en el proveedor. Se usa tanto al consultar la tarea como cuando
// alguien le da "Detener" pasado el tope (ver ADR-0004).
export async function closeExpiredTimer(entryId: number): Promise<void> {
  // El filtro `stoppedAt: null` hace que solo una request lo cierre (y comente en el
  // proveedor) si varias lo encuentran vencido a la vez.
  const closed = await prisma.timeEntry.updateMany({
    where: { id: entryId, stoppedAt: null },
    data: { stoppedAt: new Date(), durationMinutes: 0 },
  });
  if (closed.count === 0) return;

  const { workItemId, userId } = await prisma.timeEntry.findUniqueOrThrow({ where: { id: entryId } });
  const { totalMinutes } = await getTotals(workItemId, userId);
  await recordInProvider(entryId, { kind: "expired", totalMinutes });
}

// Deja constancia del registro en Trello o Jira con la cuenta de quien trabajó el
// tiempo, aunque quien provoque el cierre de un cronómetro vencido sea otra persona.
// Nunca falla: el tiempo ya quedó guardado, y si el proveedor está caído el registro
// solo queda con `synced` en false (ver ADR-0002). A Jira se le vuelve a enviar después.
export async function recordInProvider(entryId: number, record: TimeRecord): Promise<void> {
  try {
    const { workItem, user } = await prisma.timeEntry.findUniqueOrThrow({
      where: { id: entryId },
      include: { workItem: true, user: { include: { connections: true } } },
    });
    const provider = getProvider(workItem.provider);
    if (provider.worklogs !== undefined) return await syncWorklogs(workItem.id, user.id);
    const { token } = await openConnection(user.connections, workItem.provider);
    await provider.recordTime(workItem, record, user.language, token);
    await prisma.timeEntry.update({ where: { id: entryId }, data: { synced: true } });
  } catch (err) {
    console.error("No se pudo dejar constancia del tiempo en el proveedor:", err);
  }
}

// Los cronómetros en curso de la persona en todos sus tableros, del más antiguo al más
// reciente.
export async function getMyTimers(userId: number) {
  const open = await prisma.timeEntry.findMany({
    where: { userId, tipo: "contabilizado", stoppedAt: null },
    select: { workItem: { select: { id: true, name: true, boardId: true } } },
    orderBy: { startedAt: "asc" },
  });
  const active = await getActiveTimers(open.map(({ workItem }) => workItem.id), userId);
  return open.flatMap(({ workItem: { id, name, boardId } }) => {
    const mine = active.get(id)?.mine;
    return mine ? [{ ...mine, cardId: id, cardName: name, boardId }] : [];
  });
}
