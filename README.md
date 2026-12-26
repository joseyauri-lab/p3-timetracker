# P3-TimeTracker

Registro de tiempo por tarea, integrado directamente con Trello y Jira — sin planillas paralelas ni doble captura de datos.

![Status](https://img.shields.io/badge/status-V1%20completa-brightgreen)
![License](https://img.shields.io/badge/license-MIT-blue)
![Node](https://img.shields.io/badge/node-LTS-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/frontend-React%20%2B%20Vite-61DAFB?logo=react&logoColor=white)
![Supabase](https://img.shields.io/badge/db-Supabase%20Postgres-3ECF8E?logo=supabase&logoColor=white)

## Qué problema resuelve

Registrar cuánto tiempo se dedica a cada tarjeta de Trello normalmente implica llevar una planilla aparte, o anotar el tiempo a mano en la descripción de la tarjeta. Esta app conecta directamente con un tablero de Trello existente, deja **cronometrar una tarea con un clic** (con una barra siempre visible mientras el cronómetro corre) o **ajustar el tiempo manualmente con una justificación obligatoria**, y deja un comentario de auditoría por cada sesión directamente en la tarjeta de Trello.

## Estado actual

✅ **V1 completa y funcionando de punta a punta:** login real vía Trello, listado de tableros/tarjetas, cronómetro server-side con resume real (sobrevive a cerrar la pestaña) y cierre automático si se abandona más de 12 horas, ajuste manual con justificación obligatoria, comentario de auditoría en Trello por cada sesión, token de Trello cifrado en reposo. El detalle de qué se decidió y por qué está en las [ADRs](docs/adr/README.md); qué hace la app exactamente, en las [historias de usuario](docs/historias-de-usuario.md). Ver el roadmap más abajo para lo que sigue.

## Documentación

- [`docs/historias-de-usuario.md`](docs/historias-de-usuario.md) — qué hace la app, por historia de usuario con criterios de aceptación.
- [`docs/arquitectura-y-requisitos.md`](docs/arquitectura-y-requisitos.md) — arquitectura (diagramas C4), modelo de datos, integración con Trello, flujo funcional.
- [`docs/adr/`](docs/adr/README.md) — decisiones de arquitectura clave, una por archivo (formato MADR): por qué Postgres en Supabase, por qué se descartó el Custom Field de Trello, por qué el límite de 12h, etc.
- [`docs/openapi.yaml`](docs/openapi.yaml) — contrato de la API REST del backend (se puede abrir en [Swagger Editor](https://editor.swagger.io/) o cualquier visor de OpenAPI).
- [`docs/guia-puesta-en-marcha.md`](docs/guia-puesta-en-marcha.md) — cómo instalar Node.js, correr el backend y el frontend, y configurar el API Key de Trello, paso a paso (ambiente de **desarrollo**).
- [`docs/despliegue.md`](docs/despliegue.md) — cómo desplegar a **UAT y Producción** (Render + Supabase), variables de entorno por ambiente, checklist post-deploy.
- [`docs/reportes.md`](docs/reportes.md) — los reportes semanales: cómo configurarlos y qué escriben en Google Drive.
- [`docs/historico.md`](docs/historico.md) — cómo consultar las horas registradas antes de pasar a Supabase.
- [`docs/guia-git-paso-a-paso.md`](docs/guia-git-paso-a-paso.md) — guía de Git usada para poner en marcha este mismo repositorio.
- [`docs/glosario-tecnico.md`](docs/glosario-tecnico.md) — términos técnicos explicados en simple a medida que aparecen.
- [`docs/como-funciona-registro-de-tiempo.md`](docs/como-funciona-registro-de-tiempo.md) — cómo quedó implementado el registro de tiempo: caché local, sincronización con Trello, y los conceptos técnicos detrás de cada pieza.
- [`docs/estilo-visual.md`](docs/estilo-visual.md) — paleta de color y tipografía personal usada en la app.

### Orden de lectura sugerido (para alguien nuevo en el proyecto)

Si vas a retomar o desplegar este proyecto sin haber estado en su desarrollo, este orden evita saltos de contexto:

1. **Este README** — de qué se trata y cómo se ve por fuera.
2. [`docs/historias-de-usuario.md`](docs/historias-de-usuario.md) — qué hace, en términos de usuario.
3. [`docs/arquitectura-y-requisitos.md`](docs/arquitectura-y-requisitos.md) + [`docs/adr/`](docs/adr/README.md) — cómo está construido y por qué se tomó cada decisión (léelos juntos: la arquitectura referencia la ADR correspondiente en cada punto donde hubo una decisión no obvia).
4. [`docs/openapi.yaml`](docs/openapi.yaml) — el contrato exacto de la API, para quien vaya a tocar el backend o el frontend.
5. [`docs/guia-puesta-en-marcha.md`](docs/guia-puesta-en-marcha.md) — levantarlo en tu máquina (desarrollo).
6. [`docs/despliegue.md`](docs/despliegue.md) — llevarlo a UAT y Producción, cuando haga falta.
7. [`docs/estilo-visual.md`](docs/estilo-visual.md) — si vas a tocar la interfaz.

## Stack tecnológico (costo cero)

| Capa | Tecnología |
|---|---|
| Frontend | React + Vite + TypeScript + Tailwind CSS |
| Backend | Node.js + Express + TypeScript |
| ORM | Prisma |
| Base de datos | Postgres (Supabase; en desarrollo, el que trae Prisma) |
| Integración | Trello REST API (comentarios de auditoría) y Jira Cloud REST API (registros de trabajo) |

Detalle completo y justificación de cada elección en el documento de arquitectura.

## Arquitectura, en breve

```
Frontend (SPA) ──▶ Backend (Express) ──▶ Trello / Jira REST API
                        │
                        ▼
                  Postgres (usuarios, tableros/tarjetas en caché, sesiones de tiempo)
```

El cronómetro vive en el backend (no solo en el navegador), así que cerrar la pestaña por accidente no hace perder una sesión en curso.

## Cómo se usa (flujo v1)

1. Se elige dónde están las tareas (Trello o Jira) y el idioma: inglés, francés o español → login en su página → se listan los tableros abiertos de esa cuenta.
2. Se elige un tablero → se ven sus tarjetas abiertas por columna, todas o solo las asignadas a ti.
3. Se selecciona una tarjeta → se muestra tu tiempo, el de todos y dos opciones: **Iniciar cronómetro** o **Corregir mi tiempo** (ajuste manual con motivo obligatorio). Si ya tienes un cronómetro corriendo en la tarjeta, la app lo retoma en vez de ofrecer empezar uno nuevo.
4. Al detener/confirmar, se guarda localmente y se deja un comentario en la tarjeta de Trello o un registro de trabajo en la actividad de Jira. Un cronómetro olvidado por más de 12 horas se cierra solo, sin acreditar ese tiempo, dejando también su propio comentario de auditoría.

## Poner el proyecto en marcha

Prerrequisitos: Node.js LTS, una cuenta de Trello con un tablero de prueba, y una API Key/Secret de Trello (gratis, ver `docs/guia-puesta-en-marcha.md` §6).

### Backend

```
cd backend
npm install
cp .env.example .env        # completa TRELLO_API_KEY, TRELLO_API_SECRET, ENCRYPTION_KEY
npm run prisma:generate     # genera el cliente de Prisma a partir de prisma/schema.prisma
npm run db:dev              # base de datos local; dejarla abierta y seguir en otra terminal
npm run prisma:migrate      # crea las tablas
npm run dev                 # http://localhost:3001 — probar con GET /health
```

### Frontend

```
cd frontend
npm install
npm run dev                 # http://localhost:5173 (lleva /api al backend en el puerto 3001)
```

> El backend y el frontend son dos proyectos npm independientes (cada uno con su propio `package.json`), así que `npm install` se corre una vez en cada carpeta, no en la raíz del repo.

## Roadmap

- [x] Definición de arquitectura y stack
- [x] Repositorio inicializado (Git + GitHub)
- [x] `.gitignore`, `LICENSE`, `README` base
- [x] Scaffolding de `backend/` (Express + Prisma + SQLite)
- [x] Scaffolding de `frontend/` (Vite + React + TS + Tailwind)
- [x] Login con Trello + listado de tableros/tarjetas
- [x] Cronómetro con bloqueo de UI
- [x] Actualización manual con justificación obligatoria
- [x] Comentario de auditoría en Trello por cada sesión de tiempo
- [x] Resume real del cronómetro (sobrevive a cerrar la pestaña) + cierre automático a las 12h sin acreditar tiempo
- [x] Token de Trello cifrado en reposo (AES-256-GCM)
- [x] Documentación alineada a estándares actuales: historias de usuario, C4, ADRs, OpenAPI, guía de despliegue
- ~~Custom Field numérico en Trello con el acumulado total~~ — evaluado y **descartado permanentemente**, no es un pendiente: Trello lo retiró de su capa gratuita y ya no permite habilitarlo por API (ver [ADR-0005](docs/adr/0005-descartar-custom-field-de-trello.md))
- [x] Checklist de seguridad pre-publicación: HTTPS (vía Render), rate limiting, protección contra login CSRF (`state`), API Key de Trello confirmada fuera del bundle del frontend (ver [ADR-0007](docs/adr/0007-checklist-de-seguridad-pre-publicacion.md))
- [x] Sesiones en el servidor, un cronómetro por persona y corrección solo de las horas propias (ver [ADR-0010](docs/adr/0010-sesiones-en-el-servidor-y-uso-en-equipo.md))
- [x] Pantalla inicial para elegir la aplicación, y app en inglés, francés y español (ver [ADR-0011](docs/adr/0011-tres-idiomas-y-eleccion-de-aplicacion.md))
- [x] Conexión con Jira (ver [ADR-0013](docs/adr/0013-conexion-con-jira.md))
- [ ] **Fase 2** (fuera de alcance de v1): repositorio histórico por tablero completado

## Licencia

[MIT](LICENSE) — Jose Yauri
