import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Prisma 7 mueve aquí la configuración que antes vivía dentro de schema.prisma
// (ver el comentario en prisma/schema.prisma). Esto lo usa la CLI (generate/migrate),
// no la app en tiempo de ejecución — eso está en src/db/prisma.ts.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
