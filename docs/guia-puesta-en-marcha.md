# Guía de puesta en marcha, paso a paso — P3-TimeTracker

Esta guía asume que ya hiciste la puesta en marcha de Git (ver `docs/guia-git-paso-a-paso.md`) pero es tu primera vez corriendo el código del proyecto. Ver también `docs/glosario-tecnico.md` para los términos.

---

## 0. El cambio de chip: documentos vs. código

Hasta la guía de Git, todo lo que manejamos eran **documentos** (`.md`, `README`, `LICENSE`) — cosas que se leen, como un Word. Se suben a GitHub y ya, no "hacen" nada por sí solos.

Lo que sigue es distinto: es **código que hay que ejecutar** para que haga algo, como un programa. Para eso la computadora necesita una herramienta instalada — Node.js (ver glosario) — igual que necesitas Word instalado para abrir un `.docx`.

## 0.1 Backend y frontend, con una analogía

Piensa en un restaurante:

- **Backend = la cocina.** No la ves, no tiene pantalla. Habla con Trello, hace los cálculos de tiempo y guarda todo en la base de datos. Se "prende" con un comando en una terminal, que se queda abierta corriendo.
- **Frontend = el salón**, lo que el cliente ve. Es la pantalla con los botones "Contabilizar"/"Actualizar" que vas a ver **en tu navegador**, como una página web. Cuando haces clic, por detrás le manda el pedido a la cocina.

**Para que la app funcione necesitas la cocina Y el salón prendidos al mismo tiempo — dos ventanas de terminal abiertas a la vez.** No es que una reemplace a la otra.

## 0.2 Regla de oro (la misma que en la guía de Git)

Un comando a la vez, confirmando el resultado antes de seguir con el siguiente. No pegues bloques de varias líneas juntas.

---

## 1. Instalar Node.js

1. nodejs.org → botón **LTS** (no "Current").
2. Ejecuta el instalador, **Next** a todo con las opciones por defecto.
3. **Cierra y vuelve a abrir la terminal** — igual que con Git, la ventana que ya tenías abierta no se entera de la instalación nueva.
4. Verifica, un comando a la vez:
   ```
   node -v
   ```
   ```
   npm -v
   ```
   Ambos deben responder con un número de versión.

## 2. Preparar el backend (la cocina)

**2.1 — Muévete a la carpeta:**
```
cd "/d/jlye/OneDrive/PortafolioIT/P3-TimeTracker/backend"
```

**2.2 — Confirma que estás ahí:**
```
pwd
```

**2.3 — Descarga las piezas internas del backend** (puede tardar 1-2 minutos y mostrar mucho texto — es normal):
```
npm install
```

**Si al final ves un aviso "install-scripts... not yet covered by allowScripts"** (npm bloqueando por seguridad que ciertos paquetes terminen de instalarse — ver §"Errores comunes" más abajo), apruébalos así, un paquete a la vez:
```
npm install-scripts approve @prisma/engines
npm install-scripts approve esbuild
npm install-scripts approve prisma
```
(cada uno en su propio Enter, no pegados) y luego repite `npm install` una vez más para que esos scripts recién aprobados terminen de correr.

**2.4 — Crea tu archivo de configuración privado** (nunca se sube a GitHub, ya está en `.gitignore`):
```
cp .env.example .env
```
Ese archivo `.env` es donde más adelante van tu API Key/Secret de Trello. Por ahora puedes dejarlo con los valores de ejemplo para las primeras pruebas.

**2.5 — Genera el cliente de la base de datos:**
```
npm run prisma:generate
```

**2.6 — Prende la base de datos local, en su propia ventana de terminal:**
```
npm run db:dev
```
Es un Postgres que trae Prisma; no hay que instalar nada aparte. **Deja esa ventana abierta** y sigue en otra, también dentro de `backend/`. Los datos se conservan al cerrarla.

**2.7 — Crea las tablas:**
```
npm run prisma:migrate
```

**2.8 — Prende el backend (la cocina):**
```
npm run dev
```
Debe mostrar algo como `Backend escuchando en http://localhost:3001`. **Deja esta ventana abierta** — mientras diga eso, el backend está corriendo. Para comprobarlo, abre esa URL + `/health` en el navegador (`http://localhost:3001/health`) — debería mostrar `{"status":"ok"}`.

## 3. Preparar el frontend (el salón) — en una SEGUNDA ventana de terminal

No cierres la ventana del backend. Abre una terminal nueva para esto.

**3.1 — Muévete a la carpeta:**
```
cd "/d/jlye/OneDrive/PortafolioIT/P3-TimeTracker/frontend"
```

**3.2 — Descarga sus piezas internas:**
```
npm install
```

**3.3 — Crea su archivo de configuración:**
```
cp .env.example .env
```

**3.4 — Préndelo:**
```
npm run dev
```
Va a mostrar una URL, normalmente `http://localhost:5173`. Ábrela en tu navegador — ahí es donde por primera vez vas a **ver** la app (la pantalla de "Conectar con Trello").

## 4. Cómo saber que todo funcionó

- Ventana 1 (backend): dice `Backend escuchando en http://localhost:3001` y no se cerró sola.
- Ventana 2 (frontend): dice una URL tipo `http://localhost:5173` y no se cerró sola.
- El navegador, en esa URL, muestra la pantalla de login de la app (no un error).

