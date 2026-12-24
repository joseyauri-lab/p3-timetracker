import { prisma } from "../db/prisma.js";
import { Language, Prisma, type Provider, type User } from "../generated/prisma/client.js";
import { HttpError } from "../httpError.js";
import { encrypt } from "./cryptoService.js";
import { getProvider } from "./providers/index.js";
import { ProviderError, type ExternalAccount } from "./providers/types.js";

export function parseLanguage(value: unknown): Language {
  if (!Object.values<unknown>(Language).includes(value)) throw new HttpError(400, "bad_request");
  return value as Language;
}

export async function setLanguage(userId: number, language: Language): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { language } });
}

// Pregunta al proveedor de quién es el token y crea o actualiza a esa persona. Es el
// único momento en que un token llega desde el navegador.
export async function signIn(provider: Provider, token: string): Promise<User> {
  const api = getProvider(provider);
  let account;
  try {
    account = await api.getAccount(token);
  } catch (err) {
    if (err instanceof ProviderError && err.isRejection) {
      throw new HttpError(401, "reconnect", api.label);
    }
    throw err;
  }
  // Cifrado en reposo (AES-256-GCM, ver cryptoService.ts).
  return saveConnection(provider, account, encrypt(token));
}

// Actualiza la cuenta o, la primera vez, crea también a la persona.
async function saveConnection(provider: Provider, account: ExternalAccount, accessToken: string): Promise<User> {
  const key = { provider, externalAccountId: account.externalId };
  const data = { username: account.username, accessToken };
  const save = () =>
    prisma.connection.upsert({
      where: { provider_externalAccountId: key },
      update: data,
      create: { ...key, ...data, user: { create: { displayName: account.displayName } } },
      include: { user: true },
    });

  try {
    return (await save()).user;
  } catch (err) {
    // Dos entradas simultáneas de alguien nuevo intentan crearlo a la vez y una
    // pierde. Al repetir, la cuenta ya existe y solo se actualiza.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return (await save()).user;
    }
    throw err;
  }
}
