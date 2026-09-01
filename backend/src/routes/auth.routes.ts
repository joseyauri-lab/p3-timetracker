import { Router } from "express";
import { env } from "../config/env.js";
import { getMe } from "../services/trelloClient.js";
import { prisma } from "../db/prisma.js";

export const authRouter = Router();

// Devuelve la URL a la que el frontend debe redirigir para el login con Trello
// (flujo simple de token — ver docs/arquitectura-y-requisitos.md §7.1).
authRouter.get("/trello/authorize-url", (_req, res) => {
  const returnUrl = `${env.frontendUrl}/auth/callback`;
  const url =
    `https://trello.com/1/authorize` +
    `?expiration=never&scope=read,write&response_type=token` +
    `&key=${env.trelloApiKey}` +
    `&return_url=${encodeURIComponent(returnUrl)}`;
  res.json({ url });
});

// El frontend recibe el token en el fragmento de la URL (#token=...) tras el
// redirect de Trello y lo manda aquí para crear/actualizar el usuario local.
authRouter.post("/trello/session", async (req, res, next) => {
  try {
    const { token } = req.body as { token?: string };
    if (!token) {
      res.status(400).json({ error: "Falta el token de Trello en el body" });
      return;
    }

    const member = await getMe(token);

    // TODO: cifrar el token antes de guardarlo (ver §8 del documento de arquitectura)
    // en vez de guardarlo en texto plano como hace este scaffold inicial.
    const user = await prisma.user.upsert({
      where: { trelloMemberId: member.id },
      update: { trelloToken: token, trelloUsername: member.username },
      create: {
        trelloMemberId: member.id,
        trelloUsername: member.username,
        trelloToken: token,
      },
    });

    res.json({ userId: user.id, username: user.trelloUsername });
  } catch (err) {
    next(err);
  }
});
