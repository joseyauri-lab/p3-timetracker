import { Router, type Response } from "express";
import { prisma } from "../db/prisma.js";
import { Prisma, type TimeEntry, type WorkItem } from "../generated/prisma/client.js";
import { HttpError } from "../middleware/errorHandler.js";
import { requireUser, type AuthLocals } from "../middleware/requireUser.js";
import {
  assertJustificacionValida,
  buildAuditCommentText,
  calculateDurationMinutes,
  isTimerExpired,
} from "../services/timeService.js";
import { getCard, getOpenBoards, postAuditComment } from "../services/trelloClient.js";
import { checkActiveTimer, closeExpiredTimer } from "../services/timerLifecycle.js";
import { getAccumulated, requireBoard, saveCard } from "../services/workItems.js";

export const timerRouter = Router();
timerRouter.use(requireUser);

// Confirma con Trello que el usuario es miembro del tablero de la tarjeta, y
// devuelve su actividad local. No alcanza con que pueda leerla: las tarjetas
// de un tablero público las puede leer cualquiera.
async function requireCardAccess(cardId: unknown, token: string): Promise<WorkItem> {
  // Solo letras y números: el valor termina dentro de una URL de Trello.
  if (typeof cardId !== "string" || !/^[A-Za-z0-9]+$/.test(cardId)) {
    throw new HttpError(400, "Falta cardId o no es válido");
  }
  const [card, boards] = await Promise.all([getCard(cardId, token), getOpenBoards(token)]);
  if (!boards.some((board) => board.id === card.idBoard)) {
    throw new HttpError(403, "No eres miembro del tablero de esta tarjeta");
  }
  return saveCard(card, (await requireBoard(card.idBoard, token)).id);
}

// Forma en que la API devuelve un registro: con el id de la tarjeta de Trello, no
// con los ids internos.
function toResponse({ workItemId: _workItemId, synced, ...entry }: TimeEntry, item: WorkItem) {
  return { ...entry, cardId: item.externalId, syncedToTrello: synced };
}

// POST /api/timer/start — arranca el cronómetro server-side para una tarjeta.
// La duración real se calcula siempre como (ahora - started_at), nunca contando
// ticks del cliente — así una pestaña cerrada por accidente no pierde la sesión.
timerRouter.post("/timer/start", async (req, res: Response<unknown, AuthLocals>, next) => {
  try {
    const { user, trelloToken: token } = res.locals;
    const item = await requireCardAccess(req.body?.cardId, token);

    // Si ya hay un cronómetro vigente para esta tarjeta (dos pestañas, doble
    // clic), se devuelve ese en vez de crear uno duplicado.
    const resume = async () => {
      const existing = await checkActiveTimer(item.id, user.id, token);
      if (existing && !existing.isMine) {
        throw new HttpError(409, "Otra persona ya está contabilizando tiempo en esta tarjeta");
      }
      return existing && { id: existing.entryId, startedAt: existing.startedAt, resumed: true };
    };
    const existing = await resume();
    if (existing) return res.status(200).json(existing);

    let entry;
    try {
      entry = await prisma.timeEntry.create({
        data: {
          workItemId: item.id,
          userId: user.id,
          tipo: "contabilizado",
          startedAt: new Date(),
          durationMinutes: 0,
        },
      });
    } catch (err) {
      // Dos órdenes llegaron a la vez y la otra ganó: el índice único de la base
      // no deja abrir dos cronómetros, así que se retoma el que quedó.
      const lost = err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
      const winner = lost ? await resume() : null;
      if (!winner) throw err;
      return res.status(200).json(winner);
    }

    res.status(201).json(toResponse(entry, item));
  } catch (err) {
    next(err);
  }
});

