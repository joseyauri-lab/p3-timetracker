import { Router, type Response } from "express";
import { prisma } from "../db/prisma.js";
import { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../httpError.js";
import { requireSession, type AuthLocals } from "../middleware/session.js";
import {
  assertJustificacionValida,
  calculateDurationMinutes,
  isTimerExpired,
  parseWorkDate,
} from "../services/timeService.js";
import { closeExpiredTimer, getItemTimers, getMyTimers, recordInProvider } from "../services/timerLifecycle.js";
import { getTotals, requireItemAccess } from "../services/workItems.js";

export const timerRouter = Router();
timerRouter.use(requireSession);

// GET /api/timer/active — los cronómetros en curso de la persona, en cualquier tablero,
// para la barra que se ve en todas las pantallas. Sale de la copia local.
timerRouter.get("/timer/active", async (_req, res: Response<unknown, AuthLocals>) => {
  res.json(await getMyTimers(res.locals.user.id));
});

// POST /api/timer/start — arranca el cronómetro de la persona en una tarjeta. Cada una
// tiene el suyo, aunque otras estén contabilizando la misma.
// La duración real se calcula siempre como (ahora - started_at), nunca contando
// ticks del cliente — así una pestaña cerrada por accidente no pierde la sesión.
timerRouter.post("/timer/start", async (req, res: Response<unknown, AuthLocals>) => {
  const { user } = res.locals;
  const { item } = await requireItemAccess(req.body?.cardId, user.connections);

  // Si la persona ya tiene uno vigente en esta tarjeta (dos pestañas, doble clic), se
  // devuelve ese en vez de crear uno duplicado.
  const resume = async () => {
    const { mine } = await getItemTimers(item.id, user.id);
    return mine && { id: mine.entryId, startedAt: mine.startedAt, resumed: true };
  };
  const existing = await resume();
  if (existing) return void res.json(existing);

  try {
    const { id, startedAt } = await prisma.timeEntry.create({
      data: {
        workItemId: item.id,
        userId: user.id,
        tipo: "contabilizado",
        startedAt: new Date(),
        durationMinutes: 0,
      },
    });
    res.status(201).json({ id, startedAt, resumed: false });
  } catch (err) {
    // Dos órdenes llegaron a la vez y la otra ganó: el índice único de la base no
    // deja abrir dos cronómetros, así que se retoma el que quedó.
    const lost = err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
    const winner = lost ? await resume() : null;
    if (!winner) throw err;
    res.json(winner);
  }
});

// POST /api/timer/stop — detiene el cronómetro, calcula la duración final, la guarda en
// el registro (el acumulado es la suma de los registros, así que sube) y deja constancia
// en el proveedor. No le pregunta nada al proveedor antes: si está caído, igual se puede
// detener.
timerRouter.post("/timer/stop", async (req, res: Response<unknown, AuthLocals>) => {
  const { user } = res.locals;
  const entryId: unknown = req.body?.entryId;
  if (!Number.isInteger(entryId)) throw new HttpError(400, "bad_request");

  const entry = await prisma.timeEntry.findUnique({ where: { id: entryId as number } });
  if (!entry) throw new HttpError(404, "bad_request");
  if (entry.userId !== user.id) {
    throw new HttpError(403, "not_your_timer");
  }
  if (!entry.startedAt) throw new HttpError(400, "bad_request");

  const respond = async (expired: boolean) => {
    const { durationMinutes } = await prisma.timeEntry.findUniqueOrThrow({ where: { id: entry.id } });
    res.json({ durationMinutes, ...(await getTotals(entry.workItemId, user.id)), expired });
  };

  // Pasó el tope de horas: se cierra sin acreditar tiempo, igual que si alguien
  // hubiera consultado la tarjeta (ADR-0004). `expired` le permite a la pantalla
  // explicarlo, también si el cierre automático ocurrió antes de esta orden.
  if (isTimerExpired(entry.startedAt, entry.stoppedAt ?? undefined)) {
    await closeExpiredTimer(entry.id);
    return respond(true);
  }

  const stoppedAt = new Date();
  const durationMinutes = calculateDurationMinutes(entry.startedAt, stoppedAt);

  // La orden puede llegar repetida (doble clic, dos pestañas, reintento de red). El
  // filtro `stoppedAt: null` hace que solo la primera lo cierre; las demás responden
  // lo mismo, sin volver a comentar en el proveedor.
  const { count } = await prisma.timeEntry.updateMany({
    where: { id: entry.id, stoppedAt: null },
    data: { stoppedAt, durationMinutes },
  });
  if (count > 0) {
    const { totalMinutes } = await getTotals(entry.workItemId, user.id);
    await recordInProvider(entry.id, { kind: "timer", durationMinutes, totalMinutes });
  }
  await respond(false);
});

// POST /api/time/manual — a diferencia del cronómetro (que SIEMPRE suma), la corrección
// REEMPLAZA el tiempo de la persona en la tarjeta por el valor que envía ("me olvidé de
// detener el cronómetro ayer"). Nunca toca el de los demás. Lo que se guarda es la
// diferencia (nuevo - anterior), para que el historial sea una sucesión de cambios.
// Justificación obligatoria (ver ADR-0003 y ADR-0010). `workDate` es el día en que se trabajó,
// para los reportes semanales.
timerRouter.post("/time/manual", async (req, res: Response<unknown, AuthLocals>) => {
  const { user } = res.locals;
  const { cardId, myMinutes, justificacion, workDate: workDateInput } = (req.body ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(myMinutes) || (myMinutes as number) < 0) {
    throw new HttpError(400, "invalid_time");
  }
  assertJustificacionValida(justificacion);
  const workDate = parseWorkDate(workDateInput);
  const { item } = await requireItemAccess(cardId, user.connections);

  // La fila de la tarea queda bloqueada hasta terminar: dos correcciones simultáneas
  // calcularían su diferencia sobre el mismo tiempo y se sumarían.
  const { entryId, durationMinutes, totals } = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM work_items WHERE id = ${item.id} FOR UPDATE`;
    const before = await getTotals(item.id, user.id, tx);
    const durationMinutes = (myMinutes as number) - before.myMinutes;
    const { id: entryId } = await tx.timeEntry.create({
      data: { workItemId: item.id, userId: user.id, tipo: "actualizacion", durationMinutes, justificacion, workDate },
    });
    return { entryId, durationMinutes, totals: await getTotals(item.id, user.id, tx) };
  });

  await recordInProvider(entryId, {
    kind: "manual",
    durationMinutes,
    totalMinutes: totals.totalMinutes,
    justificacion,
  });
  res.status(201).json({ durationMinutes, ...totals });
});
