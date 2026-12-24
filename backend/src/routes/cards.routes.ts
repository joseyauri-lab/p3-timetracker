import { Router, type Response } from "express";
import { HttpError } from "../httpError.js";
import { requireSession, type AuthLocals } from "../middleware/session.js";
import { openConnection } from "../services/connections.js";
import { getActiveTimers, getItemTimers } from "../services/timerLifecycle.js";
import { findBoard, getTotals, getTotalsByItem, requireItemAccess, saveItem } from "../services/workItems.js";

export const cardsRouter = Router();
cardsRouter.use(requireSession);

// GET /api/boards/:boardId/cards — tarjetas abiertas (no archivadas) del tablero, con el
// tiempo acumulado y los cronómetros en curso de cada una, y las columnas del tablero
// para que el frontend pueda agruparlas.
cardsRouter.get("/:boardId/cards", async (req, res: Response<unknown, AuthLocals>) => {
  const { user } = res.locals;
  const board = await findBoard(req.params.boardId);
  const { api, token } = openConnection(user.connections, board.provider);

  const [boards, columns, items] = await Promise.all([
    api.getBoards(token),
    api.getColumns(board.externalId, token),
    api.getOpenItems(board.externalId, token),
  ]);
  if (!boards.some((b) => b.externalId === board.externalId)) {
    throw new HttpError(403, "No eres miembro de este tablero");
  }

  const columnNames = new Map(columns.map((column) => [column.id, column.name]));
  const saved = await Promise.all(
    items.map((item) => saveItem(board, item, columnNames.get(item.columnId) ?? null)),
  );
  const ids = saved.map((item) => item.id);
  // Primero los cronómetros: revisarlos cierra los vencidos (ver timerLifecycle.ts).
  const timers = await getActiveTimers(ids, user.id);
  const totals = await getTotalsByItem(ids, user.id);

  res.json({
    columns,
    cards: saved.map((item, i) => ({
      id: item.id,
      name: item.name,
      columnId: items[i]!.columnId,
      ...(totals.get(item.id) ?? { myMinutes: 0, totalMinutes: 0 }),
      timers: timers.get(item.id) ?? { mine: null, others: 0 },
    })),
  });
});

// GET /api/boards/:boardId/cards/:cardId — detalle de una tarjeta puntual, usado por la
// pantalla de Contabilizar/Actualizar. El tablero sale del proveedor y no de la URL,
// que podría no corresponder.
cardsRouter.get("/:boardId/cards/:cardId", async (req, res: Response<unknown, AuthLocals>) => {
  const { user } = res.locals;
  const item = await requireItemAccess(req.params.cardId, user.connections);
  const timers = await getItemTimers(item.id, user.id);
  res.json({ id: item.id, name: item.name, ...(await getTotals(item.id, user.id)), timers });
});