// POST /api/timer/stop — detiene el cronómetro, calcula la duración final,
// la guarda en el registro (el acumulado es la suma de los registros, así que sube)
// y postea el comentario de auditoría en Trello. No escribe ningún Custom
// Field en Trello — se evaluó y se descartó, ver docs/adr/0005-descartar-custom-field-de-trello.md.
timerRouter.post("/timer/stop", async (req, res: Response<unknown, AuthLocals>, next) => {
  try {
    const { user, trelloToken: token } = res.locals;
    const entryId: unknown = req.body?.entryId;
    if (!Number.isInteger(entryId)) throw new HttpError(400, "Falta entryId o no es válido");

    const found = await prisma.timeEntry.findUnique({
      where: { id: entryId as number },
      include: { workItem: true },
    });
    if (!found) throw new HttpError(404, "No existe ese registro de tiempo");
    const { workItem: item, ...entry } = found;
    if (entry.userId !== user.id) {
      throw new HttpError(403, "Solo quien inició el cronómetro puede detenerlo");
    }
    if (!entry.startedAt) throw new HttpError(400, "Esta entrada no tiene un cronómetro en curso");

    // Pasó el tope de horas: se cierra sin acreditar tiempo, igual que si alguien
    // hubiera consultado la tarjeta (ADR-0004). `expired` le permite a la pantalla
    // explicarlo, también si el cierre automático ocurrió antes de esta orden.
    if (isTimerExpired(entry.startedAt, entry.stoppedAt ?? undefined)) {
      await closeExpiredTimer(entry.id, token);
      const closed = await prisma.timeEntry.findUniqueOrThrow({ where: { id: entry.id } });
      return res.json({
        ...toResponse(closed, item),
        accumulatedMinutes: await getAccumulated(item.id),
        expired: closed.durationMinutes === 0,
      });
    }

    const stoppedAt = new Date();
    const durationMinutes = calculateDurationMinutes(entry.startedAt, stoppedAt);

    // La orden puede llegar repetida (doble clic, dos pestañas, reintento de
    // red). El filtro `stoppedAt: null` hace que solo la primera lo cierre.
    const { count } = await prisma.timeEntry.updateMany({
      where: { id: entry.id, stoppedAt: null },
      data: { stoppedAt, durationMinutes },
    });
    const updated = await prisma.timeEntry.findUniqueOrThrow({ where: { id: entry.id } });
    const accumulatedMinutes = await getAccumulated(item.id);
    const body = { ...toResponse(updated, item), accumulatedMinutes };

    // Ya estaba detenido: se responde lo mismo que la primera vez, sin volver a
    // comentar en Trello.
    if (count === 0) return res.json(body);

    try {
      await postAuditComment(
        item.externalId,
        buildAuditCommentText({
          tipo: "contabilizado",
          durationMinutes,
          accumulatedMinutes,
        }),
        token,
      );
      await prisma.timeEntry.update({ where: { id: entry.id }, data: { synced: true } });
    } catch (trelloErr) {
      // No hacemos fallar la request si Trello está caído/con rate limit — el
      // registro ya quedó guardado localmente (synced queda en false).
      console.error("No se pudo postear el comentario de auditoría en Trello:", trelloErr);
    }

    res.json(body);
  } catch (err) {
    next(err);
  }
});

// POST /api/time/manual — a diferencia del cronómetro (que SIEMPRE suma), la
// actualización manual REEMPLAZA el acumulado total de la tarjeta por el valor
// que envía el usuario — es una corrección puntual ("me olvidé de detener el
// cronómetro ayer"), no un incremento más. El "durationMinutes" que queda
// guardado en el historial (time_entries) es la diferencia resultante
// (nuevo total - total anterior), para que el historial siga siendo legible
// como una sucesión de deltas, aunque el usuario haya pensado en términos del
// total. Justificación obligatoria en ambos casos (ver timeService.ts).
timerRouter.post("/time/manual", async (req, res: Response<unknown, AuthLocals>, next) => {
  try {
    const { user, trelloToken: token } = res.locals;
    const { totalMinutes, justificacion } = req.body as {
      totalMinutes?: number;
      justificacion?: string;
    };
    if (totalMinutes === undefined) throw new HttpError(400, "Falta totalMinutes");
    if (!Number.isFinite(totalMinutes) || totalMinutes < 0) {
      throw new HttpError(400, "totalMinutes debe ser un número mayor o igual a 0");
    }
    assertJustificacionValida(justificacion);
    const item = await requireCardAccess(req.body.cardId, token);

    // La fila de la actividad queda bloqueada hasta terminar: dos correcciones
    // simultáneas calcularían su diferencia sobre el mismo total y se sumarían.
    const { delta, entry } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM work_items WHERE id = ${item.id} FOR UPDATE`;
      const delta = totalMinutes - (await getAccumulated(item.id, tx));
      const entry = await tx.timeEntry.create({
        data: {
          workItemId: item.id,
          userId: user.id,
          tipo: "actualizacion",
          durationMinutes: delta,
          justificacion,
        },
      });
      return { delta, entry };
    });

    try {
      await postAuditComment(
        item.externalId,
        buildAuditCommentText({
          tipo: "actualizacion",
          durationMinutes: delta,
          accumulatedMinutes: totalMinutes,
          justificacion,
        }),
        token,
      );
      await prisma.timeEntry.update({ where: { id: entry.id }, data: { synced: true } });
    } catch (trelloErr) {
      console.error("No se pudo postear el comentario de auditoría en Trello:", trelloErr);
    }

    res.status(201).json({ ...toResponse(entry, item), accumulatedMinutes: totalMinutes });
  } catch (err) {
    next(err);
  }
});
