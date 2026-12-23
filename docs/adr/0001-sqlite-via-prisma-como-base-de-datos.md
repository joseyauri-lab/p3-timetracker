# ADR-0001: SQLite (vía Prisma + adapter-libsql) como base de datos

- **Estado:** Reemplazada por [ADR-0009](0009-postgres-en-supabase.md)
- **Fecha:** 2026-08-31

## Contexto

El proyecto tiene un requisito no negociable: costo cero o el mínimo posible. Es una app de un solo usuario (o pocos usuarios) por instancia, sin necesidad de alta concurrencia. Necesitábamos una base de datos para cachear tableros/tarjetas de Trello y guardar el historial de tiempo (`time_entries`).

## Decisión

Usar **SQLite** como motor de base de datos, accedido a través de **Prisma ORM** con el adapter `@prisma/adapter-libsql`.

## Alternativas consideradas

- **PostgreSQL / MySQL administrado (Neon, Supabase, PlanetScale):** más potentes, pero implican un servicio externo que administrar/monitorear desde el día uno, cuando el volumen de datos de este proyecto no lo justifica.
- **SQLite con el driver nativo (`better-sqlite3`):** más simple en apariencia, pero requiere compilar código nativo (`node-gyp`) — en la práctica nos bloqueó en Windows pidiendo Python/Visual Studio Build Tools (ver `docs/guia-puesta-en-marcha.md`, sección de errores comunes). Se descartó por fricción de instalación para cualquiera que clone el repo.

## Consecuencias

- Cero infraestructura de base de datos que mantener en desarrollo: un archivo `.db` es todo el "servidor".
- El adapter `libsql` es compatible tanto con un archivo SQLite local **como con Turso** (SQLite alojado, con plan gratuito) sin cambiar una línea de código — solo la cadena de conexión. Esto resuelve de antemano el problema de "¿dónde vive la base de datos en producción?" (ver `docs/despliegue.md`).
- Prisma da migraciones versionadas y un cliente tipado, lo que reduce errores de esquema al evolucionar el modelo de datos.
