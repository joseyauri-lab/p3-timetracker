import { prisma } from "../db/prisma.js";
import { postAuditComment } from "./trelloClient.js";
import { isTimerExpired, buildTimeoutAuditCommentText } from "./timeService.js";

export interface ActiveTimerInfo {
  entryId: number;
  startedAt: Date;
  isMine: boolean; // false si lo inició otra persona: se muestra, pero no se puede detener
}

// No existe ningún job/cron corriendo en segundo plano en este proyecto (eso
// tendría un costo de infraestructura que no aplica para un portafolio de
// costo cero). En su lugar, la expiración se revisa "de paso" cada vez que
// alguien consulta una tarjeta o la lista de tarjetas de un tablero — que es
// justo el momento en que ya necesitamos saber si hay un cronómetro activo,
// para mostrarlo (resume en el detalle, marca visual en la lista). Si nadie
// vuelve a mirar esa tarjeta, el TimeEntry se queda "abierto" en la base sin
// costo real (no hay ningún proceso vivo), y se cierra en cuanto alguien la
// vuelve a consultar.
//
// Devuelve el cronómetro activo vigente (si hay uno y no venció), o null si
// no hay ninguno abierto o si el que había se acaba de cerrar por vencido.
export async function checkActiveTimer(
  cardId: string,
  userId: number,
  trelloToken: string,
): Promise<ActiveTimerInfo | null> {
  const openEntry = await prisma.timeEntry.findFirst({
    where: { cardId, tipo: "contabilizado", startedAt: { not: null }, stoppedAt: null },
    orderBy: { startedAt: "desc" },
  });

  if (!openEntry || !openEntry.startedAt) return null;

  if (!isTimerExpired(openEntry.startedAt)) {
    return { entryId: openEntry.id, startedAt: openEntry.startedAt, isMine: openEntry.userId === userId };
  }

  await closeExpiredTimer(openEntry.id, cardId, trelloToken);
  return null;
}

// Cierra un cronómetro vencido con duración 0: el acumulado de la tarjeta NO se
// toca, solo queda la marca de auditoría en Trello. Se usa tanto al consultar la
// tarjeta como cuando alguien le da "Detener" pasado el tope (ver ADR-0004).
export async function closeExpiredTimer(
  entryId: number,
  cardId: string,
  trelloToken: string,
): Promise<void> {
  // El filtro `stoppedAt: null` hace que solo una request lo cierre (y comente en
  // Trello) si varias lo encuentran vencido a la vez.
  const closed = await prisma.timeEntry.updateMany({
    where: { id: entryId, stoppedAt: null },
    data: { stoppedAt: new Date(), durationMinutes: 0 },
  });
  if (closed.count === 0) return;

  try {
    const card = await prisma.cardCache.findUniqueOrThrow({ where: { id: cardId } });
    await postAuditComment(cardId, buildTimeoutAuditCommentText(card.accumulatedMinutes), trelloToken);
    await prisma.timeEntry.update({ where: { id: entryId }, data: { syncedToTrello: true } });
  } catch (trelloErr) {
    console.error("No se pudo postear el comentario de auditoría del cierre automático:", trelloErr);
  }
}

// Un tablero puede tener varias tarjetas y, en casos válidos aunque poco
// frecuentes, más de una con el cronómetro corriendo al mismo tiempo (por
// ejemplo dos personas trabajando cosas distintas del mismo tablero). Para
// la pantalla de "Tus tableros" no hace falta saber cuáles tarjetas están
// activas, solo si el tablero tiene AL MENOS una — por eso esto se resuelve
// contra la caché local (no hace falta volver a pedirle las tarjetas a
// Trello tablero por tablero) y de paso aplica el mismo cierre por abandono
// de 12h, para no marcar como "en curso" algo que ya venció.
export async function getBoardIdsWithActiveTimers(
  userId: number,
  trelloToken: string,
): Promise<Set<string>> {
  const openEntries = await prisma.timeEntry.findMany({
    where: { tipo: "contabilizado", startedAt: { not: null }, stoppedAt: null },
    select: { cardId: true },
    distinct: ["cardId"],
  });

  const boardIds = new Set<string>();
  for (const { cardId } of openEntries) {
    const active = await checkActiveTimer(cardId, userId, trelloToken);
    if (!active) continue; // venció y se acaba de cerrar solo

    const card = await prisma.cardCache.findUnique({ where: { id: cardId }, select: { boardId: true } });
    if (card) boardIds.add(card.boardId);
  }
  return boardIds;
}
