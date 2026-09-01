-- CreateTable
CREATE TABLE "users" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "trello_member_id" TEXT NOT NULL,
    "trello_username" TEXT NOT NULL,
    "trello_token" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "boards_cache" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "custom_field_id" TEXT,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "last_synced_at" DATETIME
);

-- CreateTable
CREATE TABLE "cards_cache" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "board_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "list_name" TEXT,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "accumulated_minutes" INTEGER NOT NULL DEFAULT 0,
    "last_synced_at" DATETIME,
    CONSTRAINT "cards_cache_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards_cache" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "time_entries" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "card_id" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "started_at" DATETIME,
    "stopped_at" DATETIME,
    "duration_minutes" INTEGER NOT NULL,
    "justificacion" TEXT,
    "synced_to_trello" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "time_entries_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards_cache" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "time_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_trello_member_id_key" ON "users"("trello_member_id");
