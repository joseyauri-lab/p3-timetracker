import { Router, type Response } from "express";
import { getOpenCards, getCard, getOpenLists } from "../services/trelloClient.js";
import { requireUser, type AuthLocals } from "../middleware/requireUser.js";
import { checkActiveTimer, getActiveTimers } from "../services/timerLifecycle.js";
import { getAccumulated, getAccumulatedMinutes, requireBoard, saveCard } from "../services/workItems.js";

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
    const board = await requireBoard(boardId, token);
    const items = await Promise.all(
      cards.map((card) => saveCard(card, board.id, listNameById.get(card.idList) ?? null)),
    );
    const itemIdByCard = new Map(items.map((item) => [item.externalId, item.id]));
    const itemIds = items.map((item) => item.id);

    // De paso, revisa si alguna tarjeta tiene un cronómetro abierto — y si
    // lleva más de TIMER_AUTO_CLOSE_HOURS corriendo, lo cierra solo (ver
    // timerLifecycle.ts). El resultado sirve para la marca visual "En curso".
    const activeTimers = await getActiveTimers(itemIds, user.id, token);
    const accumulated = await getAccumulatedMinutes(itemIds);

    res.json({
      lists, // ya vienen en el orden real de columnas del tablero (izquierda a derecha)
      cards: cards.map((card) => ({
        ...card,
        listName: listNameById.get(card.idList) ?? "Sin columna",
        accumulatedMinutes: accumulated.get(itemIdByCard.get(card.id)!) ?? 0,
        activeTimer: activeTimers.get(itemIdByCard.get(card.id)!) ?? null,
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

    const { cardId } = req.params;
    const card = await getCard(cardId, token);

    // El tablero sale de Trello y no de la URL, que podría no corresponder.
    const board = await requireBoard(card.idBoard, token);
    const item = await saveCard(card, board.id);

    const activeTimer = await checkActiveTimer(item.id, user.id, token);

    res.json({ ...card, accumulatedMinutes: await getAccumulated(item.id), activeTimer });
  } catch (err) {
    next(err);
  }
});
