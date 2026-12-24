import type { Connection, Provider } from "../generated/prisma/client.js";
import { HttpError } from "../httpError.js";
import { decrypt } from "./cryptoService.js";
import { getProvider } from "./providers/index.js";
import { ProviderError, type TaskProvider } from "./providers/types.js";

// Lo necesario para hablar con un proveedor en nombre de una persona.
export interface ProviderAccess {
  api: TaskProvider;
  token: string;
}

export function openConnection(connections: Connection[], provider: Provider): ProviderAccess {
  const api = getProvider(provider);
  const connection = connections.find((c) => c.provider === provider);
  if (!connection) throw new HttpError(403, `No tienes conectada tu cuenta de ${api.label}`);
  try {
    return { api, token: decrypt(connection.accessToken) };
  } catch {
    // Cambió ENCRYPTION_KEY o el dato se dañó: al volver a entrar se guarda de nuevo.
    throw new HttpError(401, `Vuelve a conectar tu cuenta de ${api.label}.`);
  }
}

// ¿El proveedor dejó de aceptar el token (la persona lo revocó)? Trello responde 401
// tanto en ese caso como cuando falta permiso sobre una tarjeta; preguntar por la
// cuenta los distingue.
export async function isTokenRevoked(connections: Connection[], provider: Provider): Promise<boolean> {
  try {
    const { api, token } = openConnection(connections, provider);
    await api.getAccount(token);
    return false;
  } catch (err) {
    return err instanceof ProviderError ? err.isRejection : err instanceof HttpError && err.status === 401;
  }
}
