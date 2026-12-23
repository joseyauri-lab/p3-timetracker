# ADR-0008: Identidad verificada con Trello y "detener" idempotente

- **Estado:** Aceptada. El [ADR-0010](0010-sesiones-en-el-servidor-y-uso-en-equipo.md) reemplaza la verificación en cada request por una sesión, y permite un cronómetro por persona.
- **Fecha:** 2026-12-23

## Contexto

Dos problemas impedían confiar en el tiempo registrado:

1. `POST /timer/start`, `/timer/stop` y `/time/manual` solo comprobaban que el header `x-trello-token` *existiera*, y tomaban el `userId` del body. Cualquiera que conociera la URL del backend podía registrar o cambiar tiempo a nombre de otra persona, con un token inventado.
2. `/timer/stop` sumaba la duración cada vez que se lo llamaba. Un doble clic, dos pestañas o un reintento de red duplicaban el tiempo.

## Decisión

**Identidad.** El middleware `requireUser` valida el token con Trello (`GET /members/me`) en todas las rutas de tableros, tarjetas y tiempo. El usuario sale de esa respuesta; el `userId` del body se ignora. La verificación se recuerda 5 minutos en memoria, para no llamar a Trello en cada request. Si Trello no responde, se acepta una de hasta 12 horas, para que una caída de Trello no impida detener un cronómetro (en línea con [ADR-0002](0002-cache-local-y-sync-no-bloqueante-con-trello.md)).

**Permisos.** Para iniciar o ajustar tiempo hay que ser miembro del tablero de la tarjeta (poder leerla no alcanza: las de un tablero público las lee cualquiera). Solo quien inició un cronómetro puede detenerlo.

**Detener una sola vez.** El cierre es un `UPDATE ... WHERE stopped_at IS NULL` en la misma transacción que suma al acumulado. Solo la primera orden cierra y suma; las siguientes responden 200 con el mismo resultado. El cierre automático a las 12 horas usa el mismo filtro. Es SQL estándar, sin nada propio de SQLite.

**Logs.** Los errores de Trello se convierten en `TrelloError`, que solo guarda el código de estado. El error original de axios incluye los parámetros de la URL, o sea el token del usuario, y terminaba impreso en los logs.

## Alternativas consideradas

- **Sesión propia (cookie o JWT):** es la mejora de fondo, porque evitaría guardar el token de Trello en el navegador. Es un cambio mayor y no hace falta para cerrar estos dos problemas.
- **Que la segunda orden de detener devuelva un error:** quien hizo doble clic vería un error aunque su tiempo se guardó bien.

## Consecuencias

- Sin variables de entorno nuevas ni cambios de esquema.
- Un token revocado en Trello puede seguir siendo aceptado hasta 5 minutos (hasta 12 horas si Trello está caído).
- Sigue habiendo un solo cronómetro por tarjeta: si otra persona tiene uno corriendo, la app lo avisa y no deja iniciar otro. Un cronómetro por persona queda para la etapa de uso en equipo.
