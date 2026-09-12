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

// En dev, DATABASE_URL apunta a un archivo local (file:./prisma/dev.db) y no
// hace falta token. En UAT/producción con Turso, DATABASE_URL es una URL
// libsql:// y Turso exige además un token de autenticación — ver
// docs/despliegue.md. TURSO_AUTH_TOKEN queda vacío/ausente en dev sin problema
// (PrismaLibSql lo ignora si el string de conexión no lo requiere).
const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
const adapter = new PrismaLibSql({ url: connectionString, authToken });

// Instancia única compartida por toda la app — evita abrir múltiples conexiones
// a SQLite en desarrollo (por ejemplo cuando tsx recarga el módulo).
export const prisma = new PrismaClient({ adapter });
