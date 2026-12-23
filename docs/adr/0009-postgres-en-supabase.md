# ADR-0009: Postgres en Supabase como base de datos

- **Estado:** Aceptada. Reemplaza a [ADR-0001](0001-sqlite-via-prisma-como-base-de-datos.md)
- **Fecha:** 2026-12-23

## Contexto

La app pasa de un solo usuario a varios, y va a registrar tiempo también en Jira. El esquema estaba atado a Trello, el acumulado de cada tarjeta se guardaba aparte del historial, y las migraciones a Turso se aplicaban a mano.

## Decisión

**Postgres en Supabase**, en el plan gratis y sin copias de seguridad, por presupuesto. Se usa solo como base de datos: el backend se conecta por el Session pooler y la Data API queda desactivada. En desarrollo se usa el Postgres local que trae la CLI de Prisma.

**Tablas que no dependen del proveedor.** `users` es la persona, `connections` su cuenta en Trello o Jira, y `boards` y `work_items` reemplazan a la caché de tableros y tarjetas. La API sigue hablando con los ids de Trello, así que el frontend no cambia.

**El acumulado se calcula** sumando `time_entries`; ya no se guarda aparte.

**La base garantiza las reglas importantes:** un solo cronómetro abierto por persona y actividad, y justificación obligatoria en las correcciones.

**Conexión cifrada y verificada.** Supabase firma con su propia autoridad, así que su certificado raíz, que es público, está en `backend/prisma/certs/`. Además, todas las tablas tienen RLS sin políticas: si alguien activara la Data API, no quedarían expuestas.

**Las migraciones se aplican solas** en cada build (`postbuild`). Si fallan, Render cancela el despliegue y la versión anterior sigue funcionando.

**Las horas anteriores** quedan en el esquema `historico`, solo para consultar desde la base (ver [historico.md](../historico.md)).

## Alternativas consideradas

- **Seguir en Turso:** funciona, pero sin migraciones automáticas, ni las restricciones y consultas que piden el uso en equipo y los reportes.
- **Mantener el esquema actual y solo cambiar de motor:** obligaría a migrar los datos otra vez al agregar Jira. Hoy la base nueva empieza vacía.
- **La conexión en `DATABASE_URL`:** cambiarla antes de tiempo dejaría a la versión vieja sin base. Con una variable nueva, `POSTGRES_URL`, se carga antes de desplegar sin afectar a la que está corriendo, y la de Turso queda para copiar el histórico.

## Consecuencias

- Sin copias de seguridad, lo que se borre por error no se recupera.
- Supabase pausa los proyectos gratis tras una semana con poca actividad. Se reactivan desde su panel, sin perder datos.
- `npm run build` necesita una base a la que conectarse.
- El certificado raíz vence en abril de 2031. Si Supabase lo cambia antes, hay que reemplazar el archivo.
