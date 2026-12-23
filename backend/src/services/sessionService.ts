import crypto from "node:crypto";
import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { prisma } from "../db/prisma.js";

// Sesiones guardadas en el servidor (ver ADR-0010). El navegador solo tiene una
// cookie con un valor al azar, que el JavaScript de la página no puede leer.
const COOKIE = "p3tt_session";
const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30; // sin usar la app; cada día de uso vuelve a contar

const newExpiry = () => new Date(Date.now() + SESSION_DAYS * DAY_MS);
const hash = (id: string) => crypto.createHash("sha256").update(id).digest("hex");

const cookieOptions = {
  httpOnly: true,
  // Los navegadores no guardan cookies "secure" en http, que es como corre en desarrollo.
  secure: env.frontendUrl.startsWith("https://"),
  // Solo la mandan las páginas de la propia app: otro sitio no puede hacer que el
  // navegador de alguien registre tiempo sin que lo sepa (CSRF).
  sameSite: "strict",
  path: "/",
} as const;

function setCookie(res: Response, id: string, expires: Date) {
  res.cookie(COOKIE, id, { ...cookieOptions, expires });
}

function readCookie(req: Request): string | undefined {
  return req.headers.cookie?.match(/(?:^|;\s*)p3tt_session=([\w-]{43})(?:;|$)/)?.[1];
}

export async function startSession(req: Request, res: Response, userId: number): Promise<void> {
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await endSession(req, res); // la que hubiera en este navegador, quizás de otra persona

  const id = crypto.randomBytes(32).toString("base64url");
  const expiresAt = newExpiry();
  await prisma.session.create({ data: { idHash: hash(id), userId, expiresAt } });
  setCookie(res, id, expiresAt);
}

// La persona de esta sesión, con sus cuentas conectadas, o null si no hay sesión vigente.
export async function findSessionUser(req: Request, res: Response) {
  const id = readCookie(req);
  if (!id) return null;
  const session = await prisma.session.findUnique({
    where: { idHash: hash(id) },
    include: { user: { include: { connections: true } } },
  });
  if (!session || session.expiresAt <= new Date()) return null;

  // Como mucho una vez al día, para no escribir en la base en cada request.
  if (session.expiresAt.getTime() - Date.now() < (SESSION_DAYS - 1) * DAY_MS) {
    const expiresAt = newExpiry();
    await prisma.session.updateMany({ where: { idHash: session.idHash }, data: { expiresAt } });
    setCookie(res, id, expiresAt);
  }
  return session.user;
}

export async function endSession(req: Request, res: Response): Promise<void> {
  const id = readCookie(req);
  if (id) await prisma.session.deleteMany({ where: { idHash: hash(id) } });
  res.clearCookie(COOKIE, cookieOptions);
}
