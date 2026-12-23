import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import pg from "pg";

// Cada archivo de pruebas crea su propia base y la borra al terminar, así nunca
// toca la de desarrollo. Servidor: TEST_POSTGRES_URL, o el Postgres local.
const SERVER = process.env.TEST_POSTGRES_URL ?? "postgresql://postgres:postgres@localhost:5432/postgres";

async function admin(sql: string) {
  const client = new pg.Client(SERVER);
  await client.connect();
  await client.query(sql);
  await client.end();
}

// Deja POSTGRES_URL apuntando a una base nueva con las migraciones aplicadas.
export async function createTestDatabase(): Promise<{ url: string; drop: () => Promise<void> }> {
  const name = `p3tt_test_${randomBytes(6).toString("hex")}`;
  await admin(`CREATE DATABASE ${name}`);
  const url = new URL(SERVER);
  url.pathname = `/${name}`;
  process.env.POSTGRES_URL = url.href;
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    cwd: path.join(import.meta.dirname, ".."),
    stdio: ["ignore", "ignore", "inherit"],
  });
  return { url: url.href, drop: () => admin(`DROP DATABASE ${name} WITH (FORCE)`) };
}
