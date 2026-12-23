# ADR-0007: Checklist de seguridad pre-publicación

- **Estado:** Aceptada. El [ADR-0010](0010-sesiones-en-el-servidor-y-uso-en-equipo.md) reemplaza los puntos 2 (CORS) y 4 (límite de solicitudes).
- **Fecha:** 2026-09-15

## Contexto

Antes de dar por publicable la app (que corra en UAT/Producción con una URL pública, ver [`docs/despliegue.md`](../despliegue.md)), quedaba pendiente un repaso de seguridad tipo OWASP — quedó explícitamente deferido hasta cerrar la restructuración de documentación (ver [ADR-0006](0006-cifrado-del-token-de-trello-en-reposo.md), que ya cubrió el cifrado del token). Los puntos a revisar:

1. **HTTPS** — que el tráfico entre el navegador y el backend no viaje en texto plano.
2. **CORS** — que solo el frontend legítimo pueda llamar a la API, no cualquier sitio.
3. **No filtrar la API Key de Trello al frontend** — es un secreto de la aplicación, no debería terminar en el bundle de JavaScript que baja cualquier visitante.
4. **Rate limiting** — que un bot o un script no pueda martillar la API sin límite.
5. **Validación del callback de OAuth** — que alguien no pueda forzar a otra persona a completar el login con una cuenta de Trello que no es la suya ("login CSRF").

## Decisión

### 1. HTTPS — sin cambios de código

Render provee TLS gestionado automáticamente para todo servicio y Static Site, y **redirige todo HTTP a HTTPS por defecto, sin poder desactivarse** (verificado en la documentación oficial de Render, septiembre 2026). No hace falta ningún middleware de redirect en la app — sería redundante con lo que ya hace la plataforma elegida en el [ADR de despliegue](../despliegue.md). Si en algún futuro el proyecto migrara a un host que no dé esto gratis (por ejemplo un VPS crudo), ahí sí habría que agregarlo explícitamente.

### 2. CORS — ya estaba bien encaminado, se lo hizo explícito

`backend/src/app.ts` ya restringía `cors()` a un solo origen (`env.frontendUrl`, nunca `"*"`) desde el principio. Se agregó, además, restringir `methods` a `GET`/`POST` y `allowedHeaders` a `Content-Type`/`x-trello-token` — la app nunca necesitó más que eso, así que no hay motivo para aceptarlo por default.

### 3. API Key de Trello — ya estaba bien, se verificó explícitamente

La API Key (`TRELLO_API_KEY`) vive solo en el backend (`env.ts`, variable de entorno del servidor) y se usa exclusivamente para construir la URL de autorización de Trello del lado del servidor (`GET /auth/trello/authorize-url`, en `auth.routes.ts`) — el frontend nunca la recibe, solo recibe la URL ya armada. Se revisó el código del frontend (`Login.tsx`, `lib/api.ts`) para confirmar que ninguna variable `VITE_*` la expone — las variables `VITE_*` son las únicas que Vite mete en el bundle público, así que mientras la Key nunca se declare con ese prefijo, no puede terminar ahí. Sin cambios necesarios; se deja este punto documentado porque es la clase de cosa que un desarrollador nuevo podría romper sin darse cuenta agregando una variable mal nombrada.

### 4. Rate limiting — se agregó con `express-rate-limit`

Nuevo archivo `backend/src/middleware/rateLimit.ts`, aplicado en `app.ts`:
- Un límite general de 300 requests / 15 min por IP sobre todo `/api/*`.
- Un límite más estricto de 20 requests / 15 min sobre `POST /api/auth/trello/session` en particular — es el endpoint que valida un token contra la API de Trello y crea/actualiza un usuario, el más sensible a un intento de fuerza bruta o de probar tokens robados en bucle.

Los números son generosos a propósito: esta es una app de un solo usuario por instancia, no un servicio multi-tenant de alto tráfico — el objetivo es frenar abuso automatizado, no limitar el uso normal de la única persona que la usa. Se agregó también `app.set("trust proxy", 1)` — necesario porque Render pone la app detrás de un proxy inverso; sin esto, `express-rate-limit` (y cualquier lógica que mire la IP del cliente) vería la IP del proxy para todo el mundo, no la del cliente real, y el límite terminaría aplicándose a "todos los usuarios juntos" en vez de por IP.

### 5. Login CSRF — se agregó un parámetro `state`

