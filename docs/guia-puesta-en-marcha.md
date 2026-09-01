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

**2.6 — Crea la base de datos local:**
```
npm run prisma:migrate
```

**2.7 — Prende el backend (la cocina):**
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
cd backend && npm run dev
```
en una terminal, y
```
cd frontend && npm run dev
```
en otra.

## Errores comunes

- **`npm warn install-scripts ... not yet covered by allowScripts`** → npm (versiones recientes) bloquea por seguridad que un paquete ejecute código propio al instalarse, hasta que tú lo apruebas explícitamente. Es protección contra paquetes maliciosos, no un error. Se resuelve con `npm install-scripts approve <paquete>` (uno por uno) y repitiendo `npm install` — ver el paso 2.3 arriba. Hay que repetirlo cada vez que se borra `node_modules` desde cero.
- **`npm run prisma:generate` falla con `Error: The datasource property 'url' is no longer supported in schema files...`** → si alguna vez ves esto, es que Prisma cambió de versión mayor otra vez y volvió a mover dónde va la configuración de conexión. En este proyecto ya está resuelto (usamos `prisma.config.ts` + un "adapter" en `src/db/prisma.ts`, ver `docs/glosario-tecnico.md`) — si reaparece, probablemente sea una versión de Prisma más nueva todavía con otro cambio similar.
- **`npm install` intenta compilar algo con `node-gyp` y falla pidiendo Python / Visual Studio Build Tools** (típico en Windows con paquetes que incluyen código nativo, como pasó con `better-sqlite3`) → en vez de instalar todo ese entorno de compilación, la salida más simple suele ser buscar una alternativa a ese paquete que ya traiga versiones precompiladas para tu sistema (en este proyecto, cambiamos a `@prisma/adapter-libsql` por esa razón). Si community/documentación no ofrece alternativa, ahí sí tocaría instalar Python + Build Tools.
- **Node.js no está instalado** (`bash: node: command not found`) → instalar la versión LTS desde nodejs.org y **cerrar y volver a abrir la terminal** antes de verificar con `node -v`.
