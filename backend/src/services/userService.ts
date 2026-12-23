import crypto from "node:crypto";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";
import { encrypt } from "./cryptoService.js";
import { getMe, TrelloError } from "./trelloClient.js";

export interface AuthenticatedUser {
  id: number;
  username: string;
}

// Preguntarle a Trello "¿de quién es este token?" en cada request sería lento y
// ataría la app a que Trello esté arriba, así que la respuesta se recuerda en
// memoria. La clave es el hash del token, para no tener tokens en texto plano.
const FRESH_MS = 5 * 60 * 1000;
// Si Trello no responde, se acepta una verificación más vieja (el mismo tope de
// 12h de un cronómetro): que Trello se caiga no debe impedir detenerlo (ADR-0002).
const STALE_MS = 12 * 60 * 60 * 1000;

const verified = new Map<string, { user: AuthenticatedUser; verifiedAt: number }>();

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

// Valida el token contra Trello y crea/actualiza el usuario local.
export async function verifyTrelloToken(token: string): Promise<AuthenticatedUser> {
  let member;
  try {
    member = await getMe(token);
  } catch (err) {
    if (err instanceof TrelloError && err.isRejection) {
      verified.delete(hashToken(token));
      throw new HttpError(401, "Tu conexión con Trello no es válida o venció. Vuelve a conectarte.");
    }
    throw err;
  }

  // El token se guarda cifrado (AES-256-GCM, ver cryptoService.ts) — nunca
  // en texto plano en la base de datos. El valor que sigue circulando por
  // la app en cada request (header x-trello-token) es siempre el original
  // sin cifrar; lo cifrado es solo lo que queda en reposo en la tabla.
  const trelloToken = encrypt(token);
  const row = await prisma.user.upsert({
    where: { trelloMemberId: member.id },
    update: { trelloToken, trelloUsername: member.username },
    create: { trelloMemberId: member.id, trelloUsername: member.username, trelloToken },
  });

  const now = Date.now();
  for (const [key, entry] of verified) {
    if (now - entry.verifiedAt > STALE_MS) verified.delete(key);
  }
  const user = { id: row.id, username: row.trelloUsername };
  verified.set(hashToken(token), { user, verifiedAt: now });
  return user;
}

// Igual que verifyTrelloToken, pero reutilizando una verificación reciente.
export async function authenticate(token: string): Promise<AuthenticatedUser> {
  const known = verified.get(hashToken(token));
  const age = known ? Date.now() - known.verifiedAt : Infinity;
  if (known && age < FRESH_MS) return known.user;

  try {
    return await verifyTrelloToken(token);
  } catch (err) {
    if (known && age < STALE_MS && err instanceof TrelloError) return known.user;
    throw err;
  }
}
