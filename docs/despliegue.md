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

> **Hoy solo existe Producción** (diciembre de 2026): lo que se despliega lo usan
> personas de verdad. UAT queda descrito como una opción por si más adelante se
> quiere un ambiente de prueba aparte; donde la guía pide repetir un paso para UAT
> y Producción, basta con hacerlo una vez.

## 0. La idea central: un artefacto, muchos ambientes

El mismo código (el mismo commit) se despliega tal cual a UAT y a Producción. Lo
único que cambia entre un ambiente y otro son **variables de entorno**: qué base
de datos usar, a qué frontend vuelve Trello, qué clave de cifrado
usar. Nunca se edita código para "apuntarlo" a un ambiente — si en algún momento
sientes que necesitas hacer eso, es una señal de que algo se filtró como
hardcodeado y hay que sacarlo a una variable de entorno.

| | Dev (tu máquina) | UAT | Producción |
|---|---|---|---|
| Backend corre en | tu máquina (`npm run dev`) | Render (Web Service, free) | Render (Web Service, free) |
| Frontend corre en | tu máquina (`npm run dev`) | Render (Static Site, free) | Render (Static Site, free) |
| Base de datos | Postgres local (`npm run db:dev`) | Supabase (proyecto propio) | Supabase (proyecto propio, **distinto** del de UAT) |
| `ENCRYPTION_KEY` | una clave de dev | otra clave, distinta | otra clave, distinta |
| Se actualiza cuando | guardas un archivo (hot reload) | se hace push a `main` (auto-deploy) | tú decides, manualmente, tras probar en UAT |

**Por qué Render + Supabase:** ambos tienen una capa gratuita sin tarjeta de
crédito que alcanza para este proyecto, y ninguno exige administrar un servidor.
La elección de Supabase está en el [ADR-0009](adr/0009-postgres-en-supabase.md).

---

## 1. Prerrequisitos

