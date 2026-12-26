import { prisma } from "../db/prisma.js";
import type { Board, Connection, Prisma, Provider, WorkItem } from "../generated/prisma/client.js";
import { HttpError } from "../httpError.js";
import { openConnection } from "./connections.js";
import type { ExternalBoard, ExternalItem, ExternalRef } from "./providers/types.js";
import { isTimerExpired, workedAt } from "./timeService.js";

// Copia local de los tableros y las tareas del proveedor (ver ADR-0002). La app y su
// API usan los ids propios de estas tablas; el del proveedor es `externalId`.

// Los upsert usan exactamente estos valores en `where` y en `create`: así Prisma los hace en
// una sola orden de Postgres, y dos personas que abren lo mismo por primera vez a la vez no
// chocan.
const externalKey = (provider: Provider, { site, externalId }: ExternalRef) => ({ provider, site, externalId });

export function saveBoard(provider: Provider, board: ExternalBoard): Promise<Board> {
  const key = externalKey(provider, board);
  const data = { name: board.name, lastSyncedAt: new Date() };
  return prisma.board.upsert({
    where: { provider_site_externalId: key },
    update: data,
    create: { ...key, ...data },
  });
}

export function saveItem(board: Board, item: ExternalItem, listName: string | null): Promise<WorkItem> {
  const key = externalKey(board.provider, { site: board.site, externalId: item.externalId });
  const data = {
    boardId: board.id,
    name: item.name,
    closed: item.closed,
    listName,
    lastSyncedAt: new Date(),
    ...(item.epic !== undefined && { epicId: item.epic?.id ?? "", epicName: item.epic?.name ?? null }),
  };
  return prisma.workItem.upsert({
    where: { provider_site_externalId: key },
    update: data,
    create: { ...key, ...data },
  });
}

// Convierte un id que llega de afuera. Un valor raro (por ejemplo un enlace viejo, que
// llevaba el id de Trello) se trata igual que un id que no existe.
const toId = (value: unknown) => (/^\d{1,9}$/.test(String(value)) ? Number(value) : 0);

export async function findBoard(id: unknown): Promise<Board> {
  const board = await prisma.board.findUnique({ where: { id: toId(id) } });
  if (!board) throw new HttpError(404, "board_not_found");
  return board;
}

// Confirma con el proveedor que la persona es miembro del tablero de la tarea, y
// devuelve la tarea actualizada, con su tablero y como la describe el proveedor. No alcanza
// con que pueda leerla: las tarjetas de un tablero público las puede leer cualquiera.
export async function requireItemAccess(
  id: unknown,
  connections: Connection[],
): Promise<{ item: WorkItem; board: Board; external: ExternalItem; accountId: string }> {
  const known = await prisma.workItem.findUnique({ where: { id: toId(id) } });
  if (!known) throw new HttpError(404, "task_not_found");

  const { api, token, accountId } = await openConnection(connections, known.provider);
  const [external, boards] = await Promise.all([api.getItem(known, token), api.getBoards(token)]);
  const externalBoard = boards.find((b) => b.site === known.site && b.externalId === external.boardExternalId);
  if (!externalBoard) throw new HttpError(403, "not_a_member");
  const board = await saveBoard(known.provider, externalBoard);
  const item = await saveItem(board, external, external.columnName);
  return { item, board, external, accountId };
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

// Historial de la persona en una tarea, del más reciente al más antiguo. Solo el suyo:
// quién puede ver las horas de los demás está por decidir (ver ADR-0010).
export async function getMyEntries(workItemId: number, userId: number) {
  const entries = await prisma.timeEntry.findMany({
    where: { workItemId, userId, OR: [{ tipo: "actualizacion" }, { stoppedAt: { not: null } }] },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return entries.map(({ id, startedAt, stoppedAt, workDate, createdAt, durationMinutes, justificacion, synced }) => {
    const expired = startedAt && stoppedAt && isTimerExpired(startedAt, stoppedAt);
    return {
      id,
      kind: !startedAt ? "correction" : expired ? "expired" : "timer",
      date: startedAt ?? workedAt({ workDate, createdAt }),
      minutes: durationMinutes, // en una corrección, la diferencia: puede ser negativa
      reason: justificacion,
      synced,
    };
  });
}
