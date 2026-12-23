import { Router, type Response } from "express";
import { getOpenBoards, getOrganizations } from "../services/trelloClient.js";
import { requireUser, type AuthLocals } from "../middleware/requireUser.js";
import { prisma } from "../db/prisma.js";
import { getBoardIdsWithActiveTimers } from "../services/timerLifecycle.js";

export const boardsRouter = Router();
boardsRouter.use(requireUser);

// Requiere el token de Trello del usuario en el header x-trello-token.
// TODO (siguiente iteración): reemplazar esto por una sesión real en vez de
// pasar el token en cada request.
boardsRouter.get("/", async (_req, res: Response<unknown, AuthLocals>, next) => {
  try {
    const { user, trelloToken: token } = res.locals;

    const [boards, organizations] = await Promise.all([
      getOpenBoards(token),
      getOrganizations(token),
    ]);
    const orgNameById = new Map(organizations.map((org) => [org.id, org.displayName || org.name]));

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

    // Qué tableros tienen al menos una tarjeta con el cronómetro corriendo —
    // se resuelve contra la caché local, sin volver a pedirle las tarjetas a
    // Trello (ver timerLifecycle.ts).
    const activeBoardIds = await getBoardIdsWithActiveTimers(user.id, token);

    // El frontend agrupa por workspace y ordena alfabéticamente — le mandamos
    // el nombre ya resuelto para que no tenga que hacer un segundo join.
    res.json(
      boards.map((board) => ({
        ...board,
        organizationName: board.idOrganization ? (orgNameById.get(board.idOrganization) ?? null) : null,
        hasActiveTimer: activeBoardIds.has(board.id),
      })),
    );
  } catch (err) {
    next(err);
  }
});
