import type { NextFunction, Request, Response } from "express";
import { TrelloError } from "../services/trelloClient.js";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Express 5 reenvía automáticamente los errores de handlers async a este middleware,
// no hace falta envolver cada ruta en try/catch.
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  if (err instanceof TrelloError) {
    if (err.isRejection) {
      res.status(403).json({ error: "Trello no te permite acceder a este tablero o tarjeta." });
    } else {
      res.status(503).json({ error: "Trello no está disponible en este momento. Intenta de nuevo en unos minutos." });
    }
    return;
  }

  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
}
