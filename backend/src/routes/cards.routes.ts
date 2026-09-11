import { Router } from "express";
import { getOpenCards, getCard } from "../services/trelloClient.js";
import { HttpError } from "../middleware/errorHandler.js";
import { prisma } from "../db/prisma.js";

export const cardsRouter = Router();

// GET /api/boards/:boardId/cards — tarjetas abiertas (no cerradas/archivadas) del tablero,
// con el acumulado de tiempo local (accumulatedMinutes) fusionado en cada una.
cardsRouter.get("/:boardId/cards", async (req, res, next) => {
  try {
    const token = req.header("x-trello-token");
    if (!token) throw new HttpError(401, "Falta el header x-trello-token");

    const { boardId } = req.params;
    const cards = await getOpenCards(boardId, token);

    // Cachea cada tarjeta vista — necesario para poder acumular tiempo sobre
    // ella más adelante (POST /timer/start|stop, /time/manual).
    await Promise.all(
      cards.map((card) =>
        prisma.cardCache.upsert({
          where: { id: card.id },
          update: { name: card.name, closed: card.closed, lastSyncedAt: new Date() },
          create: {
            id: card.id,
            boardId,
            name: card.name,
            closed: card.closed,
            lastSyncedAt: new Date(),
          },
        }),
      ),
    );

    const cached = await prisma.cardCache.findMany({
      where: { id: { in: cards.map((c) => c.id) } },
    });
    const accumulatedById = new Map(cached.map((c) => [c.id, c.accumulatedMinutes]));

    res.json(
      cards.map((card) => ({
        ...card,
        accumulatedMinutes: accumulatedById.get(card.id) ?? 0,
      })),
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/boards/:boardId/cards/:cardId — detalle de una tarjeta puntual,
// usado por la pantalla de detalle (Contabilizar/Actualizar).
cardsRouter.get("/:boardId/cards/:cardId", async (req, res, next) => {
  try {
    const token = req.header("x-trello-token");
    if (!token) throw new HttpError(401, "Falta el header x-trello-token");

    const { boardId, cardId } = req.params;
    const card = await getCard(cardId, token);

    const cached = await prisma.cardCache.upsert({
      where: { id: card.id },
      update: { name: card.name, closed: card.closed, lastSyncedAt: new Date() },
      create: {
        id: card.id,
        boardId,
        name: card.name,
        closed: card.closed,
        lastSyncedAt: new Date(),
      },
    });

    res.json({ ...card, accumulatedMinutes: cached.accumulatedMinutes });
  } catch (err) {
    next(err);
  }
});
