// Copia las horas registradas en Turso al esquema `historico` de Postgres.
// Uso: npm run historico:copiar
// Para copiar otro ambiente a la misma base: npm run historico:copiar -- <origen>
//
// Lee Turso de DATABASE_URL y TURSO_AUTH_TOKEN, las variables que ya tenía el
// backend, y escribe en POSTGRES_URL. Solo lee de Turso; los tokens de Trello no
// se copian. Se puede repetir: cada vez reemplaza la copia anterior de ese origen.
// Si las filas o los minutos no coinciden, no guarda nada. Ver docs/historico.md.
import "dotenv/config";
import { createClient, type Value } from "@libsql/client";
import pg from "pg";
import { appConnection } from "../src/db/connection.js";

type Convert = (value: Value) => unknown;

const same: Convert = (value) => value;
const bool: Convert = (value) => Boolean(value);
// Prisma guarda las fechas como texto ISO; SQLite, como "2026-09-01 10:00:00" en
// UTC y sin decirlo. Un número son milisegundos.
const date: Convert = (value) => {
  if (value === null) return null;
  const text = String(value);
  const parsed = new Date(
    typeof value === "string" ? (/(Z|[+-]\d\d:?\d\d)$/.test(text) ? text : `${text.replace(" ", "T")}Z`) : Number(value),
  );
  if (Number.isNaN(parsed.getTime())) throw new Error(`Fecha que no se entiende: ${text}`);
  return parsed;
};

// En orden de dependencias: cada tabla solo apunta a las anteriores.
const TABLES: { from: string; to: string; columns: Record<string, Convert> }[] = [
  {
    from: "users",
    to: "usuarios",
    columns: { id: same, trello_member_id: same, trello_username: same, created_at: date },
  },
  {
    from: "boards_cache",
    to: "tableros",
    columns: { id: same, name: same, custom_field_id: same, completed: bool, last_synced_at: date },
  },
  {
    from: "cards_cache",
    to: "tarjetas",
    columns: {
      id: same,
      board_id: same,
      name: same,
      list_name: same,
      closed: bool,
      accumulated_minutes: same,
      last_synced_at: date,
    },
  },
  {
    from: "time_entries",
    to: "registros",
    columns: {
      id: same,
      card_id: same,
      user_id: same,
      tipo: same,
      started_at: date,
      stopped_at: date,
      duration_minutes: same,
      justificacion: same,
      synced_to_trello: bool,
      created_at: date,
    },
  },
];

const ROWS_PER_INSERT = 500;

async function main() {
  const origen = process.argv[2] ?? "produccion";
  if (!/^[a-z0-9_-]+$/.test(origen)) {
    throw new Error("El origen solo admite minúsculas, números y guiones. Ejemplo: npm run historico:copiar -- pruebas");
  }
  const tursoUrl = process.env.DATABASE_URL ?? "";
  if (!/^(libsql|https|file):/.test(tursoUrl)) {
    throw new Error("DATABASE_URL debe ser la conexión de Turso (libsql://...).");
  }

  const turso = createClient({ url: tursoUrl, authToken: process.env.TURSO_AUTH_TOKEN || undefined });
  const postgres = new pg.Client(appConnection());
  await postgres.connect();
  try {
    // En una sola transacción de lectura, para que las cuatro tablas y los totales
    // correspondan al mismo momento.
    const source = await turso.batch(
      [
        ...TABLES.map((t) => `SELECT ${Object.keys(t.columns).join(", ")} FROM ${t.from}`),
        "SELECT (SELECT COALESCE(SUM(duration_minutes), 0) FROM time_entries) AS registros, (SELECT COALESCE(SUM(accumulated_minutes), 0) FROM cards_cache) AS tarjetas",
      ],
      "read",
    );

    await postgres.query("BEGIN");
    for (const { to } of [...TABLES].reverse()) {
      await postgres.query(`DELETE FROM historico.${to} WHERE origen = $1`, [origen]);
    }

    console.log(`Copia de "${origen}" (Turso → Supabase)`);
    for (const [i, { to, columns }] of TABLES.entries()) {
      const names = Object.keys(columns);
      const rows = source[i]!.rows;
      for (let start = 0; start < rows.length; start += ROWS_PER_INSERT) {
        const chunk = rows.slice(start, start + ROWS_PER_INSERT);
        const values = chunk.flatMap((row) => [origen, ...names.map((name) => columns[name]!(row[name]!))]);
        const width = names.length + 1;
        const placeholders = chunk.map(
          (_, r) => `(${Array.from({ length: width }, (_, c) => `$${r * width + c + 1}`).join(", ")})`,
        );
        await postgres.query(
          `INSERT INTO historico.${to} (origen, ${names.join(", ")}) VALUES ${placeholders.join(", ")}`,
          values,
        );
      }
      const { rows: count } = await postgres.query(
        `SELECT count(*)::int AS n FROM historico.${to} WHERE origen = $1`,
        [origen],
      );
      check(to, rows.length, count[0].n);
    }

    const expected = source[TABLES.length]!.rows[0]!;
    const { rows: totals } = await postgres.query(
      `SELECT
         (SELECT COALESCE(SUM(duration_minutes), 0)::int FROM historico.registros WHERE origen = $1) AS registros,
         (SELECT COALESCE(SUM(accumulated_minutes), 0)::int FROM historico.tarjetas WHERE origen = $1) AS tarjetas,
         (SELECT count(*)::int FROM historico.horas WHERE origen = $1) AS horas`,
      [origen],
    );
    check("minutos en registros", Number(expected.registros), totals[0].registros);
    check("minutos acumulados en tarjetas", Number(expected.tarjetas), totals[0].tarjetas);
    check("filas en la vista horas", source[TABLES.length - 1]!.rows.length, totals[0].horas);

    await postgres.query("COMMIT");
    console.log("Copia verificada y guardada.");
  } finally {
    // Si algo falló antes del COMMIT, cerrar la conexión descarta todo.
    await postgres.end();
    turso.close();
  }
}

function check(what: string, inTurso: number, inSupabase: number) {
  console.log(`  ${what}: Turso ${inTurso}, Supabase ${inSupabase}`);
  if (inTurso !== inSupabase) throw new Error(`No coincide: ${what}. No se guardó nada.`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
