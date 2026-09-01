import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { assertJustificacionValida, calculateDurationMinutes } from "../services/timeService.js";

export const timerRouter = Router();

// POST /api/timer/start — arranca el cronómetro server-side para una tarjeta.
// La duración real se calcula siempre como (ahora - started_at), nunca contando
// ticks del cliente — así una pestaña cerrada por accidente no pierde la sesión.
timerRouter.post("/timer/start", async (req, res, next) => {
  try {
    const { cardId, userId } = req.body as { cardId?: string; userId?: number };
    if (!cardId || !userId) throw new HttpError(400, "Faltan cardId o userId");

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

// POST /api/timer/stop — detiene el cronómetro y calcula la duración final.
// TODO (siguiente iteración): tras guardar en la BD local, sincronizar con
// Trello (Custom Field + comentario de auditoría — ver services/trelloClient.ts).
timerRouter.post("/timer/stop", async (req, res, next) => {
  try {
    const { entryId } = req.body as { entryId?: number };
    if (!entryId) throw new HttpError(400, "Falta entryId");

    const entry = await prisma.timeEntry.findUniqueOrThrow({ where: { id: entryId } });
    if (!entry.startedAt) throw new HttpError(400, "Esta entrada no tiene un cronómetro en curso");

    const stoppedAt = new Date();
    const durationMinutes = calculateDurationMinutes(entry.startedAt, stoppedAt);

    const updated = await prisma.timeEntry.update({
      where: { id: entryId },
      data: { stoppedAt, durationMinutes },
    });

    await prisma.cardCache.update({
      where: { id: entry.cardId },
      data: { accumulatedMinutes: { increment: durationMinutes } },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// POST /api/time/manual — ajuste manual con justificación obligatoria.
timerRouter.post("/time/manual", async (req, res, next) => {
  try {
    const { cardId, userId, minutes, justificacion } = req.body as {
      cardId?: string;
      userId?: number;
      minutes?: number;
      justificacion?: string;
    };
    if (!cardId || !userId || minutes === undefined) {
      throw new HttpError(400, "Faltan cardId, userId o minutes");
    }
    assertJustificacionValida(justificacion);

    const entry = await prisma.timeEntry.create({
      data: {
        cardId,
        userId,
        tipo: "actualizacion",
        durationMinutes: minutes,
        justificacion,
      },
    });

    await prisma.cardCache.update({
      where: { id: cardId },
      data: { accumulatedMinutes: { increment: minutes } },
    });

    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});
