-- CreateEnum
CREATE TYPE "Provider" AS ENUM ('trello', 'jira');

-- CreateEnum
CREATE TYPE "TimeEntryType" AS ENUM ('contabilizado', 'actualizacion');

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "display_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connections" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "provider" "Provider" NOT NULL,
    "external_account_id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "access_token" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boards" (
    "id" SERIAL NOT NULL,
    "provider" "Provider" NOT NULL,
    "site" TEXT NOT NULL DEFAULT '',
    "external_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "last_synced_at" TIMESTAMPTZ(3),

    CONSTRAINT "boards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_items" (
    "id" SERIAL NOT NULL,
    "board_id" INTEGER NOT NULL,
    "provider" "Provider" NOT NULL,
    "site" TEXT NOT NULL DEFAULT '',
    "external_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "list_name" TEXT,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "last_synced_at" TIMESTAMPTZ(3),

    CONSTRAINT "work_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "time_entries" (
    "id" SERIAL NOT NULL,
    "work_item_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "tipo" "TimeEntryType" NOT NULL,
    "started_at" TIMESTAMPTZ(3),
    "stopped_at" TIMESTAMPTZ(3),
    "duration_minutes" INTEGER NOT NULL,
    "justificacion" TEXT,
    "synced" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "time_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "connections_user_id_idx" ON "connections"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "connections_provider_external_account_id_key" ON "connections"("provider", "external_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "boards_provider_site_external_id_key" ON "boards"("provider", "site", "external_id");

-- CreateIndex
CREATE INDEX "work_items_board_id_idx" ON "work_items"("board_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_items_provider_site_external_id_key" ON "work_items"("provider", "site", "external_id");

-- CreateIndex
CREATE INDEX "time_entries_work_item_id_idx" ON "time_entries"("work_item_id");

-- CreateIndex
CREATE INDEX "time_entries_user_id_idx" ON "time_entries"("user_id");

-- AddForeignKey
ALTER TABLE "connections" ADD CONSTRAINT "connections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_work_item_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- A partir de aquí, escrito a mano: Prisma no lo genera desde schema.prisma.
-- ---------------------------------------------------------------------------

-- Un solo cronómetro abierto por persona y actividad, aunque lleguen dos órdenes
-- de iniciar a la vez.
CREATE UNIQUE INDEX "time_entries_open_timer_key" ON "time_entries"("user_id", "work_item_id")
    WHERE "tipo" = 'contabilizado' AND "stopped_at" IS NULL;

ALTER TABLE "time_entries"
    ADD CONSTRAINT "time_entries_justificacion_check"
        CHECK ("tipo" <> 'actualizacion' OR btrim("justificacion") <> '' AND "justificacion" IS NOT NULL),
    ADD CONSTRAINT "time_entries_started_at_check"
        CHECK ("tipo" <> 'contabilizado' OR "started_at" IS NOT NULL);

-- Horas registradas antes de pasar a Supabase (docs/historico.md). La app no lee
-- este esquema. `origen` es el ambiente de donde vino cada copia, porque los ids
-- de dos ambientes se repiten.
CREATE SCHEMA "historico";

CREATE TABLE "historico"."usuarios" (
    "origen" TEXT NOT NULL,
    "id" INTEGER NOT NULL,
    "trello_member_id" TEXT NOT NULL,
    "trello_username" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    PRIMARY KEY ("origen", "id")
);

CREATE TABLE "historico"."tableros" (
    "origen" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "custom_field_id" TEXT,
    "completed" BOOLEAN NOT NULL,
    "last_synced_at" TIMESTAMPTZ(3),
    PRIMARY KEY ("origen", "id")
);

CREATE TABLE "historico"."tarjetas" (
    "origen" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "list_name" TEXT,
    "closed" BOOLEAN NOT NULL,
    "accumulated_minutes" INTEGER NOT NULL,
    "last_synced_at" TIMESTAMPTZ(3),
    PRIMARY KEY ("origen", "id"),
    FOREIGN KEY ("origen", "board_id") REFERENCES "historico"."tableros" ("origen", "id")
);

CREATE TABLE "historico"."registros" (
    "origen" TEXT NOT NULL,
    "id" INTEGER NOT NULL,
    "card_id" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ(3),
    "stopped_at" TIMESTAMPTZ(3),
    "duration_minutes" INTEGER NOT NULL,
    "justificacion" TEXT,
    "synced_to_trello" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    PRIMARY KEY ("origen", "id"),
    FOREIGN KEY ("origen", "card_id") REFERENCES "historico"."tarjetas" ("origen", "id"),
    FOREIGN KEY ("origen", "user_id") REFERENCES "historico"."usuarios" ("origen", "id")
);

-- La consulta de todos los días: un registro por fila, con nombres en vez de ids.
CREATE VIEW "historico"."horas" WITH (security_invoker = true) AS
SELECT
    r."origen",
    u."trello_username" AS "usuario",
    b."name" AS "tablero",
    t."name" AS "tarjeta",
    r."tipo",
    r."started_at" AS "inicio",
    r."stopped_at" AS "fin",
    r."duration_minutes" AS "minutos",
    r."justificacion",
    r."created_at" AS "registrado"
FROM "historico"."registros" r
JOIN "historico"."usuarios" u ON u."origen" = r."origen" AND u."id" = r."user_id"
JOIN "historico"."tarjetas" t ON t."origen" = r."origen" AND t."id" = r."card_id"
JOIN "historico"."tableros" b ON b."origen" = t."origen" AND b."id" = t."board_id";

-- Solo el backend entra a la base, como dueño de las tablas, y a él RLS no lo
-- limita. Sin políticas, RLS deja afuera a cualquier otro rol: si un día se activa
-- la Data API de Supabase por error, estas tablas no quedan públicas.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "connections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "boards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "work_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "time_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "historico"."usuarios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "historico"."tableros" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "historico"."tarjetas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "historico"."registros" ENABLE ROW LEVEL SECURITY;
