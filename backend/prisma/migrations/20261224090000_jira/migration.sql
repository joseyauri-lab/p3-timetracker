-- Los tokens de Atlassian vencen en una hora y se renuevan con otro token. Los de Trello no
-- vencen: en sus conexiones estas columnas quedan vacías.
ALTER TABLE "connections"
    ADD COLUMN "refresh_token" TEXT,
    ADD COLUMN "expires_at" TIMESTAMPTZ(3);

-- Registro de trabajo que creó cada registro de tiempo en Jira, para poder corregirlo.
ALTER TABLE "time_entries" ADD COLUMN "worklog_id" TEXT;
