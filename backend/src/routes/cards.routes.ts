import { Router, type Response } from "express";
import { HttpError } from "../httpError.js";
import { requireSession, type AuthLocals } from "../middleware/session.js";
import { openConnection } from "../services/connections.js";
import { getProvider } from "../services/providers/index.js";
import type { ExternalPerson } from "../services/providers/types.js";
import { getActiveTimers, getItemTimers } from "../services/timerLifecycle.js";
import { syncWorklogs } from "../services/worklogSync.js";
import { findBoard, getMyEntries, getTotals, getTotalsByItem, requireItemAccess, saveItem } from "../services/workItems.js";

export const cardsRouter = Router();
cardsRouter.use(requireSession);

// Quiénes tienen asignada la tarea, señalando a la persona de la sesión.
const toAssignees = (people: ExternalPerson[], myAccountId: string) =>
  people.map(({ externalId, name }) => ({ name, isMe: externalId === myAccountId }));

// GET /api/boards/:boardId/cards — tarjetas abiertas (no archivadas) del tablero, con el
// tiempo acumulado y los cronómetros en curso de cada una, y las columnas del tablero
// para que el frontend pueda agruparlas.
cardsRouter.get("/:boardId/cards", async (req, res: Response<unknown, AuthLocals>) => {
  const { user } = res.locals;
  const board = await findBoard(req.params.boardId);
  const { api, token, accountId } = await openConnection(user.connections, board.provider);

  const [boards, columns, items] = await Promise.all([
    api.getBoards(token),
    api.getColumns(board, token),
    api.getOpenItems(board, token),
  ]);
  if (!boards.some((b) => b.site === board.site && b.externalId === board.externalId)) {
    throw new HttpError(403, "not_a_member");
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
    name: board.name,
    columns,
    cards: saved.map((item, i) => ({
      id: item.id,
      name: item.name,
      key: items[i]!.key ?? null,
      columnId: items[i]!.columnId,
      assignees: toAssignees(items[i]!.assignees, accountId),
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
  const { item, board, external, accountId } = await requireItemAccess(req.params.cardId, user.connections);
  // Lo que no haya llegado a Jira se reintenta ahora, para mostrarlo al día.
  if (getProvider(item.provider).worklogs) await syncWorklogs(item.id, user.id);
  const timers = await getItemTimers(item.id, user.id);
  res.json({
    id: item.id,
    name: item.name,
    key: external.key ?? null,
    board: { id: board.id, name: board.name },
    columnName: item.listName,
    assignees: toAssignees(external.assignees, accountId),
    ...(await getTotals(item.id, user.id)),
    timers,
    entries: await getMyEntries(item.id, user.id),
  });
});
