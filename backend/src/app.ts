import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.routes.js";
import { boardsRouter } from "./routes/boards.routes.js";
import { cardsRouter } from "./routes/cards.routes.js";
import { timerRouter } from "./routes/timer.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";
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

// CORS: un único origen permitido (el frontend de este mismo ambiente, ver
// docs/despliegue.md), nunca "*" — y explícito en métodos/headers en vez de
// aceptar cualquiera, aunque hoy la app solo use GET/POST y dos headers.
app.use(
  cors({
    origin: env.frontendUrl,
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "x-trello-token"],
  }),
);
app.use(express.json());
app.use("/api", apiRateLimiter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth/trello/session", authRateLimiter);
app.use("/api/auth", authRouter);
app.use("/api/boards", boardsRouter);
app.use("/api/boards", cardsRouter);
app.use("/api", timerRouter);

app.use(errorHandler);
