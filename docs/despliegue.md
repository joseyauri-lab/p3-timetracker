# Guía de despliegue — Dev, UAT y Producción

Esta guía asume que quien la sigue **no desplegó nunca este proyecto** y no tiene
más contexto que este archivo, [`docs/arquitectura-y-requisitos.md`](arquitectura-y-requisitos.md)
y las [ADRs](adr/README.md). Para poner el proyecto a correr en tu propia máquina
(ambiente de **desarrollo**), usa [`docs/guia-puesta-en-marcha.md`](guia-puesta-en-marcha.md) —
este documento cubre **UAT y Producción**, que (como observó el autor del proyecto)
son casi idénticos entre sí: la única diferencia real es *qué base de datos y qué
dominio usa cada uno*, nunca el código.

Esta versión de la guía incorpora, paso por paso y no como notas aparte, todo lo
que salió a la luz al hacer el primer despliegue real a UAT — el objetivo es que
repetir el proceso para Producción (o para cualquier proyecto futuro con esta
misma arquitectura) no tropiece dos veces con lo mismo.

## 0. La idea central: un artefacto, muchos ambientes

El mismo código (el mismo commit) se despliega tal cual a UAT y a Producción. Lo
único que cambia entre un ambiente y otro son **variables de entorno**: qué base
de datos usar, qué dominio de frontend aceptar en CORS, qué clave de cifrado
usar. Nunca se edita código para "apuntarlo" a un ambiente — si en algún momento
sientes que necesitas hacer eso, es una señal de que algo se filtró como
hardcodeado y hay que sacarlo a una variable de entorno.

| | Dev (tu máquina) | UAT | Producción |
|---|---|---|---|
| Backend corre en | tu máquina (`npm run dev`) | Render (Web Service, free) | Render (Web Service, free) |
| Frontend corre en | tu máquina (`npm run dev`) | Render (Static Site, free) | Render (Static Site, free) |
| Base de datos | archivo SQLite local | Turso (base propia) | Turso (base propia, **distinta** de la de UAT) |
| `ENCRYPTION_KEY` | una clave de dev | otra clave, distinta | otra clave, distinta |
| Se actualiza cuando | guardas un archivo (hot reload) | se hace push a `main` (auto-deploy) | tú decides, manualmente, tras probar en UAT |

**Por qué Render + Turso y no otra cosa:** ambos tienen una capa gratuita real
(sin tarjeta de crédito, sin "free trial" con vencimiento) que alcanza de sobra
para el tráfico de un proyecto de portafolio de un solo usuario. Fly.io se
descartó porque dejó de tener capa gratuita real; un VPS ($4–6/mes) es más
barato que "gratis + límites" en papel, pero exige administrar Linux, Nginx,
certificados TLS y actualizaciones de sistema operativo tú mismo — más
fricción de la que un desarrollador junior necesita para su primer despliegue.
Render + Turso es "`git push` y listo" en ambos extremos (backend y base de
datos).

---

## 1. Prerrequisitos

