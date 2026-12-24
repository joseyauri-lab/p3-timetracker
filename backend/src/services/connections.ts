import { prisma } from "../db/prisma.js";
import type { Connection, Provider } from "../generated/prisma/client.js";
import { HttpError } from "../httpError.js";
import { decrypt, encrypt } from "./cryptoService.js";
import { getProvider } from "./providers/index.js";
import { ProviderError, type TaskProvider, type Tokens } from "./providers/types.js";

// Lo necesario para hablar con un proveedor en nombre de una persona.
export interface ProviderAccess {
  api: TaskProvider;
  token: string;
  accountId: string; // id de la persona en el proveedor
}

// Margen para que un token no venza a mitad de una request.
const RENEW_BEFORE_MS = 2 * 60 * 1000;
const isFresh = ({ expiresAt }: Connection) => !expiresAt || expiresAt.getTime() - Date.now() > RENEW_BEFORE_MS;

export async function openConnection(connections: Connection[], provider: Provider): Promise<ProviderAccess> {
  const api = getProvider(provider);
  const connection = connections.find((c) => c.provider === provider);
  if (!connection) throw new HttpError(403, "not_connected", api.label);
  const token = isFresh(connection) ? read(connection.accessToken, api) : await renew(connection.id, api);
  return { api, token, accountId: connection.externalAccountId };
}

function read(encrypted: string, api: TaskProvider): string {
  try {
    return decrypt(encrypted);
  } catch {
    // Cambió ENCRYPTION_KEY o el dato se dañó: al volver a entrar se guarda de nuevo.
    throw new HttpError(401, "reconnect", api.label);
  }
}

// Cómo se guardan los tokens de un proveedor. Cifrados en reposo (AES-256-GCM, ver
// cryptoService.ts).
export const toStored = ({ accessToken, refreshToken, expiresAt }: Tokens) => ({
  accessToken: encrypt(accessToken),
  refreshToken: refreshToken ? encrypt(refreshToken) : null,
  expiresAt: expiresAt ?? null,
});

// Cada token de renovación sirve una sola vez, así que las requests simultáneas de una misma
// conexión esperan la misma renovación. Alcanza con la memoria del proceso porque hay uno
// solo; en un despliegue conviven dos, y Atlassian tolera la repetición por unos minutos.
const renewals = new Map<number, Promise<string>>();

function renew(connectionId: number, api: TaskProvider): Promise<string> {
  const pending = renewals.get(connectionId);
  if (pending) return pending;
  const renewal = renewNow(connectionId, api).finally(() => renewals.delete(connectionId));
  renewals.set(connectionId, renewal);
  return renewal;
}

async function renewNow(connectionId: number, api: TaskProvider): Promise<string> {
  // La que trae la request pudo quedar vieja mientras otra la renovaba.
  const current = await prisma.connection.findUniqueOrThrow({ where: { id: connectionId } });
  if (isFresh(current)) return read(current.accessToken, api);
  if (!api.refresh || !current.refreshToken) throw new HttpError(401, "reconnect", api.label);

  let tokens: Tokens;
  try {
    tokens = await api.refresh(read(current.refreshToken, api));
  } catch (err) {
    if (err instanceof ProviderError && err.isRejection) throw new HttpError(401, "reconnect", api.label);
    throw err;
  }
  // Si mientras tanto la persona volvió a entrar, valen los tokens nuevos que ya guardó.
  await prisma.connection.updateMany({
    where: { id: connectionId, refreshToken: current.refreshToken },
    data: toStored(tokens),
  });
  return tokens.accessToken;
}

// ¿El proveedor dejó de aceptar el token (la persona lo revocó)? Trello y Jira responden 401
// tanto en ese caso como cuando falta permiso sobre una tarea; preguntar por la
// cuenta los distingue.
export async function isTokenRevoked(connections: Connection[], provider: Provider): Promise<boolean> {
  try {
    const { api, token } = await openConnection(connections, provider);
    await api.getAccount(token);
    return false;
  } catch (err) {
    return err instanceof ProviderError ? err.isRejection : err instanceof HttpError && err.status === 401;
  }
}

export interface Account {
  provider: Provider;
  username: string;
  displayName: string;
}

const NAME_TIMEOUT_MS = 3000;

// Con qué cuentas está conectada la persona, para mostrarlo. Los nombres que no se guardan se
// piden en el momento; si el proveedor no responde quedan vacíos, porque con la sesión
// abierta tiene que poder detener un cronómetro igual.
export function getAccounts(user: { displayName: string; connections: Connection[] }): Promise<Account[]> {
  return Promise.all(
    user.connections.map(async ({ provider, username }) => {
      if (getProvider(provider).storesNames) return { provider, username, displayName: user.displayName };
      const live = async () => {
        const { api, token } = await openConnection(user.connections, provider);
        const account = await api.getAccount(token);
        return { provider, username: account.username, displayName: account.displayName };
      };
      const unknown = { provider, username: "", displayName: "" };
      const timeout = new Promise<Account>((resolve) => setTimeout(resolve, NAME_TIMEOUT_MS, unknown).unref());
      return Promise.race([live().catch(() => unknown), timeout]);
    }),
  );
}
