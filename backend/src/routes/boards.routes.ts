import { Router } from "express";
import { getOpenBoards } from "../services/trelloClient.js";
import { HttpError } from "../middleware/errorHandler.js";

export const boardsRouter = Router();

// Requiere el token de Trello del usuario en el header x-trello-token.
// TODO (siguiente iteración): reemplazar esto por una sesión real en vez de
// pasar el token en cada request.
boardsRouter.get("/", async (req, res, next) => {
  try {
    const token = req.header("x-trello-token");
    if (!token) throw new HttpError(401, "Falta el header x-trello-token");

    const boards = await getOpenBoards(token);
    res.json(boards);
  } catch (err) {
    next(err);
  }
});
