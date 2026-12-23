import "dotenv/config";
import { defineConfig } from "prisma/config";
import { migrateUrl } from "./src/db/connection.js";

// Configuración de la CLI de Prisma (generate/migrate). La app en tiempo de
// ejecución se conecta desde src/db/prisma.ts.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: migrateUrl(),
    // Solo para `migrate dev` contra la base de `npm run db:dev`, que no deja crear
    // otra base auxiliar por su cuenta. Vacía en UAT, producción y CI.
    shadowDatabaseUrl: process.env.SHADOW_POSTGRES_URL || undefined,
  },
});
