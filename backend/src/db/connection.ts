import { readFileSync } from "node:fs";
import path from "node:path";

// El servidor de Supabase usa un certificado firmado por su propia autoridad, que
// Node no conoce. Con su certificado raíz se puede cifrar Y comprobar que del otro
// lado está Supabase. La ruta es la misma desde src/db y desde dist/db.
const SUPABASE_CA = path.join(import.meta.dirname, "../../prisma/certs/supabase-ca.crt");

// Lee POSTGRES_URL y detecta los errores fáciles de cometer al copiarla del panel
// de Supabase. Los mensajes nunca incluyen la conexión: lleva la contraseña.
function readPostgresUrl(): URL {
  const raw = process.env.POSTGRES_URL?.trim();
  if (!raw) {
    throw new Error("Falta la variable de entorno POSTGRES_URL. Ver .env.example y docs/despliegue.md.");
  }
  if (/\[YOUR-PASSWORD\]/i.test(raw)) {
    throw new Error("POSTGRES_URL todavía dice [YOUR-PASSWORD]: reemplázalo por la contraseña de la base.");
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("POSTGRES_URL no es una conexión válida. Si la contraseña tiene símbolos, hay que codificarlos.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("POSTGRES_URL debe empezar con postgresql://");
  }
  if (isSupabase(url) && url.port === "6543") {
    throw new Error("POSTGRES_URL usa el puerto 6543 (Transaction pooler): copia la conexión Session pooler, puerto 5432.");
  }
  return url;
}

const isSupabase = (url: URL) => /\.supabase\.(com|co)$/.test(url.hostname);

// Conexión para la app (driver `pg`).
export function appConnection(): { connectionString: string; ssl?: { ca: string } } {
  const url = readPostgresUrl();
  if (!isSupabase(url)) return { connectionString: url.href };
  // Un sslmode en la URL le ganaría a la opción `ssl`.
  url.searchParams.delete("sslmode");
  return { connectionString: url.href, ssl: { ca: readFileSync(SUPABASE_CA, "utf8") } };
}

// Conexión para la CLI de Prisma, que recibe la configuración TLS dentro de la URL.
export function migrateUrl(): string {
  const url = readPostgresUrl();
  if (isSupabase(url)) {
    url.searchParams.set("sslmode", "require");
    url.searchParams.set("sslaccept", "strict");
    url.searchParams.set("sslcert", SUPABASE_CA);
  }
  return url.href;
}