El flujo de login de Trello usado en v1 (`response_type=token`, ver §7.1 del documento de arquitectura) no incluye por sí mismo ninguna protección tipo CSRF — a diferencia del flujo OAuth completo, no hay un `state` incorporado. Sin uno propio, un atacante podría:
1. Iniciar su propio login con Trello (con su propia cuenta) y capturar la URL de callback resultante (con su token en el fragmento).
2. Enviarle ese link a la víctima.
3. Si la víctima lo abre, `AuthCallback.tsx` completaría el login **con la cuenta de Trello del atacante** dentro del navegador de la víctima, sin que la víctima lo note — la víctima terminaría viendo/operando los tableros del atacante pensando que son los suyos.

Se implementó un `state` propio: `Login.tsx` genera un valor aleatorio (`crypto.randomUUID()`) antes de redirigir a Trello, lo guarda en `sessionStorage`, y se lo pasa a `GET /auth/trello/authorize-url`, que lo agrega como query param a `return_url`. Trello lo devuelve intacto junto con el token. `AuthCallback.tsx` compara el `state` recibido contra el guardado antes de aceptar el token — si no coincide (o no hay ninguno guardado), rechaza el login. Al ser de un solo uso (se borra de `sessionStorage` apenas se lee), un link de callback capturado por un atacante deja de servir en cuanto la víctima abre su propio flujo de login una vez.

### Nota: 4 vulnerabilidades "high" reportadas por `npm audit` — aceptadas, no corregidas

Al correr `npm install` en `backend/` tras agregar `express-rate-limit`, `npm audit` reportó 4 vulnerabilidades "high": `deepmerge-ts` y `mysql2`, ambas arrastradas transitivamente por `@prisma/config`, que a su vez es una dependencia de la **CLI de `prisma`** (el paquete `prisma`, no `@prisma/client` ni `@prisma/adapter-libsql`). Se decidió **no** correr `npm audit fix --force` porque:

- El fix propuesto instala `prisma@6.19.3` — una **degradación** de la versión 7.x sobre la que está construido todo el setup actual (`prisma.config.ts`, driver adapters, la ruta de salida del cliente generado en `generated/prisma/`). Habría deshecho trabajo ya hecho y probablemente roto el build, a cambio de "arreglar" una dependencia que ni siquiera se usa en tiempo de ejecución.
- `prisma` (la CLI) es una **devDependency** — se usa para `prisma generate`/`prisma migrate dev` en la máquina de quien desarrolla, nunca se ejecuta en el servidor desplegado (`backend/package.json`, script `start`, solo corre `node dist/index.js`). El código vulnerable no llega a producción.
- `mysql2` es un driver para MySQL — este proyecto usa SQLite/Turso vía `@prisma/adapter-libsql` (ver [ADR-0001](0001-sqlite-via-prisma-como-base-de-datos.md)) y nunca se conecta a una base MySQL. La CLI de Prisma lo trae porque soporta múltiples motores de base de datos en general, no porque este proyecto lo necesite.

**Regla general para quien retome esto:** ante un reporte de `npm audit`, antes de correr `--force` (que puede degradar/romper dependencias core), conviene revisar con `npm audit` (sin `--force`) si la ruta vulnerable pasa por una dependencia que el proyecto realmente ejecuta en producción, o por una herramienta de desarrollo — el riesgo real no es el mismo. Vale la pena repetir `npm audit` cada tanto por si una futura versión de `prisma` resuelve esto sin necesidad de degradar.

## Alternativas consideradas

- **Migrar al flujo OAuth 1.0a de tres pasos de Trello** (que si incluye protecciones estándar): ya estaba anotado como mejora futura en §7.1, pero es un cambio bastante más grande que agregar un `state` propio, y no bloqueante para un portafolio de un solo usuario — se deja igual como mejora futura, no parte de este checklist.
- **Rate limiting por usuario autenticado en vez de por IP:** no aplica todavía — no hay sesión persistente del lado del servidor (ver el TODO en `boards.routes.ts`), así que la única señal disponible hoy es la IP.

## Consecuencias

- Ninguna variable de entorno nueva.
- Nueva dependencia: `express-rate-limit` (ver `backend/package.json`).
- Un desarrollador que reutilice `auth.routes.ts` como referencia para otro flujo de login debería mantener el patrón de `state` si ese flujo tampoco lo trae incorporado.
