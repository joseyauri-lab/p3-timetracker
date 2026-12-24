import { Router, type Response } from "express";
import { Provider } from "../generated/prisma/client.js";
import { HttpError } from "../httpError.js";
import { requireSession, type AuthLocals } from "../middleware/session.js";
import { getAccounts } from "../services/connections.js";
import { getProvider } from "../services/providers/index.js";
import { endSession, startSession } from "../services/sessionService.js";
import { parseLanguage, setLanguage, signIn } from "../services/userService.js";

export const authRouter = Router();

function parseProvider(value: unknown): Provider {
  if (!Object.values<unknown>(Provider).includes(value)) throw new HttpError(400, "bad_request");
  return value as Provider;
}

// Devuelve la URL a la que el frontend debe redirigir para que la persona autorice la app en
// Trello o en Atlassian.
//
// El query param opcional `state` es un valor aleatorio que el frontend genera
// y guarda en sessionStorage ANTES de llamar este endpoint (ver Connect.tsx).
// El proveedor lo devuelve intacto, y AuthCallback.tsx verifica que coincida con el que
// guardó antes de seguir. Es la defensa contra "login CSRF": sin
// esto, alguien podría enviarle a la víctima un link que complete el login
// con LA CUENTA DEL ATACANTE, haciendo que la víctima interactúe sin saberlo
// con los tableros de otra persona (ver docs/adr/0007-checklist-de-seguridad-pre-publicacion.md).
authRouter.get("/:provider/authorize-url", (req, res) => {
  const { state } = req.query as { state?: string };
  // Validación mínima: si viene, que sea una cadena razonable — no se hace
  // nada más con este valor del lado del servidor, solo viaja de ida y vuelta.
  const safeState = typeof state === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(state) ? state : undefined;
  res.json({ url: getProvider(parseProvider(req.params.provider)).authorizeUrl(safeState) });
});

// El frontend manda aquí, una sola vez, lo que recibió al volver: el token de Trello o el
// código de Atlassian. A partir de ahí los tokens viven cifrados en el servidor y el
// navegador solo tiene la cookie de sesión.
authRouter.post("/:provider/session", async (req, res) => {
  const provider = parseProvider(req.params.provider);
  const token: unknown = req.body?.token;
  if (!token || typeof token !== "string") throw new HttpError(400, "bad_request");
  // Solo llega si la persona eligió idioma en este navegador antes de entrar. Si no, vale
  // el que ya tenía en su perfil.
  const chosen = req.body.language === undefined ? undefined : parseLanguage(req.body.language);

  const user = await signIn(provider, token);
  if (chosen) await setLanguage(user.id, chosen);
  await startSession(req, res, user.id);
  res.json({ language: chosen ?? user.language });
});

// Dice si hay una sesión vigente, y de quién. El usuario de cada cuenta, y no solo el nombre:
// alguien con dos cuentas suele llamarse igual en ambas.
authRouter.get("/session", requireSession, async (_req, res: Response<unknown, AuthLocals>) => {
  const { user } = res.locals;
  res.json({ userId: user.id, language: user.language, accounts: await getAccounts(user) });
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
