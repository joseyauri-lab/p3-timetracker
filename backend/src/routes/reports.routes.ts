import { Router, type Request, type Response } from "express";
import { env } from "../config/env.js";
import { HttpError } from "../httpError.js";
import { requireSession, type AuthLocals } from "../middleware/session.js";
import {
  accountCodes,
  getReportablePeople,
  isReportAdmin,
  requireReportAdmin,
  requireReportPerson,
} from "../services/reports/access.js";
import { isGoogleReady } from "../services/reports/google.js";
import { buildPdf, publishReport } from "../services/reports/publish.js";
import { assignAccount, assignProject, createPerson, getReportSettings, updatePerson } from "../services/reports/settings.js";
import { getWeeklyReport, isBlocked } from "../services/reports/weekly.js";
import { availableWeeks } from "../services/reports/weeks.js";

type Res = Response<unknown, AuthLocals>;

export const reportsRouter = Router();
reportsRouter.use(requireSession);

// GET /api/reports — lo que la persona puede generar. `accounts` son los códigos de su cuenta,
// que hacen falta para nombrar al primer administrador (docs/reportes.md).
reportsRouter.get("/", async (_req, res: Res) => {
  const { user } = res.locals;
  const people = await getReportablePeople(user);
  res.json({
    admin: isReportAdmin(user),
    accounts: accountCodes(user),
    myPersonId: user.personId,
    people: people.map(({ id, fileName, fullName }) => ({ id, fileName, fullName })),
    weeks: availableWeeks(env.reportStartDate),
    canPublish: isGoogleReady(),
  });
});

// La persona y la semana del pedido, si quien lo hace puede generarlas.
async function parseTarget(input: Record<string, unknown> = {}, res: Res) {
  const person = await requireReportPerson(res.locals.user, input.person);
  const week = availableWeeks(env.reportStartDate).find(
    (w) => w.year === Number(input.year) && w.week === Number(input.week),
  );
  if (!week) throw new HttpError(400, "report_week_unavailable");
  return { person, week };
}

const MAX_NOTES = 3000;

function parseNotes(req: Request): string {
  const notes: unknown = req.body?.notes ?? "";
  if (typeof notes !== "string" || notes.length > MAX_NOTES) throw new HttpError(400, "bad_request");
  return notes.replaceAll("\r\n", "\n").trim();
}

// GET /api/reports/weekly?person=&year=&week= — vista previa y avisos. No escribe en Google.
reportsRouter.get("/weekly", async (req, res: Res) => {
  const { person, week } = await parseTarget(req.query, res);
  const report = await getWeeklyReport(person, week);
  const { totalMinutes, projects, days, openTimers, unassigned, negative } = report;
  res.json({ totalMinutes, projects, days, openTimers, unassigned, negative, blocked: isBlocked(report) });
});

// POST /api/reports/weekly/pdf — el PDF para descargar, sin tocar la hoja ni Drive.
reportsRouter.post("/weekly/pdf", async (req, res: Res) => {
  const { person, week } = await parseTarget(req.body, res);
  const { name, pdf } = await buildPdf(person, week, parseNotes(req));
  res.attachment(name).type("application/pdf").send(pdf);
});

// POST /api/reports/weekly/publish — actualiza la hoja de la persona y sube el PDF.
// `pdfUrl` llega en null si la hoja quedó al día pero el PDF no se pudo subir.
reportsRouter.post("/weekly/publish", async (req, res: Res) => {
  const { person, week } = await parseTarget(req.body, res);
  res.json(await publishReport(person, week, parseNotes(req)));
});

const requireAdmin = (_req: Request, res: Res, next: () => void) => {
  requireReportAdmin(res.locals.user);
  next();
};
reportsRouter.use("/settings", requireAdmin);

reportsRouter.get("/settings", async (_req, res: Res) => {
  res.json(await getReportSettings(res.locals.user.connections));
});

const parseId = (value: unknown) => (/^\d{1,9}$/.test(String(value)) ? Number(value) : 0);

reportsRouter.post("/settings/people", async (req, res: Res) => {
  const { id } = await createPerson(req.body ?? {});
  res.status(201).json({ id });
});

reportsRouter.put("/settings/people/:id", async (req, res: Res) => {
  await updatePerson(parseId(req.params.id), req.body ?? {});
  res.json({ ok: true });
});

// A nombre de quién van las horas de una cuenta (`personId`), o null para dejarla afuera.
reportsRouter.put("/settings/accounts/:userId", async (req, res: Res) => {
  await assignAccount(parseId(req.params.userId), req.body?.personId);
  res.json({ ok: true });
});

reportsRouter.put("/settings/projects", async (req, res: Res) => {
  await assignProject(req.body ?? {});
  res.json({ ok: true });
});
