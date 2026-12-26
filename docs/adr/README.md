# Registro de decisiones de arquitectura (ADR)

Cada archivo de esta carpeta documenta **una** decisión técnica importante: el contexto que la motivó, qué se decidió, qué alternativas se consideraron y qué consecuencias trae. Se escriben en el momento en que se toma la decisión (o, en este proyecto, en retrospectiva para las ya tomadas) — formato ligero basado en [MADR](https://adr.github.io/madr/), en vez de un documento de arquitectura monolítico que se desactualiza.

| ADR | Decisión |
|---|---|
| [0001](0001-sqlite-via-prisma-como-base-de-datos.md) | SQLite (vía Prisma + adapter-libsql) como base de datos — reemplazada por la 0009 |
| [0002](0002-cache-local-y-sync-no-bloqueante-con-trello.md) | Caché local como fuente de verdad, sincronización con Trello no bloqueante |
| [0003](0003-actualizacion-manual-reemplaza-no-suma.md) | La actualización manual reemplaza el total acumulado, no lo suma |
| [0004](0004-limite-12h-cronometros-abandonados.md) | Límite de 12 horas para cronómetros abandonados |
| [0005](0005-descartar-custom-field-de-trello.md) | Descartar el Custom Field numérico de Trello |
| [0006](0006-cifrado-del-token-de-trello-en-reposo.md) | Cifrar el token de Trello en reposo |
| [0007](0007-checklist-de-seguridad-pre-publicacion.md) | Checklist de seguridad pre-publicación (HTTPS, CORS, rate limiting, login CSRF) |
| [0008](0008-identidad-verificada-y-detener-idempotente.md) | Identidad verificada con Trello en cada request y "detener" idempotente |
| [0009](0009-postgres-en-supabase.md) | Postgres en Supabase como base de datos, con tablas que no dependen de Trello |
| [0010](0010-sesiones-en-el-servidor-y-uso-en-equipo.md) | Sesiones en el servidor, varias personas por tarjeta y corrección solo de las horas propias |
| [0011](0011-tres-idiomas-y-eleccion-de-aplicacion.md) | Tres idiomas (inglés por defecto) y elección de Trello o Jira al entrar |
| [0012](0012-elegir-la-cuenta-en-cada-entrada.md) | Elegir la cuenta en cada entrada, y sesiones que terminan al cerrar el navegador |
| [0013](0013-conexion-con-jira.md) | Conexión con Jira, con las horas como registros de trabajo |
| [0014](0014-reportes-semanales-en-google-drive.md) | Reportes semanales en Google Drive, con una hoja por persona |

La identidad visual personal del proyecto es también una decisión deliberada, pero se documenta aparte en [`docs/estilo-visual.md`](../estilo-visual.md) (paleta, tipografía, dónde se aplica cada una) — un ADR es para decisiones técnicas/arquitectónicas, no para especificaciones de diseño visual.

Para agregar una nueva: copia el formato de cualquiera de estos archivos, numera consecutivamente, y agrégala a la tabla de arriba.
