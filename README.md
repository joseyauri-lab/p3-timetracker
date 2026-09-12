# P3-TimeTracker

Registro de tiempo por tarea, integrado directamente con Trello — sin planillas paralelas ni doble captura de datos.

![Status](https://img.shields.io/badge/status-en%20desarrollo-yellow)
![License](https://img.shields.io/badge/license-MIT-blue)
![Node](https://img.shields.io/badge/node-LTS-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/frontend-React%20%2B%20Vite-61DAFB?logo=react&logoColor=white)
![SQLite](https://img.shields.io/badge/db-SQLite-003B57?logo=sqlite&logoColor=white)

## Qué problema resuelve

Registrar cuánto tiempo se dedica a cada tarjeta de Trello normalmente implica llevar una planilla aparte, o anotar el tiempo a mano en la descripción de la tarjeta. Esta app conecta directamente con un tablero de Trello existente, deja **cronometrar una tarea con un clic** (bloqueando el resto de la interfaz mientras el cronómetro corre, para evitar contar tiempo de dos tareas a la vez) o **ajustar el tiempo manualmente con una justificación obligatoria**, y escribe el resultado de vuelta en Trello — un campo numérico con el acumulado, más un comentario de auditoría por cada sesión.

## Estado actual

🚧 **Login real, listado de tableros/tarjetas y registro de tiempo funcionando de punta a punta.** Cada sesión de tiempo (cronómetro o ajuste manual) queda guardada localmente y se postea como comentario de auditoría en la tarjeta de Trello. Pendiente: escribir también el Custom Field numérico con el total en Trello (hoy solo el comentario). Ver el roadmap más abajo.

## Documentación

- [`docs/arquitectura-y-requisitos.md`](docs/arquitectura-y-requisitos.md) — arquitectura completa: stack, modelo de datos, integración con Trello, flujo funcional, requisitos para desarrollar.
- [`docs/guia-git-paso-a-paso.md`](docs/guia-git-paso-a-paso.md) — guía de Git usada para poner en marcha este mismo repositorio.
- [`docs/guia-puesta-en-marcha.md`](docs/guia-puesta-en-marcha.md) — cómo instalar Node.js, correr el backend y el frontend, y configurar el API Key de Trello, paso a paso.
- [`docs/glosario-tecnico.md`](docs/glosario-tecnico.md) — términos técnicos explicados en simple a medida que aparecen.
- [`docs/como-funciona-registro-de-tiempo.md`](docs/como-funciona-registro-de-tiempo.md) — cómo quedó implementado el registro de tiempo: caché local, sincronización con Trello, y los conceptos técnicos detrás de cada pieza.
- [`docs/estilo-visual.md`](docs/estilo-visual.md) — paleta de color y tipografía personal usada en la app.

## Stack tecnológico (costo cero)

| Capa | Tecnología |
|---|---|
| Frontend | React + Vite + TypeScript + Tailwind CSS |
| Backend | Node.js + Express + TypeScript |
| ORM | Prisma |
| Base de datos | SQLite (un solo archivo, sin servidor) |
| Integración | Trello REST API (OAuth + Custom Fields) |

Detalle completo y justificación de cada elección en el documento de arquitectura.

## Arquitectura, en breve

```
Frontend (SPA) ──▶ Backend (Express) ──▶ Trello REST API
                        │
                        ▼
                  SQLite (usuarios, tableros/tarjetas en caché, sesiones de tiempo)
```

El cronómetro vive en el backend (no solo en el navegador), así que cerrar la pestaña por accidente no hace perder una sesión en curso.

## Cómo se usa (flujo v1)

1. Login con Trello (OAuth) → se listan los tableros abiertos de esa cuenta.
2. Se elige un tablero → se listan sus tarjetas abiertas (no archivadas).
3. Se selecciona una tarjeta → se muestra el tiempo ya acumulado y dos opciones: **Contabilizar** (cronómetro en vivo) o **Actualizar** (ajuste manual + justificación obligatoria).
4. Al detener/confirmar, se guarda localmente y se postea un comentario de auditoría en la tarjeta de Trello.

## Poner el proyecto en marcha

Prerrequisitos: Node.js LTS, una cuenta de Trello con un tablero de prueba, y una API Key/Secret de Trello (gratis, ver `docs/guia-puesta-en-marcha.md` §6).

### Backend

```
cd backend
npm install
cp .env.example .env        # completa TRELLO_API_KEY, TRELLO_API_SECRET, ENCRYPTION_KEY
npm run prisma:generate     # genera el cliente de Prisma a partir de prisma/schema.prisma
npm run prisma:migrate      # crea dev.db con el modelo de datos
npm run dev                 # http://localhost:3001 — probar con GET /health
```

### Frontend

```
cd frontend
npm install
cp .env.example .env        # por defecto ya apunta a http://localhost:3001
npm run dev                 # http://localhost:5173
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
- [ ] Custom Field numérico en Trello con el acumulado total
- [ ] **Fase 2** (fuera de alcance de v1): repositorio histórico por tablero completado

## Licencia

[MIT](LICENSE) — Jose Yauri
