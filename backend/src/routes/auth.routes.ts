import { Router } from "express";
import { env } from "../config/env.js";
import { getMe } from "../services/trelloClient.js";
import { encrypt } from "../services/cryptoService.js";
import { prisma } from "../db/prisma.js";

export const authRouter = Router();

// Devuelve la URL a la que el frontend debe redirigir para el login con Trello
// (flujo simple de token — ver docs/arquitectura-y-requisitos.md §7.1).
//
// El query param opcional `state` es un valor aleatorio que el frontend genera
// y guarda en sessionStorage ANTES de llamar este endpoint (ver Login.tsx).
// Se lo reenvía a Trello como parte de return_url, Trello lo devuelve intacto
// junto con el token, y AuthCallback.tsx verifica que coincida con el que
// guardó antes de aceptar el token. Es la defensa contra "login CSRF": sin
// esto, alguien podría enviarle a la víctima un link que complete el login
// con LA CUENTA DEL ATACANTE, haciendo que la víctima interactúe sin saberlo
// con los tableros de otra persona (ver docs/adr/0007-checklist-de-seguridad-pre-publicacion.md).
authRouter.get("/trello/authorize-url", (req, res) => {
  const { state } = req.query as { state?: string };
  // Validación mínima: si viene, que sea una cadena razonable — no se hace
  // nada más con este valor del lado del servidor, solo viaja de ida y vuelta.
  const safeState = typeof state === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(state) ? state : undefined;

  const returnUrl = `${env.frontendUrl}/auth/callback${safeState ? `?state=${safeState}` : ""}`;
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

    // El token se guarda cifrado (AES-256-GCM, ver cryptoService.ts) — nunca
    // en texto plano en la base de datos. El valor que sigue circulando por
    // la app en cada request (header x-trello-token) es siempre el original
    // sin cifrar; lo cifrado es solo lo que queda en reposo en la tabla.
    const encryptedToken = encrypt(token);
    const user = await prisma.user.upsert({
      where: { trelloMemberId: member.id },
      update: { trelloToken: encryptedToken, trelloUsername: member.username },
      create: {
        trelloMemberId: member.id,
        trelloUsername: member.username,
        trelloToken: encryptedToken,
      },
    });

    res.json({ userId: user.id, username: user.trelloUsername });
  } catch (err) {
    next(err);
  }
});
