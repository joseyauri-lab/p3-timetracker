import express from "express";
import { authRouter } from "./routes/auth.routes.js";
import { boardsRouter } from "./routes/boards.routes.js";
import { cardsRouter } from "./routes/cards.routes.js";
import { timerRouter } from "./routes/timer.routes.js";
import { reportsRouter } from "./routes/reports.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { loadSession } from "./middleware/session.js";
import { apiRateLimiter, authRateLimiter } from "./middleware/rateLimit.js";

export const app = express();

// Render (y la mayoría de PaaS) ponen esta app detrás de un proxy inverso que
// termina TLS y reenvía por HTTP interno — sin esto, Express ve la IP del
// proxy en vez de la del cliente real para TODOS los requests, lo que
// rompería el rate limiting (todo el mundo compartiría un mismo "cliente") y
// req.secure siempre daría false. "1" = confiar en un solo salto de proxy,
// que es exactamente la topología de Render. En dev (sin proxy) esto no
// afecta nada porque no hay header X-Forwarded-* que leer.
app.set("trust proxy", 1);

app.use(express.json());

// Sin CORS a propósito: el navegador llega a la API por el mismo dominio del frontend
// (la regla /api/* de Render, o el proxy de Vite en desarrollo), así que ningún otro
// sitio necesita permiso para llamarla (ver ADR-0010).
//
// Las respuestas son de cada persona y pasan por la red de distribución del frontend:
// `no-store` impide que alguien reciba la copia guardada de otro.
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api", loadSession, apiRateLimiter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth/:provider/session", authRateLimiter);
app.use("/api/auth", authRouter);
app.use("/api/boards", boardsRouter);
app.use("/api/boards", cardsRouter);
app.use("/api/reports", reportsRouter);
app.use("/api", timerRouter);

app.use(errorHandler);