`localhost` significa "esta misma computadora" — no es un sitio público de internet, es solo para probar en tu máquina.

## 5. Para la próxima vez

No hace falta repetir `npm install` ni los pasos de Prisma cada vez — solo la primera vez. De ahí en adelante, para trabajar en el proyecto:
```
cd backend && npm run db:dev
```
en una terminal,
```
cd backend && npm run dev
```
en otra, y
```
cd frontend && npm run dev
```
en una tercera.

## 6. Configurar tu API Key de Trello (para el login real)

Con el paso 2 y 3 la app ya corre, pero el botón "Conectar con Trello" necesita que **tu backend tenga credenciales propias** para hablar con Trello — sin esto el login no funciona.

**6.1 — Crea tu API Key de Trello** (gratis, sin límite para este uso):
1. Ve a `https://trello.com/power-ups/admin`.
2. Clic en **"New"** (arriba a la derecha).
3. Completa el formulario:
   - **App name:** `TimeTracker` (o el que quieras)
   - **Workspace:** el que uses para tus tableros de prueba
   - **Email** y **Support contact:** tu correo
   - **Iframe connector URL:** `https://localhost:5173` (Trello exige que empiece con `https`, aunque no lo vayamos a usar de verdad — solo valida el formato)
   - **Author:** tu nombre
4. Clic en **"Create"**.
5. En el menú izquierdo, clic en **"API key"** → **"Generate a new API key"**.
6. Vas a ver tu **Key** y, cerca, tu **Secret** (a veces detrás de un botón "Show"/"Reveal").

**6.2 — Registra el "Allowed Origin"** (obligatorio, si no la app da error al hacer login):
1. En esa misma pantalla de **"API key"**, busca el campo **"Allowed Origins"**.
2. Agrega exactamente:
   ```
   http://localhost:5173
   ```
   (sin `/` al final; en `http`, no `https` — para `localhost` Trello sí acepta `http`)
3. Guarda.

**6.3 — Copia los valores a tu `.env` del backend** (nunca se sube a GitHub):
1. Abre `backend/.env` con tu editor de código.
2. Reemplaza:
   ```
   TRELLO_API_KEY=tu_key_aqui
   TRELLO_API_SECRET=tu_secret_aqui
   ```
3. Guarda el archivo.

**6.4 — Reinicia el backend** para que lea los valores nuevos (las variables de entorno solo se leen al arrancar):
- En la ventana del backend, `Ctrl + C` para detenerlo, luego `npm run dev` de nuevo.
- Prueba en el navegador: `http://localhost:3001/api/auth/trello/authorize-url` debe devolver un JSON con una URL que incluya tu Key.

**6.5 — Prueba el login completo:** refresca `http://localhost:5173`, clic en "Conectar con Trello", autoriza en la pantalla de Trello ("Allow"), y deberías volver a la app viendo la lista de tus tableros reales.

## Errores comunes

- **`ECONNREFUSED` o `Can't reach database server` al prender el backend o crear las tablas** → la base local no está prendida: `npm run db:dev` en otra ventana (paso 2.6).
- **`npm warn install-scripts ... not yet covered by allowScripts`** → npm (versiones recientes) bloquea por seguridad que un paquete ejecute código propio al instalarse, hasta que tú lo apruebas explícitamente. Es protección contra paquetes maliciosos, no un error. Se resuelve con `npm install-scripts approve <paquete>` (uno por uno) y repitiendo `npm install` — ver el paso 2.3 arriba. Hay que repetirlo cada vez que se borra `node_modules` desde cero.
- **`npm run prisma:generate` falla con `Error: The datasource property 'url' is no longer supported in schema files...`** → si alguna vez ves esto, es que Prisma cambió de versión mayor otra vez y volvió a mover dónde va la configuración de conexión. En este proyecto ya está resuelto (usamos `prisma.config.ts` + un "adapter" en `src/db/prisma.ts`, ver `docs/glosario-tecnico.md`) — si reaparece, probablemente sea una versión de Prisma más nueva todavía con otro cambio similar.
- **`npm install` intenta compilar algo con `node-gyp` y falla pidiendo Python / Visual Studio Build Tools** (típico en Windows con paquetes que incluyen código nativo, como pasó con `better-sqlite3`) → en vez de instalar todo ese entorno de compilación, la salida más simple suele ser buscar una alternativa a ese paquete que ya traiga versiones precompiladas para tu sistema (en este proyecto se descartó `better-sqlite3` por esa razón). Si community/documentación no ofrece alternativa, ahí sí tocaría instalar Python + Build Tools.
- **Node.js no está instalado** (`bash: node: command not found`) → instalar la versión LTS desde nodejs.org y **cerrar y volver a abrir la terminal** antes de verificar con `node -v`.
- **Al hacer clic en "Conectar con Trello" aparece `Invalid return_url. The return URL should match the application's allowed origins.`** → falta el paso 6.2 de arriba: tu API Key de Trello necesita tener registrado `http://localhost:5173` en su campo **"Allowed Origins"** (pantalla "API key" de tu app en `trello.com/power-ups/admin`). Si ese campo está vacío, **ningún** login funciona — es una protección de Trello para que nadie use tu Key para redirigir usuarios a otro sitio. Después de agregarlo y guardar, no hace falta reiniciar nada — solo vuelve a intentar el login.
