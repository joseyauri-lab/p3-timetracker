import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.routes.js";
import { boardsRouter } from "./routes/boards.routes.js";
import { cardsRouter } from "./routes/cards.routes.js";
import { timerRouter } from "./routes/timer.routes.js";
import { errorHandler } from "./middleware/errorHandler.js";

export const app = express();

app.use(cors({ origin: env.frontendUrl }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/boards", boardsRouter);
app.use("/api/boards", cardsRouter);
app.use("/api", timerRouter);

app.use(errorHandler);
