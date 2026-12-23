import { Router, type Response } from "express";
import { prisma } from "../db/prisma.js";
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

export const timerRouter = Router();
timerRouter.use(requireUser);

// Confirma con Trello que el usuario es miembro del tablero de la tarjeta, y
// devuelve el id de la tarjeta. No alcanza con que pueda leerla: las tarjetas
// de un tablero público las puede leer cualquiera.
async function requireCardAccess(cardId: unknown, token: string): Promise<string> {
  // Solo letras y números: el valor termina dentro de una URL de Trello.
  if (typeof cardId !== "string" || !/^[A-Za-z0-9]+$/.test(cardId)) {
    throw new HttpError(400, "Falta cardId o no es válido");
  }
  const [card, boards] = await Promise.all([getCard(cardId, token), getOpenBoards(token)]);
  if (!boards.some((board) => board.id === card.idBoard)) {
    throw new HttpError(403, "No eres miembro del tablero de esta tarjeta");
  }
  return card.id;
}

// POST /api/timer/start — arranca el cronómetro server-side para una tarjeta.
// La duración real se calcula siempre como (ahora - started_at), nunca contando
// ticks del cliente — así una pestaña cerrada por accidente no pierde la sesión.
timerRouter.post("/timer/start", async (req, res: Response<unknown, AuthLocals>, next) => {
  try {
    const { user, trelloToken: token } = res.locals;
    const cardId = await requireCardAccess(req.body?.cardId, token);

    // Si ya hay un cronómetro vigente para esta tarjeta (dos pestañas, doble
    // clic), se devuelve ese en vez de crear uno duplicado.
    const existing = await checkActiveTimer(cardId, user.id, token);
    if (existing && !existing.isMine) {
      throw new HttpError(409, "Otra persona ya está contabilizando tiempo en esta tarjeta");
    }
    if (existing) {
      return res.status(200).json({ id: existing.entryId, startedAt: existing.startedAt, resumed: true });
    }

    const entry = await prisma.timeEntry.create({
      data: {
        cardId,
        userId: user.id,
        tipo: "contabilizado",
        startedAt: new Date(),
        durationMinutes: 0,
      },
    });

    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});

// POST /api/timer/stop — detiene el cronómetro, calcula la duración final,
// SUMA esa duración al acumulado local (el cronómetro siempre es incremental)
// y postea el comentario de auditoría en Trello. No escribe ningún Custom
// Field en Trello — se evaluó y se descartó, ver docs/adr/0005-descartar-custom-field-de-trello.md.
timerRouter.post("/timer/stop", async (req, res: Response<unknown, AuthLocals>, next) => {
  try {
    const { user, trelloToken: token } = res.locals;
    const entryId: unknown = req.body?.entryId;
    if (!Number.isInteger(entryId)) throw new HttpError(400, "Falta entryId o no es válido");

    const entry = await prisma.timeEntry.findUnique({ where: { id: entryId as number } });
    if (!entry) throw new HttpError(404, "No existe ese registro de tiempo");
    if (entry.userId !== user.id) {
      throw new HttpError(403, "Solo quien inició el cronómetro puede detenerlo");
    }
    if (!entry.startedAt) throw new HttpError(400, "Esta entrada no tiene un cronómetro en curso");

    // Pasó el tope de horas: se cierra sin acreditar tiempo, igual que si alguien
    // hubiera consultado la tarjeta (ADR-0004). `expired` le permite a la pantalla
    // explicarlo, también si el cierre automático ocurrió antes de esta orden.
    if (isTimerExpired(entry.startedAt, entry.stoppedAt ?? undefined)) {
      await closeExpiredTimer(entry.id, entry.cardId, token);
      const closed = await prisma.timeEntry.findUniqueOrThrow({
        where: { id: entry.id },
        include: { card: true },
      });
      const { card, ...closedEntry } = closed;
      return res.json({
        ...closedEntry,
        accumulatedMinutes: card.accumulatedMinutes,
        expired: closedEntry.durationMinutes === 0,
      });
    }

    const stoppedAt = new Date();
    const durationMinutes = calculateDurationMinutes(entry.startedAt, stoppedAt);

    // La orden puede llegar repetida (doble clic, dos pestañas, reintento de
    // red). El filtro `stoppedAt: null` hace que solo la primera cierre el
    // cronómetro, y la transacción que cerrar y sumar ocurran juntos o ninguno.
    const { stoppedNow, updated, card } = await prisma.$transaction(async (tx) => {
      const { count } = await tx.timeEntry.updateMany({
        where: { id: entry.id, stoppedAt: null },
        data: { stoppedAt, durationMinutes },
      });
      if (count > 0) {
        await tx.cardCache.update({
          where: { id: entry.cardId },
          data: { accumulatedMinutes: { increment: durationMinutes } },
        });
      }
      return {
        stoppedNow: count > 0,
        updated: await tx.timeEntry.findUniqueOrThrow({ where: { id: entry.id } }),
        card: await tx.cardCache.findUniqueOrThrow({ where: { id: entry.cardId } }),
      };
    });

    // Ya estaba detenido: se responde lo mismo que la primera vez, sin volver a
    // sumar ni a comentar en Trello.
    if (!stoppedNow) {
      return res.json({ ...updated, accumulatedMinutes: card.accumulatedMinutes });
    }

    try {
      await postAuditComment(
        entry.cardId,
        buildAuditCommentText({
          tipo: "contabilizado",
          durationMinutes,
          accumulatedMinutes: card.accumulatedMinutes,
        }),
        token,
      );
      await prisma.timeEntry.update({ where: { id: entry.id }, data: { syncedToTrello: true } });
    } catch (trelloErr) {
      // No hacemos fallar la request si Trello está caído/con rate limit — el
      // registro ya quedó guardado localmente (syncedToTrello queda en false).
      console.error("No se pudo postear el comentario de auditoría en Trello:", trelloErr);
    }

    res.json({ ...updated, accumulatedMinutes: card.accumulatedMinutes });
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
    const cardId = await requireCardAccess(req.body.cardId, token);

    // En una transacción para que el delta del historial siempre corresponda al
    // acumulado que de verdad se reemplazó.
    const { delta, entry, card } = await prisma.$transaction(async (tx) => {
      const cardBefore = await tx.cardCache.findUniqueOrThrow({ where: { id: cardId } });
      const delta = totalMinutes - cardBefore.accumulatedMinutes;
      const entry = await tx.timeEntry.create({
        data: {
          cardId,
          userId: user.id,
          tipo: "actualizacion",
          durationMinutes: delta,
          justificacion,
        },
      });
      const card = await tx.cardCache.update({
        where: { id: cardId },
        data: { accumulatedMinutes: totalMinutes }, // reemplazo total, no incremento
      });
      return { delta, entry, card };
    });

    try {
      await postAuditComment(
        cardId,
        buildAuditCommentText({
          tipo: "actualizacion",
          durationMinutes: delta,
          accumulatedMinutes: card.accumulatedMinutes,
          justificacion,
        }),
        token,
      );
      await prisma.timeEntry.update({ where: { id: entry.id }, data: { syncedToTrello: true } });
    } catch (trelloErr) {
      console.error("No se pudo postear el comentario de auditoría en Trello:", trelloErr);
    }

    res.status(201).json({ ...entry, accumulatedMinutes: card.accumulatedMinutes });
  } catch (err) {
    next(err);
  }
});
