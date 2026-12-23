import { Router, type Response } from "express";
import { getOpenCards, getCard, getOpenLists } from "../services/trelloClient.js";
import { requireUser, type AuthLocals } from "../middleware/requireUser.js";
import { prisma } from "../db/prisma.js";
import { checkActiveTimer } from "../services/timerLifecycle.js";

export const cardsRouter = Router();
cardsRouter.use(requireUser);

// GET /api/boards/:boardId/cards — tarjetas abiertas (no cerradas/archivadas) del tablero,
// con el acumulado de tiempo local (accumulatedMinutes) fusionado en cada una, y las
// columnas (listas) del tablero para que el frontend pueda agruparlas por columna.
cardsRouter.get("/:boardId/cards", async (req, res: Response<unknown, AuthLocals>, next) => {
  try {
    const { user, trelloToken: token } = res.locals;

    const { boardId } = req.params;
    const [cards, lists] = await Promise.all([
      getOpenCards(boardId, token),
      getOpenLists(boardId, token),
    ]);
    const listNameById = new Map(lists.map((list) => [list.id, list.name]));

    // Cachea cada tarjeta vista — necesario para poder acumular tiempo sobre
    // ella más adelante (POST /timer/start|stop, /time/manual).
    await Promise.all(
      cards.map((card) =>
        prisma.cardCache.upsert({
          where: { id: card.id },
          update: {
            name: card.name,
            closed: card.closed,
            listName: listNameById.get(card.idList) ?? null,
            lastSyncedAt: new Date(),
          },
          create: {
            id: card.id,
            boardId,
            name: card.name,
            closed: card.closed,
            listName: listNameById.get(card.idList) ?? null,
            lastSyncedAt: new Date(),
          },
        }),
      ),
    );

    const cached = await prisma.cardCache.findMany({
      where: { id: { in: cards.map((c) => c.id) } },
    });
    const accumulatedById = new Map(cached.map((c) => [c.id, c.accumulatedMinutes]));

    // De paso, revisa si alguna tarjeta tiene un cronómetro abierto — y si
    // lleva más de TIMER_AUTO_CLOSE_HOURS corriendo, lo cierra solo (ver
    // timerLifecycle.ts). El resultado sirve para la marca visual "En curso".
    const activeTimerEntries = await Promise.all(
      cards.map(async (card) => [card.id, await checkActiveTimer(card.id, user.id, token)] as const),
    );
    const activeTimerById = new Map(activeTimerEntries);

    res.json({
      lists, // ya vienen en el orden real de columnas del tablero (izquierda a derecha)
      cards: cards.map((card) => ({
        ...card,
        listName: listNameById.get(card.idList) ?? "Sin columna",
        accumulatedMinutes: accumulatedById.get(card.id) ?? 0,
        activeTimer: activeTimerById.get(card.id) ?? null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/boards/:boardId/cards/:cardId — detalle de una tarjeta puntual,
// usado por la pantalla de detalle (Contabilizar/Actualizar).
cardsRouter.get("/:boardId/cards/:cardId", async (req, res: Response<unknown, AuthLocals>, next) => {
  try {
    const { user, trelloToken: token } = res.locals;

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

    const activeTimer = await checkActiveTimer(card.id, user.id, token);

    res.json({ ...card, accumulatedMinutes: cached.accumulatedMinutes, activeTimer });
  } catch (err) {
    next(err);
  }
});
