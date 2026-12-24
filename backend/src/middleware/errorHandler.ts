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
    res.status(err.status).json({ code: err.code, tool: err.tool });
    return;
  }

  if (err instanceof ProviderError) {
    const { label } = getProvider(err.provider);
    const user = res.locals.user;
    if (err.status === 401 && user && (await isTokenRevoked(user.connections, err.provider))) {
      await endSession(req, res);
      res.status(401).json({ code: "reconnect", tool: label });
    } else if (err.isRejection) {
      res.status(403).json({ code: "access_denied", tool: label });
    } else {
      res.status(503).json({ code: "provider_down", tool: label });
    }
    return;
  }

  console.error(err);
  res.status(500).json({ code: "internal" });
}