- El repo de este proyecto ya está en GitHub (o GitLab/Bitbucket — Render soporta los tres).
- Cuenta gratuita en [Render](https://render.com) (puedes crearla con tu cuenta de GitHub, sin tarjeta).
- Cuenta gratuita en [Supabase](https://supabase.com/dashboard) (sin tarjeta).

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

## 2. Base de datos: crear los proyectos de Supabase

UAT y Producción necesitan **cada una su propio proyecto** en Supabase, para que
probar en UAT no pueda corromper datos de Producción. El plan gratis permite dos
proyectos activos.

Para cada ambiente:

1. En [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**, plan **Free**.
2. Genera la contraseña de la base y guárdala en un gestor de contraseñas.
3. Elige la región más cercana a la del backend en Render: cada pantalla hace varias consultas y la distancia se nota.
4. Desactiva la **Data API**. Solo el backend debe llegar a la base.
5. Pulsa **Connect** y copia la conexión **Session pooler**, la del puerto **5432**. La directa no sirve desde Render, porque usa IPv6, y la del puerto 6543 (Transaction pooler) no sirve para las migraciones.
6. Reemplaza `[YOUR-PASSWORD]` por la contraseña. Ese texto completo va en `POSTGRES_URL` (§3).

**Nunca pongas la conexión en un archivo del repo ni en un chat:** incluye la contraseña.

### 2.1 Migraciones

No hay que crear tablas a mano. `npm run build` termina con `prisma migrate deploy`
(script `postbuild`), que aplica las migraciones pendientes a la base de ese
ambiente. Si falla, Render cancela el despliegue y sigue corriendo la versión
anterior.

### 2.2 Pasar un ambiente de Turso a Supabase

1. Elige un momento en que nadie esté usando la app y detén los cronómetros abiertos: los que queden corriendo en Turso no pasan a Supabase.
2. En el backend de Render, **agrega** `POSTGRES_URL` y guarda. No toques `DATABASE_URL` ni `TURSO_AUTH_TOKEN`: la versión vieja los sigue usando, e ignora la variable nueva.
3. Despliega la versión nueva. Si el servicio tiene Auto-Deploy, ocurre solo al fusionar a `main`; si no, usa **Manual Deploy → Deploy latest commit**.
4. Haz el checklist de §7 en una tarjeta de prueba, porque los comentarios llegan al Trello real. Los totales empiezan en cero.
5. Copia las horas anteriores ([`historico.md`](historico.md)) y revísalas en Supabase.
6. Borra `DATABASE_URL` y `TURSO_AUTH_TOKEN` de Render.

**Si la versión nueva no funciona,** en el backend de Render, página **Deploys**, pulsa **Rollback** en el despliegue anterior a la fusión. Vuelve la versión con Turso, con sus variables, y las horas de antes siguen ahí. Ten en cuenta que:

- Las horas registradas en Supabase mientras tanto no pasan a Turso.
- Render apaga el Auto-Deploy al hacer Rollback. Se vuelve a prender en **Settings**.
- En el plan gratis, Render conserva el despliegue anterior 7 días. Después hay que revertir la fusión en GitHub, y para eso `DATABASE_URL` y `TURSO_AUTH_TOKEN` tienen que seguir en Render.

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
   | `POSTGRES_URL` | La conexión **Session pooler** de Supabase, con la contraseña puesta (paso 2) |
   | `TRELLO_API_KEY` | La misma API Key de Trello que usas en dev (es a nivel de aplicación, no cambia por ambiente ni por usuario final — ver §5) |
   | `TRELLO_API_SECRET` | Idem |
   | `JIRA_CLIENT_ID` / `JIRA_CLIENT_SECRET` | De la app registrada en Atlassian (§5.1). Sin ellas, Trello funciona y Jira avisa que no está lista |
   | `GOOGLE_SERVICE_ACCOUNT_KEY`, `HOURS_DRIVE_FOLDER_ID` y las de los reportes | Opcionales: ver [`reportes.md`](reportes.md) |
   | `ENCRYPTION_KEY` | Una clave **nueva y distinta** para cada ambiente — genera cada una con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` y nunca reutilices la de dev ni la de otro ambiente (ver [ADR-0006](adr/0006-cifrado-del-token-de-trello-en-reposo.md)) |
   | `FRONTEND_URL` | Al crear el backend todavía no existe el frontend — dejalo como `http://localhost:5173` de arranque y volvé a este paso para actualizarlo con la URL real una vez creado el Static Site (§4). No te saltes ese regreso: es a donde vuelve Trello después de autorizar, y si no empieza con `https://` la cookie de sesión queda sin protección. |
   | `PORT` | **No la agregues.** Render inyecta su propia `PORT` y controla el binding del puerto — setearla a mano puede romper el enrutamiento. `env.ts` ya lee `process.env.PORT` sin que haga falta declararla vos. |

   Si vas a copiar variables de tu `.env` local con la opción "Add from .env"
   de Render: no lo hagas con el archivo tal cual — varios valores difieren por
   ambiente (`POSTGRES_URL`, `ENCRYPTION_KEY`,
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
5. **Environment Variables:** ninguna. (`VITE_API_URL` se usó hasta diciembre de 2026.)

6. **Reglas de reescritura (obligatorias).** En **Redirects/Rewrites**, agrega estas dos, en este orden:

   | Source | Destination | Action |
   |---|---|---|
   | `/api/*` | `https://<URL del backend de este ambiente>/api/*` | **Rewrite** |
   | `/*` | `/index.html` | **Rewrite** (no "Redirect" — son dos acciones distintas en el menú) |

   **La primera** hace que el navegador vea la página y la API en un solo dominio,
   que es lo que necesita la cookie de sesión ([ADR-0010](adr/0010-sesiones-en-el-servidor-y-uso-en-equipo.md)).
   Para comprobarla, abre `https://<URL del frontend>/api/auth/trello/authorize-url`:
   debe verse un texto que empieza con `{"url":`. Si aparece la app, la regla
   quedó después de `/*`.

   **La segunda** es para las rutas del frontend.
   Esta app usa rutas del lado del cliente (React Router) — por ejemplo
   `/auth/callback`, a la que Trello redirige después del login. Un Static
   Site de Render por defecto busca un archivo físico en esa ruta, no lo
   encuentra (solo existe `index.html`) y devuelve **"Not Found"** — el login
   con Trello se completa del lado de Trello, pero la app nunca llega a
   procesarlo.

   Las reglas se aplican al instante, sin necesidad de un build nuevo.

7. Auto-Deploy: mismo criterio que el backend — automático en UAT, manual en Producción.

Con la URL pública del frontend (algo como
`https://p3-timetracker-uat.onrender.com`), volvé al backend de ese mismo
ambiente (§3, paso 7) y completá `FRONTEND_URL` con ese valor exacto — es a
donde vuelve Trello después de autorizar.
Guardar ese cambio dispara un redeploy automático del backend; esperá a que
termine antes de probar el login end-to-end.

**Para volver a una versión anterior,** haz Rollback en el frontend **y** en el
backend: versiones distintas de uno y otro pueden no entenderse. Las reglas de
reescritura pueden quedarse.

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

## 5.1 Jira: registrar la app en Atlassian

Se hace una sola vez, en la [consola de Atlassian](https://developer.atlassian.com/console/myapps/):

1. **Create → OAuth 2.0 integration**. Si pregunta el tipo de permiso, **Account-level**.
2. **Permissions → Jira API → Add → Configure → Classic scopes**: `read:jira-work`, `write:jira-work` y `read:jira-user`.
3. **Authorization → OAuth 2.0 (3LO)**: el Callback URL es `<FRONTEND_URL>/auth/jira/callback`, exacto.
4. **Settings**: copia el Client ID y el Secret a `JIRA_CLIENT_ID` y `JIRA_CLIENT_SECRET` en el backend de Render.
5. **Distribution → Edit → Sharing**: hasta activarlo, solo puede entrar quien registró la app. Si pide una política de privacidad, es `<FRONTEND_URL>/privacy`. La app no guarda datos personales de Atlassian ([ADR-0013](adr/0013-conexion-con-jira.md)).

El sitio de Jira debe tener activo el seguimiento de tiempo. Si al entrar Atlassian dice que un administrador debe autorizar la app, lo resuelve el administrador del sitio.

---

## 6. Resumen de variables de entorno por ambiente

| Variable | Dev | UAT | Producción |
|---|---|---|---|
| `POSTGRES_URL` | la de `.env.example` | Session pooler del proyecto de UAT | Session pooler del proyecto de Producción |
| `SHADOW_POSTGRES_URL` | la de `.env.example` | (no se define) | (no se define) |
| `TRELLO_API_KEY` / `TRELLO_API_SECRET` | igual en los 3 ambientes (a nivel app, no por usuario) | | |
| `JIRA_CLIENT_ID` / `JIRA_CLIENT_SECRET` | una app de Atlassian por ambiente, porque cada una tiene su Callback URL | | |
| `ENCRYPTION_KEY` | clave de dev | clave propia de UAT | clave propia de Producción — **las 3 distintas, nunca compartidas** |
| `FRONTEND_URL` (backend) | `http://localhost:5173` | URL del Static Site de UAT | URL del Static Site de Producción |
| `PORT` | (no se define — la usa `npm run dev` por defecto) | (no se define — Render la inyecta) | (no se define — Render la inyecta) |

---

## 7. Checklist de humo post-deploy

Después de cada deploy a UAT o Producción, antes de darlo por bueno:

- [ ] Abrir la URL del frontend → aparece la pregunta "Where do you keep your tasks?", con Trello y Jira. EN, FR y ES cambian todos los textos.
- [ ] Elegir Trello → completa el flujo de autorización → vuelve a la app ya logueado (si la pantalla queda "pensando" más de un minuto, revisá primero si es el cold start del free tier — ver §8 — antes de asumir que algo está roto).
- [ ] La lista de tableros carga (confirma que el backend llega a Supabase).
- [ ] Entrar a un tablero → las tarjetas cargan con su tiempo acumulado (probablemente 0 la primera vez).
- [ ] "Iniciar cronómetro" en una tarjeta de prueba → esperar **al menos 60-90 segundos reales** (no unos pocos segundos) → "Detener y guardar" → el total sube y aparece el comentario de auditoría en la tarjeta de Trello real, en el idioma elegido. Nota: la duración se redondea al minuto más cercano (una sesión de prueba de pocos segundos redondea a `+00h 00m` — es el comportamiento esperado, no un error; para ver el acumulado subir de forma clara, la sesión de prueba tiene que durar 30 segundos o más).
- [ ] "Corregir mi tiempo" con un motivo → tu tiempo se reemplaza por el valor indicado (no se suma), y el de otras personas no cambia.
- [ ] Lo mismo eligiendo Jira: aparecen tus proyectos, y al detener el cronómetro se ve el tiempo en el registro de trabajo de la actividad.
- [ ] "Cerrar sesión" → vuelve al inicio, y al abrir `/boards` pide entrar de nuevo.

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
- **Supabase (free):** 500 MB de base y dos proyectos activos. **Pausa el proyecto
  tras una semana con poca actividad**; avisa por correo y se reactiva desde su
  panel con los datos intactos. Mientras está pausado, la app no funciona. No
  incluye copias de seguridad.
- Ninguno de los dos pide tarjeta de crédito para el free tier, así que no hay
  riesgo de un cobro sorpresa por quedarte inactivo — en el peor caso, el
  servicio se suspende hasta el próximo ciclo, no te cobra.

---

## 9. Problemas comunes

| Síntoma | Causa probable |
|---|---|
| `Cannot find module '../generated/prisma/client.js'` en el build de Render | Falta `npx prisma generate` en el Build Command (§3) |
| `error TS6059: ... is not under 'rootDir'` en el build de Render | El cliente de Prisma se generó fuera de `src/` — ya corregido en `schema.prisma` (el `output` del generador apunta a `src/generated/prisma`, adentro de `rootDir`); si volvés a ver esto es porque alguien cambió esa ruta de vuelta hacia afuera de `src/`. Correr `npm run build` localmente antes de un push lo detecta antes que Render (§3). |
| El build de Render falla con un mensaje sobre `POSTGRES_URL` | Falta la variable o se copió mal; el mensaje dice qué corregir (§2) |
| El build falla en `prisma migrate deploy` con `P1000` o `password authentication failed` | La contraseña de `POSTGRES_URL` no es la del proyecto. Se puede generar otra en Supabase, en Database Settings |
| Todo responde error 500 después de días sin uso | Supabase pausó el proyecto por inactividad: reactívalo desde su panel (§8) |
| Después de aceptar en Trello ("Allow"), la página muestra **"Not Found"** | Falta la regla de Redirects/Rewrites (`/*` → `/index.html`, Rewrite) en el Static Site del frontend (§4) |
| Login funciona en dev pero no en UAT/Producción | Falta agregar el dominio a Allowed Origins en Trello (§5) — recordá que esto se configura una vez por dominio, no por usuario |
| Después de autorizar en Trello, la app dice que el navegador no guardó la sesión, o vuelve al inicio | Falta la regla `/api/*` o está después de `/*` (§4), o el navegador tiene bloqueadas las cookies |
| Al conectar aparece "Something went wrong on our side" y el backend no muestra errores | Lo mismo: `/api/*` no llega al backend y Render responde con la página (§4) |
| Atlassian muestra un error de `redirect_uri` al elegir Jira | El Callback URL no es exactamente `<FRONTEND_URL>/auth/jira/callback` (§5.1) |
| Al volver de Atlassian la app dice que Jira no está disponible | El Client ID o el Secret están mal copiados; el log del backend dice `invalid_client` o similar |
| La primera carga (o el primer clic en Trello) tarda 50 segundos o más | Comportamiento normal del free tier de Render tras 15 min sin tráfico (§8) — esperá antes de asumir que algo falló |
| `git status` muestra archivos sin subir después de haber hecho `commit`/`push` | Casi seguro que esos comandos se corrieron desde `backend/` o `frontend/` en vez de la raíz del repo — `git add`/`commit`/`push` siempre desde la raíz (§1.1); verificá con `pwd` |
| El cronómetro visual muestra brevemente un número negativo antes de acomodarse | Cosmético — puede pasar por una fracción de segundo entre que se registra el inicio y el primer tic del reloj visual; ya está resuelto acotando el cálculo a un mínimo de 0 (`formatClock` en `format.ts`). El dato real (el que se guarda y audita) siempre lo calcula el servidor, nunca este reloj visual |
| Al probar el cronómetro varias veces seguidas, el acumulado no sube tanto como se esperaba | Diseño esperado: la duración se redondea al minuto más cercano (`Math.round`), así que una sesión de prueba de menos de 30 segundos suma `+0m`. No es una pérdida de datos — probá con sesiones de 30+ segundos para ver el acumulado subir de forma clara |
