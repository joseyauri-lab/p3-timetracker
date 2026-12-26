import { env } from "../../config/env.js";
import { prisma } from "../../db/prisma.js";
import type { ReportPerson } from "../../generated/prisma/client.js";
import { HttpError } from "../../httpError.js";
import type { AuthLocals } from "../../middleware/session.js";

// Quién puede generar qué (ver ADR-0014): cada persona, solo sus horas; un administrador, las
// de cualquiera. Se compara el id de la cuenta, que confirma el proveedor al entrar, y no el
// correo ni el nombre, que en Trello los escribe cada uno.
type SessionUser = AuthLocals["user"];

export const accountCodes = (user: SessionUser) =>
  user.connections.map(({ provider, externalAccountId }) => `${provider}:${externalAccountId}`);

export const isReportAdmin = (user: SessionUser) =>
  accountCodes(user).some((code) => env.reportAdminAccounts.includes(code));

export function requireReportAdmin(user: SessionUser): void {
  if (!isReportAdmin(user)) throw new HttpError(403, "report_admin_only");
}

// Las personas cuyo reporte puede generar.
export function getReportablePeople(user: SessionUser): Promise<ReportPerson[]> {
  const where = isReportAdmin(user) ? {} : { id: user.personId ?? 0 };
  return prisma.reportPerson.findMany({ where, orderBy: { fileName: "asc" } });
}

export async function requireReportPerson(user: SessionUser, personId: unknown): Promise<ReportPerson> {
  const person = (await getReportablePeople(user)).find(({ id }) => id === Number(personId));
  if (!person) throw new HttpError(403, "report_not_enabled");
  return person;
}
