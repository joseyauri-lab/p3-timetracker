import "dotenv/config";

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Falta la variable de entorno ${name}. Revisa tu .env (ver .env.example).`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 3001),
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:5173",
  trelloApiKey: process.env.TRELLO_API_KEY ?? "",
  trelloApiSecret: process.env.TRELLO_API_SECRET ?? "",
  jiraClientId: process.env.JIRA_CLIENT_ID?.trim() ?? "",
  jiraClientSecret: process.env.JIRA_CLIENT_SECRET?.trim() ?? "",
  encryptionKey: process.env.ENCRYPTION_KEY ?? "",
};

export { required };
