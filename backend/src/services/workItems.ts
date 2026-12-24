import { prisma } from "../db/prisma.js";
import type { Board, Connection, Prisma, Provider, WorkItem } from "../generated/prisma/client.js";
import { HttpError } from "../httpError.js";
import { openConnection } from "./connections.js";
import type { ExternalBoard, ExternalItem } from "./providers/types.js";

// Copia local de los tableros y las tareas del proveedor (ver ADR-0002). La app y su
// API usan los ids propios de estas tablas; el del proveedor es `externalId`.

const externalKey = (provider: Provider, externalId: string) => ({
  provider_site_externalId: { provider, site: "", externalId },
});

export function saveBoard(provider: Provider, board: ExternalBoard): Promise<Board> {
  const data = { name: board.name, lastSyncedAt: new Date() };
  return prisma.board.upsert({
    where: externalKey(provider, board.externalId),
    update: data,
    create: { provider, externalId: board.externalId, ...data },
  });
}

// `listName` se omite cuando no se conoce, para no borrar el que ya estaba.
export function saveItem(board: Board, item: ExternalItem, listName?: string | null): Promise<WorkItem> {
  const data = { boardId: board.id, name: item.name, closed: item.closed, listName, lastSyncedAt: new Date() };
  return prisma.workItem.upsert({
    where: externalKey(board.provider, item.externalId),
    update: data,
    create: { provider: board.provider, externalId: item.externalId, ...data },
  });
}

// Convierte un id que llega de afuera. Un valor raro (por ejemplo un enlace viejo, que
// llevaba el id de Trello) se trata igual que un id que no existe.
const toId = (value: unknown) => (/^\d{1,9}$/.test(String(value)) ? Number(value) : 0);

export async function findBoard(id: unknown): Promise<Board> {
  const board = await prisma.board.findUnique({ where: { id: toId(id) } });
  if (!board) throw new HttpError(404, "No encontramos este tablero. Vuelve a tus tableros y ábrelo desde ahí.");
  return board;
}

// Confirma con el proveedor que la persona es miembro del tablero de la tarea, y
// devuelve la tarea actualizada. No alcanza con que pueda leerla: las tarjetas de un
// tablero público las puede leer cualquiera.
export async function requireItemAccess(id: unknown, connections: Connection[]): Promise<WorkItem> {
  const known = await prisma.workItem.findUnique({ where: { id: toId(id) } });
  if (!known) throw new HttpError(404, "No encontramos esta tarjeta. Vuelve a tus tableros y ábrela desde ahí.");

  const { api, token } = openConnection(connections, known.provider);
  const [item, boards] = await Promise.all([api.getItem(known.externalId, token), api.getBoards(token)]);
  const board = boards.find((b) => b.externalId === item.boardExternalId);
  if (!board) throw new HttpError(403, "No eres miembro del tablero de esta tarjeta");
  return saveItem(await saveBoard(known.provider, board), item);
}

export interface Totals {
  myMinutes: number;
  totalMinutes: number; // entre todas las personas
}

// Tiempo acumulado de varias tareas, por id. Las que no tienen registros no aparecen.
export async function getTotalsByItem(
  workItemIds: number[],
  userId: number,
  db: Prisma.TransactionClient = prisma,
): Promise<Map<number, Totals>> {
  const sums = await db.timeEntry.groupBy({
    by: ["workItemId", "userId"],
    where: { workItemId: { in: workItemIds } },
    _sum: { durationMinutes: true },
  });
  const totals = new Map<number, Totals>();
  for (const { workItemId, userId: ownerId, _sum } of sums) {
    const minutes = _sum.durationMinutes ?? 0;
    const total = totals.get(workItemId) ?? { myMinutes: 0, totalMinutes: 0 };
    total.totalMinutes += minutes;
    if (ownerId === userId) total.myMinutes += minutes;
    totals.set(workItemId, total);
  }
  return totals;
}

export async function getTotals(
  workItemId: number,
  userId: number,
  db?: Prisma.TransactionClient,
): Promise<Totals> {
  return (await getTotalsByItem([workItemId], userId, db)).get(workItemId) ?? { myMinutes: 0, totalMinutes: 0 };
}
