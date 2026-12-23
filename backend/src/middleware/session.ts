import type { NextFunction, Request, Response } from "express";
import type { Connection, User } from "../generated/prisma/client.js";
import { findSessionUser } from "../services/sessionService.js";
import { HttpError } from "../httpError.js";

export interface AuthLocals {
  user: User & { connections: Connection[] };
}

// Deja en res.locals quién hace la request, si trae una sesión vigente. Las rutas
// deben usar SIEMPRE res.locals.user, nunca un userId del body: eso lo puede
// escribir cualquiera (ver ADR-0008).
export async function loadSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = await findSessionUser(req, res);
  if (user) res.locals.user = user;
  next();
}

export function requireSession(_req: Request, res: Response, next: NextFunction): void {
  if (!res.locals.user) throw new HttpError(401, "Tu sesión terminó. Vuelve a conectarte.");
  next();
}
