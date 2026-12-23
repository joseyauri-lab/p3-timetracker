import type { NextFunction, Request, Response } from "express";
import { authenticate, type AuthenticatedUser } from "../services/userService.js";
import { HttpError } from "./errorHandler.js";

export interface AuthLocals {
  user: AuthenticatedUser;
  trelloToken: string;
}

// Exige un token de Trello válido y deja en res.locals quién es su dueño. Las
// rutas deben usar SIEMPRE res.locals.user para saber quién hace la acción,
// nunca un userId del body: eso lo puede escribir cualquiera (ver ADR-0008).
export async function requireUser(
  req: Request,
  res: Response<unknown, AuthLocals>,
  next: NextFunction,
): Promise<void> {
  const token = req.header("x-trello-token");
  if (!token) throw new HttpError(401, "Falta el header x-trello-token");
  res.locals.user = await authenticate(token);
  res.locals.trelloToken = token;
  next();
}
