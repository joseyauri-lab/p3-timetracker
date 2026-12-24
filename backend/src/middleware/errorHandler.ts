import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../httpError.js";
import { isTokenRevoked } from "../services/connections.js";
import { getProvider } from "../services/providers/index.js";
import { ProviderError } from "../services/providers/types.js";
import { endSession } from "../services/sessionService.js";

// Express 5 reenvía automáticamente los errores de handlers async a este middleware,
// no hace falta envolver cada ruta en try/catch.
export async function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): Promise<void> {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  if (err instanceof ProviderError) {
    const { label } = getProvider(err.provider);
    const user = res.locals.user;
    if (err.status === 401 && user && (await isTokenRevoked(user.connections, err.provider))) {
      await endSession(req, res);
      res.status(401).json({ error: `Tu conexión con ${label} venció o la quitaste. Vuelve a conectarte.` });
    } else if (err.isRejection) {
      res.status(403).json({ error: `${label} no te permite acceder a este tablero o tarjeta.` });
    } else {
      res
        .status(503)
        .json({ error: `${label} no está disponible en este momento. Intenta de nuevo en unos minutos.` });
    }
    return;
  }

  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
}
