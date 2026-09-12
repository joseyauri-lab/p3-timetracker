import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import {
  assertJustificacionValida,
  buildAuditCommentText,
  calculateDurationMinutes,
} from "../services/timeService.js";
import { postAuditComment } from "../services/trelloClient.js";
import { checkActiveTimer } from "../services/timerLifecycle.js";

export const timerRouter = Router();

// POST /api/timer/start — arranca el cronómetro server-side para una tarjeta.
// La duración real se calcula siempre como (ahora - started_at), nunca contando
// ticks del cliente — así una pestaña cerrada por accidente no pierde la sesión.
timerRouter.post("/timer/start", async (req, res, next) => {
  try {
    const { cardId, userId } = req.body as { cardId?: string; userId?: number };
    if (!cardId || !userId) throw new HttpError(400, "Faltan cardId o userId");
    const token = req.header("x-trello-token");
    if (!token) throw new HttpError(401, "Falta el header x-trello-token");

    // Si ya hay un cronómetro vigente para esta tarjeta (dos pestañas, doble
    // clic), se devuelve ese en vez de crear uno duplicado.
    const existing = await checkActiveTimer(cardId, token);
    if (existing) {
      return res.status(200).json({ id: existing.entryId, startedAt: existing.startedAt, resumed: true });
    }

    const entry = await prisma.timeEntry.create({
      data: {
        cardId,
        userId,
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
// y postea el comentario de auditoría en Trello.
// TODO (siguiente iteración): además del comentario, escribir el Custom Field
// numérico con el total (ver ensureTimeCustomField en trelloClient.ts).
timerRouter.post("/timer/stop", async (req, res, next) => {
  try {
    const { entryId } = req.body as { entryId?: number };
    if (!entryId) throw new HttpError(400, "Falta entryId");
    const token = req.header("x-trello-token");
    if (!token) throw new HttpError(401, "Falta el header x-trello-token");

    const entry = await prisma.timeEntry.findUniqueOrThrow({ where: { id: entryId } });
    if (!entry.startedAt) throw new HttpError(400, "Esta entrada no tiene un cronómetro en curso");

    const stoppedAt = new Date();
    const durationMinutes = calculateDurationMinutes(entry.startedAt, stoppedAt);

    const updated = await prisma.timeEntry.update({
      where: { id: entryId },
      data: { stoppedAt, durationMinutes },
    });

    const card = await prisma.cardCache.update({
      where: { id: entry.cardId },
      data: { accumulatedMinutes: { increment: durationMinutes } },
    });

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
      await prisma.timeEntry.update({ where: { id: entryId }, data: { syncedToTrello: true } });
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
timerRouter.post("/time/manual", async (req, res, next) => {
  try {
    const { cardId, userId, totalMinutes, justificacion } = req.body as {
      cardId?: string;
      userId?: number;
      totalMinutes?: number;
      justificacion?: string;
    };
    if (!cardId || !userId || totalMinutes === undefined) {
      throw new HttpError(400, "Faltan cardId, userId o totalMinutes");
    }
    if (!Number.isFinite(totalMinutes) || totalMinutes < 0) {
      throw new HttpError(400, "totalMinutes debe ser un número mayor o igual a 0");
    }
    assertJustificacionValida(justificacion);
    const token = req.header("x-trello-token");
    if (!token) throw new HttpError(401, "Falta el header x-trello-token");

    const cardBefore = await prisma.cardCache.findUniqueOrThrow({ where: { id: cardId } });
    const delta = totalMinutes - cardBefore.accumulatedMinutes;

    const entry = await prisma.timeEntry.create({
      data: {
        cardId,
        userId,
        tipo: "actualizacion",
        durationMinutes: delta,
        justificacion,
      },
    });

    const card = await prisma.cardCache.update({
      where: { id: cardId },
      data: { accumulatedMinutes: totalMinutes }, // reemplazo total, no incremento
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
