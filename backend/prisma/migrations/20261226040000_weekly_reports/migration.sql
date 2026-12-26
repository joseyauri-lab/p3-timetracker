-- Día en que se trabajó el tiempo de una corrección. Las anteriores toman el día en que se
-- escribieron, en hora de Vancouver (UTC-7 todo el año desde marzo de 2026).
ALTER TABLE "time_entries" ADD COLUMN "work_date" DATE;
UPDATE "time_entries"
    SET "work_date" = ("created_at" AT TIME ZONE 'UTC' - INTERVAL '7 hours')::date
    WHERE "tipo" = 'actualizacion';

-- Épica de Jira de cada actividad.
ALTER TABLE "work_items"
    ADD COLUMN "epic_id" TEXT,
    ADD COLUMN "epic_name" TEXT;

CREATE TABLE "report_people" (
    "id" SERIAL NOT NULL,
    "file_name" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    CONSTRAINT "report_people_pkey" PRIMARY KEY ("id")
);
-- Drive no distingue mayúsculas al buscar: "Ana" y "ana" escribirían en el mismo archivo.
CREATE UNIQUE INDEX "report_people_file_name_key" ON "report_people" (lower("file_name"));

ALTER TABLE "users" ADD COLUMN "person_id" INTEGER;
CREATE INDEX "users_person_id_idx" ON "users" ("person_id");
ALTER TABLE "users" ADD CONSTRAINT "users_person_id_fkey"
    FOREIGN KEY ("person_id") REFERENCES "report_people" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "report_projects" (
    "id" SERIAL NOT NULL,
    "board_id" INTEGER NOT NULL,
    "epic_id" TEXT NOT NULL DEFAULT '',
    "report_name" TEXT,
    CONSTRAINT "report_projects_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "report_projects_board_id_epic_id_key" ON "report_projects" ("board_id", "epic_id");
ALTER TABLE "report_projects" ADD CONSTRAINT "report_projects_board_id_fkey"
    FOREIGN KEY ("board_id") REFERENCES "boards" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "report_people" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "report_projects" ENABLE ROW LEVEL SECURITY;
