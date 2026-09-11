import { Router } from "express";
import { getOpenBoards } from "../services/trelloClient.js";
import { HttpError } from "../middleware/errorHandler.js";
import { prisma } from "../db/prisma.js";

export const boardsRouter = Router();

// Requiere el token de Trello del usuario en el header x-trello-token.
// TODO (siguiente iteración): reemplazar esto por una sesión real en vez de
// pasar el token en cada request.
boardsRouter.get("/", async (req, res, next) => {
  try {
    const token = req.header("x-trello-token");
    if (!token) throw new HttpError(401, "Falta el header x-trello-token");

    const boards = await getOpenBoards(token);

    // Cacheamos cada tablero visto en la BD local — es lo que permite que,
    // al entrar a sus tarjetas, ya exista la fila padre para guardar el
    // acumulado de tiempo (ver cards.routes.ts y docs/arquitectura-y-requisitos.md §5).
    await Promise.all(
      boards.map((board) =>
        prisma.boardCache.upsert({
          where: { id: board.id },
          update: { name: board.name, lastSyncedAt: new Date() },
          create: { id: board.id, name: board.name, lastSyncedAt: new Date() },
        }),
      ),
    );

    res.json(boards);
  } catch (err) {
    next(err);
  }
});
