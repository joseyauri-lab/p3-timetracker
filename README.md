# P3-TimeTracker

Registro de tiempo por tarea, integrado directamente con Trello — sin planillas paralelas ni doble captura de datos.

![Status](https://img.shields.io/badge/status-en%20diseño%20%2F%20arquitectura-yellow)
![License](https://img.shields.io/badge/license-MIT-blue)
![Node](https://img.shields.io/badge/node-LTS-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/frontend-React%20%2B%20Vite-61DAFB?logo=react&logoColor=white)
![SQLite](https://img.shields.io/badge/db-SQLite-003B57?logo=sqlite&logoColor=white)

## Qué problema resuelve

Registrar cuánto tiempo se dedica a cada tarjeta de Trello normalmente implica llevar una planilla aparte, o anotar el tiempo a mano en la descripción de la tarjeta. Esta app conecta directamente con un tablero de Trello existente, deja **cronometrar una tarea con un clic** (bloqueando el resto de la interfaz mientras el cronómetro corre, para evitar contar tiempo de dos tareas a la vez) o **ajustar el tiempo manualmente con una justificación obligatoria**, y escribe el resultado de vuelta en Trello — un campo numérico con el acumulado, más un comentario de auditoría por cada sesión.

## Estado actual

📐 **Fase de arquitectura y documentación** — el diseño técnico está cerrado, el scaffolding de código todavía no. Ver el roadmap más abajo.

## Documentación

- [`docs/arquitectura-y-requisitos.md`](docs/arquitectura-y-requisitos.md) — arquitectura completa: stack, modelo de datos, integración con Trello, flujo funcional, requisitos para desarrollar.
- [`docs/guia-git-paso-a-paso.md`](docs/guia-git-paso-a-paso.md) — guía de Git usada para poner en marcha este mismo repositorio.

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
4. Al detener/confirmar, Trello se actualiza: el campo de tiempo total, y un comentario de auditoría por sesión.

## Poner el proyecto en marcha (próximamente)

El scaffolding de `backend/` y `frontend/` todavía no existe en este repositorio — esta sección se completa en cuanto esté el primer código funcional. Mientras tanto, los prerrequisitos ya conocidos son:

- Node.js LTS instalado.
- Una cuenta de Trello con al menos un tablero de prueba.
- Una API Key/Secret de Trello (gratis en `trello.com/app-key`).

## Roadmap

- [x] Definición de arquitectura y stack
- [x] Repositorio inicializado (Git + GitHub)
- [ ] `.gitignore`, `LICENSE`, `README` base
- [ ] Scaffolding de `backend/` (Express + Prisma + SQLite)
- [ ] Scaffolding de `frontend/` (Vite + React + TS)
- [ ] Login con Trello + listado de tableros/tarjetas
- [ ] Cronómetro con bloqueo de UI
- [ ] Actualización manual con justificación obligatoria
- [ ] Sincronización con Trello (Custom Field + comentario)
- [ ] **Fase 2** (fuera de alcance de v1): repositorio histórico por tablero completado

## Licencia

[MIT](LICENSE) — Jose Yauri
