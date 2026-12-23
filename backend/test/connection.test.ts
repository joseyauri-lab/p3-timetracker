import assert from "node:assert/strict";
import { test } from "node:test";
import { appConnection, migrateUrl } from "../src/db/connection.js";

const SUPABASE = "postgresql://postgres.abc:secreta@aws-0-us-east-1.pooler.supabase.com";

test("con Supabase la conexión va cifrada y verifica el certificado", () => {
  process.env.POSTGRES_URL = `${SUPABASE}:5432/postgres?sslmode=no-verify`;
  const app = appConnection();
  assert.match(app.ssl!.ca, /BEGIN CERTIFICATE/);
  assert.doesNotMatch(app.connectionString, /sslmode/);
  const migrate = new URL(migrateUrl()).searchParams;
  assert.equal(migrate.get("sslmode"), "require");
  assert.equal(migrate.get("sslaccept"), "strict");
});

test("un Postgres local se usa tal cual", () => {
  process.env.POSTGRES_URL = "postgresql://postgres:postgres@localhost:5432/dev";
  assert.deepEqual(appConnection(), { connectionString: process.env.POSTGRES_URL });
  assert.equal(migrateUrl(), process.env.POSTGRES_URL);
});

test("los errores al copiar la conexión se explican sin mostrar la contraseña", () => {
  const cases: [string, RegExp][] = [
    ["", /Falta la variable/],
    ["postgresql://postgres.abc:[YOUR-PASSWORD]@aws-0-us-east-1.pooler.supabase.com:5432/postgres", /YOUR-PASSWORD/],
    [`${SUPABASE}:6543/postgres`, /Session pooler/],
    ["libsql://secreta.turso.io", /postgresql:\/\//],
    ["postgresql://u:secreta#1@host:5432/db", /no es una conexión válida/],
  ];
  for (const [url, expected] of cases) {
    process.env.POSTGRES_URL = url;
    assert.throws(appConnection, (err: Error) => expected.test(err.message) && !err.message.includes("secreta"));
  }
});
