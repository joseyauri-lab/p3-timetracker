import { Router, type Response } from "express";
import { requireSession, type AuthLocals } from "../middleware/session.js";
import { openConnection } from "../services/connections.js";
import { getBoardIdsWithMyTimers } from "../services/timerLifecycle.js";
import { saveBoard } from "../services/workItems.js";

export const boardsRouter = Router();
boardsRouter.use(requireSession);

// GET /api/boards — los tableros abiertos de las cuentas conectadas de la persona. De
// paso guarda cada uno en la copia local, que es de donde salen sus ids.
boardsRouter.get("/", async (_req, res: Response<unknown, AuthLocals>) => {
  const { user } = res.locals;

  const perConnection = await Promise.all(
    user.connections.map(async ({ provider }) => {
      const { api, token } = openConnection(user.connections, provider);
      const boards = await api.getBoards(token);
      return Promise.all(
        boards.map(async (board) => ({
          id: (await saveBoard(provider, board)).id,
          name: board.name,
          groupName: board.groupName,
        })),
      );
    }),
  );
  const boards = perConnection.flat();
  const active = await getBoardIdsWithMyTimers(boards.map((board) => board.id), user.id);
  res.json(boards.map((board) => ({ ...board, hasMyTimer: active.has(board.id) })));
});
