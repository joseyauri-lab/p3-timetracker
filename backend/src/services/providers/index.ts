import type { Provider } from "../../generated/prisma/client.js";
import { trello } from "./trello.js";
import type { TaskProvider } from "./types.js";

const providers: Partial<Record<Provider, TaskProvider>> = { trello };

export function getProvider(provider: Provider): TaskProvider {
  const found = providers[provider];
  if (!found) throw new Error(`El proveedor ${provider} todavía no está disponible`);
  return found;
}
