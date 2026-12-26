import { prisma } from "../db/prisma.js";
import type { TimeEntry, WorkItem } from "../generated/prisma/client.js";
import { openConnection } from "./connections.js";
import { buildWorklogComment, workedAt } from "./timeService.js";

// Lleva a Jira, como registros de trabajo, el tiempo de una persona en una actividad. A
// diferencia de los comentarios de Trello, tienen duración: si faltan o se repiten, los
// totales de Jira quedan mal. Por eso (ver ADR-0013):
//   - lo que no llegó queda pendiente (`synced` en false) y se reintenta al volver a abrir
//     la actividad o al registrar más tiempo en ella;
//   - se envía en orden y se corta en el primer error, porque una corrección se calcula
//     sobre lo anterior;
//   - cada paso se puede repetir sin duplicar tiempo.

const queues = new Map<string, Promise<void>>();

// Uno a la vez por persona y actividad. Nunca falla: el tiempo ya está guardado en la app.
export function syncWorklogs(workItemId: number, userId: number): Promise<void> {
  const key = `${workItemId}:${userId}`;
  const next = (queues.get(key) ?? Promise.resolve())
    .then(() => sendPending(workItemId, userId))
    .catch((err: unknown) => console.error("No se pudo registrar el tiempo en el proveedor:", err))
    .finally(() => {
      if (queues.get(key) === next) queues.delete(key);
    });
  queues.set(key, next);
  return next;
}

async function sendPending(workItemId: number, userId: number): Promise<void> {
  const pending = await prisma.timeEntry.findMany({
    // Un cronómetro en curso todavía no tiene nada que enviar.
    where: { workItemId, userId, synced: false, OR: [{ tipo: "actualizacion" }, { stoppedAt: { not: null } }] },
    orderBy: { id: "asc" },
  });
  if (pending.length === 0) return;

  const [item, user] = await Promise.all([
    prisma.workItem.findUniqueOrThrow({ where: { id: workItemId } }),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { connections: true } }),
  ]);
  const { api, token } = await openConnection(user.connections, item.provider);
  const { worklogs } = api;
  if (!worklogs) return;

  for (const entry of pending) {
    const { id, durationMinutes, justificacion } = entry;
    const comment = justificacion ? buildWorklogComment(durationMinutes, justificacion, user.language) : "P3-TimeTracker";

    if (durationMinutes > 0) {
      const startedAt = entry.startedAt ?? workedAt(entry);
      // Pudo llegar en un intento anterior cuya respuesta se perdió.
      const worklogId =
        (await worklogs.find(item, id, startedAt, token)) ??
        (await worklogs.create(item, { entryId: id, startedAt, minutes: durationMinutes, comment }, token));
      await prisma.timeEntry.update({ where: { id }, data: { synced: true, worklogId } });
      continue;
    }
    if (durationMinutes < 0) await reduce(entry, item, comment);
    // Sin minutos (un cierre a las 12 horas, por ejemplo) no hay nada que registrar.
    await prisma.timeEntry.update({ where: { id }, data: { synced: true } });
  }

  // Jira no admite tiempo negativo: una corrección hacia abajo recorta los registros que creó
  // la app, empezando por el más reciente, hasta que sumen lo que corresponde. Los que la
  // persona cargó directamente en Jira no se tocan.
  async function reduce(entry: TimeEntry, item: WorkItem, comment: string) {
    const upToHere = { workItemId, userId, id: { lte: entry.id } };
    const { _sum } = await prisma.timeEntry.aggregate({ where: upToHere, _sum: { durationMinutes: true } });
    const sent = await prisma.timeEntry.findMany({
      where: { ...upToHere, worklogId: { not: null } },
      orderBy: { id: "desc" },
    });
    const current: { id: string; minutes: number }[] = [];
    for (const { worklogId } of sent) {
      current.push({ id: worklogId!, minutes: await worklogs!.getMinutes(item, worklogId!, token) });
    }

    let excess = current.reduce((sum, { minutes }) => sum + minutes, 0) - (_sum.durationMinutes ?? 0);
    for (const { id, minutes } of current) {
      if (excess <= 0) break;
      if (minutes === 0) continue;
      const left = Math.max(0, minutes - excess);
      if (left > 0) await worklogs!.setMinutes(item, id, left, comment, token);
      else await worklogs!.remove(item, id, token);
      excess -= minutes - left;
    }
  }
}
