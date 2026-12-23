import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { createClient, type Client } from "@libsql/client";
import pg from "pg";
import { createTestDatabase } from "./database.js";

// Un archivo SQLite con el esquema que tenía Turso hace de base anterior.
const OLD_SCHEMA = `
CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, trello_member_id TEXT NOT NULL, trello_username TEXT NOT NULL,
  trello_token TEXT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE boards_cache (id TEXT PRIMARY KEY, name TEXT NOT NULL, custom_field_id TEXT,
  completed BOOLEAN NOT NULL DEFAULT false, last_synced_at DATETIME);
CREATE TABLE cards_cache (id TEXT PRIMARY KEY, board_id TEXT NOT NULL, name TEXT NOT NULL, list_name TEXT,
  closed BOOLEAN NOT NULL DEFAULT false, accumulated_minutes INTEGER NOT NULL DEFAULT 0, last_synced_at DATETIME);
CREATE TABLE time_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, card_id TEXT NOT NULL, user_id INTEGER NOT NULL,
  tipo TEXT NOT NULL, started_at DATETIME, stopped_at DATETIME, duration_minutes INTEGER NOT NULL, justificacion TEXT,
  synced_to_trello BOOLEAN NOT NULL DEFAULT false, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT INTO users VALUES (1, 'mAna', 'ana', 'token-cifrado', '2026-09-01 10:00:00');
INSERT INTO boards_cache VALUES ('b1', 'Tablero', NULL, 0, '2026-09-01T10:00:00.000+00:00');
INSERT INTO cards_cache VALUES ('c1', 'b1', 'Tarjeta', 'Haciendo', 1, 40, NULL);
INSERT INTO time_entries VALUES
  (1, 'c1', 1, 'contabilizado', '2026-09-01T10:00:00.000+00:00', 1788258600000, 50, NULL, 1, '2026-09-01T10:00:00.000Z'),
  (2, 'c1', 1, 'actualizacion', NULL, NULL, -10, 'me pasé', 0, '2026-09-02 08:30:00');`;

const tmpDir = mkdtempSync(path.join(tmpdir(), "p3tt-"));
const tursoUrl = `file:${path.join(tmpDir, "turso.db")}`;
let turso: Client;
let postgres: pg.Client;
let drop: () => Promise<void>;

const options = () => ({
  cwd: path.join(import.meta.dirname, ".."),
  env: { ...process.env, DATABASE_URL: tursoUrl, TURSO_AUTH_TOKEN: "" },
  encoding: "utf8" as const,
});
const args = (...origen: string[]) => ["--import", "tsx", "scripts/copiar-historico.ts", ...origen];
const copy = (...origen: string[]) => execFileSync(process.execPath, args(...origen), options());

before(async () => {
  const db = await createTestDatabase();
  drop = db.drop;
  postgres = new pg.Client(db.url);
  await postgres.connect();
  turso = createClient({ url: tursoUrl });
  await turso.executeMultiple(OLD_SCHEMA);
});

after(async () => {
  turso.close();
  await postgres.end();
  await drop();
  rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 });
});

test("copia las horas con sus fechas y las muestra con nombres", async () => {
  assert.match(copy(), /Copia verificada/);
  const { rows } = await postgres.query("SELECT * FROM historico.horas ORDER BY registrado");
  assert.deepEqual(rows, [
    {
      origen: "produccion",
      usuario: "ana",
      tablero: "Tablero",
      tarjeta: "Tarjeta",
      tipo: "contabilizado",
      inicio: new Date("2026-09-01T10:00:00Z"),
      fin: new Date(1788258600000),
      minutos: 50,
      justificacion: null,
      registrado: new Date("2026-09-01T10:00:00Z"),
    },
    {
      origen: "produccion",
      usuario: "ana",
      tablero: "Tablero",
      tarjeta: "Tarjeta",
      tipo: "actualizacion",
      inicio: null,
      fin: null,
      minutos: -10,
      justificacion: "me pasé",
      registrado: new Date("2026-09-02T08:30:00Z"),
    },
  ]);
});

test("repetir la copia no duplica, y otro origen queda aparte", async () => {
  copy();
  copy("pruebas");
  const { rows } = await postgres.query(
    "SELECT origen, count(*)::int AS filas, sum(minutos)::int AS minutos FROM historico.horas GROUP BY origen ORDER BY origen",
  );
  assert.deepEqual(rows, [
    { origen: "produccion", filas: 2, minutos: 40 },
    { origen: "pruebas", filas: 2, minutos: 40 },
  ]);
});

test("si algo falla, la copia anterior queda intacta", async () => {
  await turso.execute("INSERT INTO time_entries (card_id, user_id, tipo, duration_minutes) VALUES ('no-existe', 1, 'x', 5)");
  assert.equal(spawnSync(process.execPath, args(), options()).status, 1);
  const { rows } = await postgres.query("SELECT count(*)::int AS n FROM historico.registros WHERE origen = 'produccion'");
  assert.equal(rows[0].n, 2);
});

test("la app empieza sin horas", async () => {
  const { rows } = await postgres.query("SELECT count(*)::int AS n FROM time_entries");
  assert.equal(rows[0].n, 0);
});
