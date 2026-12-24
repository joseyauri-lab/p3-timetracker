import { Router, type Response } from "express";
import { env } from "../config/env.js";
import { HttpError } from "../httpError.js";
import { requireSession, type AuthLocals } from "../middleware/session.js";
import { endSession, startSession } from "../services/sessionService.js";
import { parseLanguage, setLanguage, signIn } from "../services/userService.js";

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
// redirect de Trello y lo manda aquí una sola vez. A partir de ahí el token vive
// cifrado en el servidor y el navegador solo tiene la cookie de sesión.
authRouter.post("/trello/session", async (req, res) => {
  const token: unknown = req.body?.token;
  if (!token || typeof token !== "string") throw new HttpError(400, "bad_request");
  // Solo llega si la persona eligió idioma en este navegador antes de entrar. Si no, vale
  // el que ya tenía en su perfil.
  const chosen = req.body.language === undefined ? undefined : parseLanguage(req.body.language);

  const user = await signIn("trello", token);
  if (chosen) await setLanguage(user.id, chosen);
  await startSession(req, res, user.id);
  res.json({ displayName: user.displayName, language: chosen ?? user.language });
});

// Dice si hay una sesión vigente, y de quién.
authRouter.get("/session", requireSession, (_req, res: Response<unknown, AuthLocals>) => {
  const { displayName, language, connections } = res.locals.user;
  // El usuario de cada cuenta, y no solo el nombre: alguien con dos cuentas de Trello suele
  // llamarse igual en ambas.
  const accounts = connections.map(({ provider, username }) => ({ provider, username }));
  res.json({ displayName, language, accounts });
});

// Idioma de la persona: el de la app y el de los comentarios que deja al registrar tiempo.
authRouter.put("/language", requireSession, async (req, res: Response<unknown, AuthLocals>) => {
  const language = parseLanguage(req.body?.language);
  await setLanguage(res.locals.user.id, language);
  res.json({ language });
});

authRouter.post("/logout", async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
});
