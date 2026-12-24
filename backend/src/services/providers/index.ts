import type { Provider } from "../../generated/prisma/client.js";
import { jira } from "./jira.js";
import { trello } from "./trello.js";
import type { TaskProvider } from "./types.js";

const providers: Record<Provider, TaskProvider> = { trello, jira };

export function getProvider(provider: Provider): TaskProvider {
  return providers[provider];
}
