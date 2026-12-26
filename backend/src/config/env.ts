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
  // Reportes semanales (ver docs/reportes.md)
  googleServiceAccountKey: process.env.GOOGLE_SERVICE_ACCOUNT_KEY?.trim() ?? "",
  reportFolderId: process.env.HOURS_DRIVE_FOLDER_ID?.trim() ?? "",
  reportLogoFileId: process.env.REPORT_LOGO_FILE_ID?.trim() ?? "",
  reportStartDate: process.env.REPORT_START_DATE?.trim() || "2026-12-21",
  // Cuentas que administran los reportes, como "jira:<id>,trello:<id>".
  reportAdminAccounts: (process.env.REPORT_ADMIN_ACCOUNTS ?? "").split(",").map((account) => account.trim()),
};

export { required };
