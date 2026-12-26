import { prisma } from "../../db/prisma.js";
import { Prisma, type Connection } from "../../generated/prisma/client.js";
import { HttpError } from "../../httpError.js";
import { openConnection } from "../connections.js";
import { projectKey } from "./weekly.js";

// Lo que configura un administrador: a nombre de quién va cada cuenta, y con qué nombre
// oficial sale cada tablero o épica.

// Los nombres de las cuentas de Jira no se guardan (ver ADR-0013): se piden con la conexión
// de quien administra. Si no se puede, la pantalla muestra el id.
async function getJiraNames(accountIds: string[], viewer: Connection[]): Promise<Map<string, string>> {
  try {
    const { api, token } = await openConnection(viewer, "jira");
    return (await api.getNames?.(accountIds, token)) ?? new Map();
  } catch (err) {
    console.error("No se pudieron leer los nombres de Jira:", err instanceof Error ? err.message : err);
    return new Map();
  }
}

export async function getReportSettings(viewer: Connection[]) {
  const [people, users, used, assignments] = await Promise.all([
    prisma.reportPerson.findMany({ orderBy: { fileName: "asc" } }),
    prisma.user.findMany({ include: { connections: true }, orderBy: { id: "asc" } }),
    // Solo donde hay tiempo de alguien habilitado.
    prisma.workItem.findMany({
      where: { timeEntries: { some: { durationMinutes: { not: 0 }, user: { personId: { not: null } } } } },
      select: { boardId: true, epicId: true, epicName: true, board: { select: { name: true, provider: true } } },
      distinct: ["boardId", "epicId"],
      orderBy: [{ board: { name: "asc" } }, { epicName: "asc" }],
    }),
    prisma.reportProject.findMany(),
  ]);

  const jiraIds = users.flatMap(({ connections }) =>
    connections.filter(({ provider }) => provider === "jira").map(({ externalAccountId }) => externalAccountId),
  );
  const jiraNames = await getJiraNames(jiraIds, viewer);
  const assigned = new Map(assignments.map((a) => [projectKey(a.boardId, a.epicId), a.reportName]));

  return {
    people: people.map(({ id, fileName, fullName }) => ({ id, fileName, fullName })),
    accounts: users.flatMap(({ id, displayName, personId, connections }) =>
      connections.map(({ provider, username, externalAccountId }) => ({
        userId: id,
        provider,
        name:
          provider === "trello" ? `${displayName} @${username}` : (jiraNames.get(externalAccountId) ?? externalAccountId),
        personId,
      })),
    ),
    projects: used.map(({ boardId, epicId, epicName, board }) => {
      const reportName = assigned.get(projectKey(boardId, epicId));
      return {
        boardId,
        epicId: epicId ?? "",
        board: board.name,
        epic: epicName,
        provider: board.provider,
        status: reportName === undefined ? "pending" : reportName === null ? "excluded" : "included",
        reportName: reportName ?? "",
      };
    }),
  };
}

const clean = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");

function parsePerson(input: { fileName?: unknown; fullName?: unknown }) {
  const fileName = clean(input.fileName);
  const fullName = clean(input.fullName);
  // Va en nombres de archivo: letras, números, espacios, puntos y guiones bajos.
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._]{0,39}$/u.test(fileName) || !fullName || fullName.length > 80) {
    throw new HttpError(400, "report_name_invalid");
  }
  return { fileName, fullName };
}

async function rejectTaken<T>(save: Promise<T>): Promise<T> {
  try {
    return await save;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === "P2002") throw new HttpError(409, "report_name_taken");
      if (err.code === "P2025" || err.code === "P2003") throw new HttpError(404, "bad_request");
    }
    throw err;
  }
}

export const createPerson = (input: object) => rejectTaken(prisma.reportPerson.create({ data: parsePerson(input) }));

export const updatePerson = (id: number, input: object) =>
  rejectTaken(prisma.reportPerson.update({ where: { id }, data: parsePerson(input) }));

export async function assignAccount(userId: number, personId: unknown): Promise<void> {
  if (personId !== null && !Number.isInteger(personId)) throw new HttpError(400, "bad_request");
  await rejectTaken(prisma.user.update({ where: { id: userId }, data: { personId: personId as number | null } }));
}

export async function assignProject(input: Record<string, unknown>): Promise<void> {
  const { boardId, epicId, included } = input;
  if (!Number.isInteger(boardId) || typeof epicId !== "string" || typeof included !== "boolean") {
    throw new HttpError(400, "bad_request");
  }
  const reportName = included ? clean(input.reportName) : null;
  if (reportName !== null && (!reportName || reportName.length > 120 || reportName.startsWith("="))) {
    throw new HttpError(400, "report_name_invalid");
  }
  const key = { boardId: boardId as number, epicId };
  await rejectTaken(
    prisma.reportProject.upsert({
      where: { boardId_epicId: key },
      update: { reportName },
      create: { ...key, reportName },
    }),
  );
}
