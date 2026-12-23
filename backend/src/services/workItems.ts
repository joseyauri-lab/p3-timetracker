import { prisma } from "../db/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../middleware/errorHandler.js";
import { getOpenBoards, type TrelloBoard, type TrelloCard } from "./trelloClient.js";

// Copia local de los tableros y tarjetas de Trello (ver ADR-0002). El resto de la
// app usa los ids propios de estas tablas; el id de Trello es `externalId`.

const trelloKey = (externalId: string) => ({
  provider_site_externalId: { provider: "trello" as const, site: "", externalId },
});

export function saveBoard(board: Pick<TrelloBoard, "id" | "name">) {
  const data = { name: board.name, lastSyncedAt: new Date() };
  return prisma.board.upsert({
    where: trelloKey(board.id),
    update: data,
    create: { provider: "trello", site: "", externalId: board.id, ...data },
  });
}

// Una tarjeta necesita la fila de su tablero. Normalmente ya existe, porque se
// guarda al listar los tableros, pero alguien puede entrar directo a una tarjeta
// (enlace guardado, pestaña abierta de antes) con la base todavía vacía.
export async function requireBoard(externalId: string, token: string) {
  const known = await prisma.board.findUnique({ where: trelloKey(externalId) });
  if (known) return known;
  const board = (await getOpenBoards(token)).find((b) => b.id === externalId);
  if (!board) throw new HttpError(403, "No eres miembro de este tablero");
  return saveBoard(board);
}

// `listName` se omite cuando no se conoce, para no borrar el que ya estaba.
export function saveCard(card: TrelloCard, boardId: number, listName?: string | null) {
  const data = { boardId, name: card.name, closed: card.closed, listName, lastSyncedAt: new Date() };
  return prisma.workItem.upsert({
    where: trelloKey(card.id),
    update: data,
    create: { provider: "trello", site: "", externalId: card.id, ...data },
  });
}

// Tiempo acumulado de varias actividades, por id. Las que no tienen registros no
// aparecen en el resultado.
export async function getAccumulatedMinutes(
  workItemIds: number[],
  db: Prisma.TransactionClient = prisma,
): Promise<Map<number, number>> {
  const totals = await db.timeEntry.groupBy({
    by: ["workItemId"],
    where: { workItemId: { in: workItemIds } },
    _sum: { durationMinutes: true },
  });
  return new Map(totals.map((t) => [t.workItemId, t._sum.durationMinutes ?? 0]));
}

export async function getAccumulated(workItemId: number, db?: Prisma.TransactionClient): Promise<number> {
  return (await getAccumulatedMinutes([workItemId], db)).get(workItemId) ?? 0;
}
