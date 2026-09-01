import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../../generated/prisma/client.js";

// Prisma 7 ya no acepta la cadena de conexión dentro de schema.prisma — hay que
// construir un "driver adapter" y pasárselo a PrismaClient explícitamente.
// Usamos libSQL (no better-sqlite3): better-sqlite3 no traía binarios
// precompilados para Node 24 en Windows y forzaba una compilación nativa que
// requiere Python + Visual Studio Build Tools — justo lo que este proyecto
// quiere evitar (ver docs/glosario-tecnico.md). libSQL usa binarios
// precompilados por plataforma, sin ese requisito.
const connectionString = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
const adapter = new PrismaLibSql({ url: connectionString });

// Instancia única compartida por toda la app — evita abrir múltiples conexiones
// a SQLite en desarrollo (por ejemplo cuando tsx recarga el módulo).
export const prisma = new PrismaClient({ adapter });
