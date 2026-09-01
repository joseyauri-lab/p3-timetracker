import { Router } from "express";
import { getOpenCards } from "../services/trelloClient.js";
import { HttpError } from "../middleware/errorHandler.js";

export const cardsRouter = Router();

// GET /api/boards/:boardId/cards — tarjetas abiertas (no cerradas/archivadas) del tablero.
cardsRouter.get("/:boardId/cards", async (req, res, next) => {
  try {
    const token = req.header("x-trello-token");
    if (!token) throw new HttpError(401, "Falta el header x-trello-token");

    const cards = await getOpenCards(req.params.boardId, token);
    res.json(cards);
  } catch (err) {
    next(err);
  }
});