- El repo de este proyecto ya está en GitHub (o GitLab/Bitbucket — Render soporta los tres).
- Cuenta gratuita en [Render](https://render.com) (puedes crearla con tu cuenta de GitHub, sin tarjeta).
- Cuenta gratuita en [Turso](https://turso.tech) (sin tarjeta).
- CLI de Turso instalada localmente (solo hace falta en tu máquina, no en Render):

  ```bash
  curl -sSfL https://get.tur.so/install.sh | bash
  turso auth login
  ```

### 1.1 Disciplina de Git antes de empezar (importante)

Este proyecto tiene dos subcarpetas (`backend/`, `frontend/`) además de archivos
en la raíz (`docs/`, `README.md`, `.gitignore`). `git add`, `git commit` y
`git push` operan sobre **el directorio en el que estás parado**, no sobre todo
el repo — si corres `git add .` estando dentro de `backend/`, vas a "confirmar"
únicamente los cambios de esa subcarpeta, y todo lo demás queda sin subir **sin
ningún mensaje de error que lo avise**. Esto pasó en el despliegue real de este
proyecto: una sesión entera de cambios en `docs/`, `.gitignore`, el frontend y
un ADR quedó únicamente en la máquina local durante horas, dándose por
"ya subida" hasta que un `git status` desde la raíz mostró lo contrario.

Regla simple para todo este documento: **antes de cualquier `git add`, corré
`pwd` y confirmá que estás en la raíz del repo** (la carpeta que contiene
`backend/`, `frontend/` y `docs/` al mismo nivel). Si no es así, `cd ..` hasta
llegar ahí. Después de cualquier `git commit`, corré `git status` desde la raíz
antes de asumir que "ya quedó todo subido".

---

## 2. Base de datos: crear las bases de Turso

UAT y Producción necesitan **cada una su propia base de datos** en Turso —
nunca comparten una, para que probar en UAT no pueda corromper datos de
Producción. Dev sigue usando el archivo SQLite local (`prisma/dev.db`), no
necesita Turso.

```bash
# Una base por ambiente — los nombres son un ejemplo, usa los que prefieras
turso db create p3-timetracker-uat
turso db create p3-timetracker-prod
```

Al crear la base, el asistente puede preguntar algo como *"Run this database on
TursoDB, the Rust rewrite of SQLite. Enables concurrent writes, and more."* —
dejalo **desactivado**. Es un motor nuevo (en preview, lanzado 2026), con su
propia librería cliente (`@tursodatabase/serverless`) que no es compatible con
el adaptador que usa este proyecto (`@prisma/adapter-libsql`), y no aporta nada
para una app de un solo usuario concurrente. El motor libSQL estándar (la
opción por defecto, sin el toggle) es el correcto acá.

Para cada una, necesitas dos valores que van a variables de entorno en Render:

```bash
# La URL de conexión (empieza con libsql://) — esto va en DATABASE_URL
turso db show p3-timetracker-uat --url
turso db show p3-timetracker-prod --url

# Un token de autenticación — esto va en TURSO_AUTH_TOKEN
# (--expiration never porque es para un servicio de backend de larga duración,
# no para un usuario humano; si prefieres rotarlos periódicamente, usa por
# ejemplo --expiration 90d y recuerda renovarlo en Render antes de que venza)
turso db tokens create p3-timetracker-uat --expiration never
turso db tokens create p3-timetracker-prod --expiration never
```

Guarda estos 4 valores (2 URLs + 2 tokens) en un lugar seguro (un gestor de
contraseñas) — los vas a pegar en Render en el paso 3. **Nunca los pongas en un
archivo dentro del repo.**

### 2.1 Aplicar el esquema (migraciones) a cada base

Esto es un punto donde es fácil trabarse, así que se explica en detalle: **Prisma
Migrate no corre directamente contra Turso** (`prisma migrate deploy` está
pensado para bases de datos a las que Prisma se conecta con su propio driver,
y Turso no lo soporta todavía para el flujo de migraciones — sí para leer/escribir
datos, que es lo que hace la app en tiempo de ejecución vía `@prisma/adapter-libsql`).
El camino que sí funciona es: generar el SQL de la migración localmente (contra
tu SQLite de desarrollo, que es lo que ya haces) y aplicar ese SQL a Turso a
mano, desde el dashboard de Turso (pestaña de consola/SQL de la base) o con su CLI.

```bash
# 1. En tu máquina, si aún no generaste la migración inicial:
cd backend
npx prisma migrate dev --name init
# Esto crea backend/prisma/migrations/<timestamp>_init/migration.sql

# 2. Aplica ESE MISMO archivo .sql a cada base de Turso:
turso db shell p3-timetracker-uat < prisma/migrations/<timestamp>_init/migration.sql
turso db shell p3-timetracker-prod < prisma/migrations/<timestamp>_init/migration.sql
```

Si preferís copiar y pegar el SQL directamente en la consola web de Turso en
vez de usar la CLI, **copiá el contenido tal cual está en el archivo
`migration.sql` real del proyecto** — no lo reescribas de memoria ni uses una
versión de un ejemplo o de una guía anterior: el esquema evoluciona (columnas,
constraints, nombres) y una versión desactualizada crea tablas que no calzan
con lo que el código espera, dando errores confusos más adelante (típicamente
`no such column` o `no such table` recién cuando la app intenta usarlas, no en
el momento de crear la tabla).

**No sigas al paso 3 sin verificar esto:** entrá al dashboard de Turso, abrí la
base, andá a la pestaña de tablas/datos y confirmá que **las 4 tablas existen**
(`users`, `boards_cache`, `cards_cache`, `time_entries`). Es un paso de 30
segundos que evita un error bastante más confuso más adelante: si saltás
directo a desplegar el backend sin aplicar el SQL, todo el resto del despliegue
(build, deploy, login con Trello) puede salir perfecto, y el error recién
aparece cuando alguien intenta usar la app de verdad — un
`SQLite error: no such table: main.users` en los logs del backend, en el peor
momento posible para diagnosticarlo (con todo lo demás ya dado por bueno).

Cada vez que en el futuro cambies `schema.prisma` y corras `prisma migrate dev`
para generar una nueva carpeta de migración, repite este paso con el `.sql`
nuevo contra UAT primero y, cuando lo hayas verificado ahí, contra Producción.
Es un paso manual — para el volumen de cambios de este proyecto no se justifica
automatizarlo, pero si el proyecto creciera, esto es lo primero que se
llevaría a un pipeline de CI/CD.

---

## 3. Backend en Render (un Web Service por ambiente)

Repite esto dos veces — una para UAT, otra para Producción. Son dos servicios
de Render completamente separados, aunque apunten al mismo repo.

**Antes de desplegar, corré el build localmente:** `npm run dev` (con `tsx`)
compila archivo por archivo y **no** valida que todo el proyecto respete
`rootDir` en `tsconfig.json` — el build real de Render usa `tsc` (vía
`npm run build`), que sí lo exige, y falla con
`error TS6059: ... is not under 'rootDir'` si, por ejemplo, el cliente de
Prisma generado (`generator client { output = ... }` en `schema.prisma`) queda
fuera de `src/`. En este proyecto ya está corregido (el `output` apunta a
`src/generated/prisma`), pero si en algún momento modificás esa ruta, corré
`npm run build` en tu máquina antes de hacer push — es la única forma de
detectar este tipo de error antes de que lo haga Render, un paso más tarde.

1. En el dashboard de Render → **New → Web Service** → conecta el repo de GitHub.
2. **Root Directory:** `backend` (así Render corre todo relativo a esa carpeta, sin que los comandos necesiten repetir la ruta). En el formulario, Render muestra esto como el prefijo fijo `backend/ $` delante de los campos de comando — no es parte del comando, no lo borres ni lo repitas; solo escribí lo que va después.
3. **Runtime:** Node.
4. **Build Command:**
   ```
   npm install && npx prisma generate && npm run build
   ```
   El `npx prisma generate` es fácil de olvidar y el síntoma si falta es
   confuso (`Cannot find module '../generated/prisma/client.js'`) — Render
   instala dependencias limpias en cada build, así que el cliente de Prisma
   generado nunca "ya está ahí" como podría estarlo en tu máquina.
5. **Start Command:** `npm start` (ejecuta `node dist/index.js`, definido en `backend/package.json`).
6. **Instance Type:** Free.
7. **Environment Variables** — agrega estas (los valores de UAT y Producción son distintos entre sí; ver la tabla completa en §6):

   | Variable | De dónde sale |
   |---|---|
   | `DATABASE_URL` | La URL `libsql://...` de `turso db show` (paso 2) |
   | `TURSO_AUTH_TOKEN` | El token de `turso db tokens create` (paso 2) |
   | `TRELLO_API_KEY` | La misma API Key de Trello que usas en dev (es a nivel de aplicación, no cambia por ambiente ni por usuario final — ver §5) |
   | `TRELLO_API_SECRET` | Idem |
   | `ENCRYPTION_KEY` | Una clave **nueva y distinta** para cada ambiente — genera cada una con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` y nunca reutilices la de dev ni la de otro ambiente (ver [ADR-0006](adr/0006-cifrado-del-token-de-trello-en-reposo.md)) |
   | `FRONTEND_URL` | Al crear el backend todavía no existe el frontend — dejalo como `http://localhost:5173` de arranque y volvé a este paso para actualizarlo con la URL real una vez creado el Static Site (§4). No te saltes ese regreso: mientras quede el placeholder, CORS va a rechazar cualquier request real del frontend desplegado. |
   | `PORT` | **No la agregues.** Render inyecta su propia `PORT` y controla el binding del puerto — setearla a mano puede romper el enrutamiento. `env.ts` ya lee `process.env.PORT` sin que haga falta declararla vos. |

   Si vas a copiar variables de tu `.env` local con la opción "Add from .env"
   de Render: no lo hagas con el archivo tal cual — varios valores difieren por
   ambiente (`DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ENCRYPTION_KEY`,
   `FRONTEND_URL`) y tu `.env` de dev probablemente tiene un `PORT`, que acá no
   debe existir. Es más seguro cargar cada variable a mano siguiendo la tabla
   de arriba.

8. **Auto-Deploy:**
   - En el servicio de **UAT**: déjalo en automático sobre la rama `main` — cada push se refleja ahí solo, es tu ambiente de prueba constante.
   - En el servicio de **Producción**: desactívalo (o usa "Deploy on Git push" apagado) — vas a desplegar a Producción a mano, con el botón "Manual Deploy → Deploy latest commit", solo después de haber probado ese mismo commit en UAT. Esto es lo que hace que "promover a producción" sea una decisión explícita y no un efecto secundario de hacer push.

Al terminar el primer deploy, Render te da una URL pública tipo
`https://p3-timetracker-backend-uat.onrender.com` — la vas a necesitar en el paso 4 (frontend) y en el paso 5 (Trello). Puedes confirmar que quedó arriba visitando `<esa URL>/health`, que debería responder `{"status":"ok"}`.

---

## 4. Frontend en Render (un Static Site por ambiente)

También dos veces — UAT y Producción.

1. **New → Static Site** → mismo repo.
2. **Root Directory:** `frontend`.
3. **Build Command:** `npm install && npm run build`
4. **Publish Directory:** `dist`
5. **Environment Variables:**

   | Variable | Valor |
   |---|---|
   | `VITE_API_URL` | La URL pública del backend de ESE MISMO ambiente (§3) |

   Importante: Vite "hornea" (inlinea) estas variables **en el momento del
   build**, no las lee en tiempo de ejecución como el backend — si cambias
   `VITE_API_URL` en Render después de un deploy, no alcanza con reiniciar el
   servicio, hay que disparar un nuevo build para que el valor nuevo quede
   dentro del HTML/JS generado.

6. **Regla de reescritura para las rutas del frontend (obligatorio, no es opcional):**
   Esta app usa rutas del lado del cliente (React Router) — por ejemplo
   `/auth/callback`, a la que Trello redirige después del login. Un Static
   Site de Render por defecto busca un archivo físico en esa ruta, no lo
   encuentra (solo existe `index.html`) y devuelve **"Not Found"** — el login
   con Trello se completa del lado de Trello, pero la app nunca llega a
   procesarlo. Antes de dar el frontend por terminado, andá a la sección
   **"Redirects/Rewrites"** del servicio y agregá:

   | Source | Destination | Action |
   |---|---|---|
   | `/*` | `/index.html` | **Rewrite** (no "Redirect" — son dos acciones distintas en el menú) |

   Se aplica al instante, sin necesidad de un build nuevo.

7. Auto-Deploy: mismo criterio que el backend — automático en UAT, manual en Producción.

Con la URL pública del frontend (algo como
`https://p3-timetracker-uat.onrender.com`), volvé al backend de ese mismo
ambiente (§3, paso 7) y completá `FRONTEND_URL` con ese valor exacto — es lo
que usa `cors()` en `backend/src/app.ts` para decidir qué origen aceptar.
Guardar ese cambio dispara un redeploy automático del backend; esperá a que
termine antes de probar el login end-to-end.

---

## 5. Trello: Allowed Origins por ambiente

Trello valida, para el flujo de login (`docs/arquitectura-y-requisitos.md` §7.1),
que el dominio que hace la petición esté en la lista de **Allowed Origins** de
tu API Key (`trello.com/app-key`). Cada dominio nuevo tiene que agregarse ahí a
mano:

- `http://localhost:5173` (dev — probablemente ya estaba)
- `https://p3-timetracker-uat.onrender.com` (o el dominio real que te asignó Render para UAT)
- `https://p3-timetracker-prod.onrender.com` (o el dominio real de Producción, o tu dominio propio si conectaste uno)

**Esto es una configuración de la aplicación, no de cada usuario.** La API Key
identifica a *este proyecto*, no a una persona — la configurás una única vez
(vos, como dueño del proyecto) para cada dominio nuevo que exista. Cualquier
otra persona que use la app después no necesita tocar nada acá: entra a la URL
del frontend, hace clic en "Conectar con Trello", ve la pantalla de
autorización con **su propia cuenta**, y al aceptar Trello le entrega un token
personal — el mismo mecanismo de siempre, solo que autorizado con sus propias
credenciales. Lo único que rompe el login para un usuario nuevo por este lado
es que el *dominio* desde el que entra no esté en esta lista, algo que se
arregla una vez y sirve para todos.

Si te saltas este paso, el síntoma es específico y confuso si no sabes qué
buscar: el redirect de login de Trello funciona, pero el token nunca llega
de vuelta a la app — vale la pena revisarlo primero si el login falla solo en
UAT/Producción y no en dev.

---

## 6. Resumen de variables de entorno por ambiente

| Variable | Dev | UAT | Producción |
|---|---|---|---|
| `DATABASE_URL` | `file:./prisma/dev.db` | `libsql://...uat...turso.io` | `libsql://...prod...turso.io` |
| `TURSO_AUTH_TOKEN` | *(vacío)* | token de la base de UAT | token de la base de Producción |
| `TRELLO_API_KEY` / `TRELLO_API_SECRET` | igual en los 3 ambientes (a nivel app, no por usuario) | | |
| `ENCRYPTION_KEY` | clave de dev | clave propia de UAT | clave propia de Producción — **las 3 distintas, nunca compartidas** |
| `FRONTEND_URL` (backend) | `http://localhost:5173` | URL del Static Site de UAT | URL del Static Site de Producción |
| `VITE_API_URL` (frontend) | `http://localhost:3001` | URL del backend de UAT | URL del backend de Producción |
| `PORT` | (no se define — la usa `npm run dev` por defecto) | (no se define — Render la inyecta) | (no se define — Render la inyecta) |

---

## 7. Checklist de humo post-deploy

Después de cada deploy a UAT o Producción, antes de darlo por bueno:

- [ ] Abrir la URL del frontend → aparece la pantalla de login (no una pantalla en blanco ni un error de CORS en la consola del navegador).
- [ ] "Conectar con Trello" → completa el flujo de autorización → vuelve a la app ya logueado (si la pantalla queda "pensando" más de un minuto, revisá primero si es el cold start del free tier — ver §8 — antes de asumir que algo está roto).
- [ ] La lista de tableros carga (confirma que `DATABASE_URL`/`TURSO_AUTH_TOKEN` están bien y que la migración se aplicó — si la tabla no existe, esto falla con un error 500).
- [ ] Entrar a un tablero → las tarjetas cargan con su tiempo acumulado (probablemente 0 la primera vez).
- [ ] "Contabilizar" en una tarjeta de prueba → esperar **al menos 60-90 segundos reales** (no unos pocos segundos) → "Detener" → el acumulado sube y aparece el comentario de auditoría en la tarjeta de Trello real. Nota: la duración se redondea al minuto más cercano (una sesión de prueba de pocos segundos redondea a `+00h 00m` — es el comportamiento esperado, no un error; para ver el acumulado subir de forma clara, la sesión de prueba tiene que durar 30 segundos o más).
- [ ] "Actualizar" con una justificación → el acumulado se reemplaza por el valor indicado (no se suma).

---

## 8. Costos y límites a vigilar (para que "gratis" siga siendo gratis)

- **Render (free):** 750 horas de instancia gratis por mes, compartidas entre
  todos los servicios free de tu cuenta. Un servicio inactivo por 15 minutos
  se "duerme" (el primer request después tarda ~50 segundos o más en responder
  mientras despierta — esto aplica por igual al backend y, en menor medida, al
  Static Site del frontend) — para el tráfico bajo y esporádico de un
  portafolio, esto normalmente significa que ni UAT ni Producción llegan a
  sumar 750 horas/mes entre ambos, porque pasan casi todo el tiempo dormidos.
  Si en algún momento ambos estuvieran despiertos las 24 horas del mes, sí
  superarías el pool compartido (2 × 730h > 750h) y Render empezaría a
  suspender servicios hasta el mes siguiente — vale la pena revisarlo en el
  dashboard de Render de vez en cuando si el uso creciera.
- **Turso (free):** 5GB de almacenamiento, 500M de lecturas de fila y 10M de
  escrituras de fila por mes — muy por encima de lo que una app de un solo
  usuario puede generar.
- Ninguno de los dos pide tarjeta de crédito para el free tier, así que no hay
  riesgo de un cobro sorpresa por quedarte inactivo — en el peor caso, el
  servicio se suspende hasta el próximo ciclo, no te cobra.

---

## 9. Problemas comunes

| Síntoma | Causa probable |
|---|---|
| `Cannot find module '../generated/prisma/client.js'` en el build de Render | Falta `npx prisma generate` en el Build Command (§3) |
| `error TS6059: ... is not under 'rootDir'` en el build de Render | El cliente de Prisma se generó fuera de `src/` — ya corregido en `schema.prisma` (el `output` del generador apunta a `src/generated/prisma`, adentro de `rootDir`); si volvés a ver esto es porque alguien cambió esa ruta de vuelta hacia afuera de `src/`. Correr `npm run build` localmente antes de un push lo detecta antes que Render (§3). |
| `SQLite error: no such table: main.users` (u otra tabla) en los logs del backend | La migración no se aplicó a esa base de Turso, o se aplicó con un SQL desactualizado — reaplicá el `.sql` real del proyecto y verificá las 4 tablas en el dashboard de Turso (§2.1) |
| Después de aceptar en Trello ("Allow"), la página muestra **"Not Found"** | Falta la regla de Redirects/Rewrites (`/*` → `/index.html`, Rewrite) en el Static Site del frontend (§4) |
| Login funciona en dev pero no en UAT/Producción | Falta agregar el dominio a Allowed Origins en Trello (§5) — recordá que esto se configura una vez por dominio, no por usuario |
| Error de CORS en la consola del navegador | `FRONTEND_URL` del backend no coincide exactamente con la URL real del frontend (con o sin `www`, con o sin `/` final), o todavía tiene el placeholder `localhost` (§3) |
| El frontend sigue llamando a `localhost:3001` tras el deploy | `VITE_API_URL` se agregó/cambió después del build — hace falta un build nuevo, no solo reiniciar (§4) |
| La primera carga (o el primer clic en "Conectar con Trello") tarda 50 segundos o más | Comportamiento normal del free tier de Render tras 15 min sin tráfico (§8) — esperá antes de asumir que algo falló |
| `git status` muestra archivos sin subir después de haber hecho `commit`/`push` | Casi seguro que esos comandos se corrieron desde `backend/` o `frontend/` en vez de la raíz del repo — `git add`/`commit`/`push` siempre desde la raíz (§1.1); verificá con `pwd` |
| El cronómetro visual muestra brevemente un número negativo antes de acomodarse | Cosmético — puede pasar por una fracción de segundo entre que se registra el inicio y el primer tic del reloj visual; ya está resuelto acotando el cálculo a un mínimo de 0 (`TimerModal.tsx`). El dato real (el que se guarda y audita) siempre lo calcula el servidor, nunca este reloj visual |
| Al probar el cronómetro varias veces seguidas, el acumulado no sube tanto como se esperaba | Diseño esperado: la duración se redondea al minuto más cercano (`Math.round`), así que una sesión de prueba de menos de 30 segundos suma `+0m`. No es una pérdida de datos — probá con sesiones de 30+ segundos para ver el acumulado subir de forma clara |
