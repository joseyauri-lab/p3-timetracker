# TimeTracker + Trello — Documento de Arquitectura y Requisitos (v1)

**Proyecto:** P3-TimeTracker (portafolio)
**Fecha:** 2026-08-31 (actualizado 2026-09-12)
**Estado:** V1 construida y funcionando — este documento se corrigió para reflejar lo que realmente se implementó, no solo el plan original. Las decisiones tomadas en el camino (y los cambios de plan) están en [`docs/adr/`](adr/README.md); qué hace la app, en [`docs/historias-de-usuario.md`](historias-de-usuario.md).

---

## 1. Resumen y objetivo

App web simple de un solo usuario que permite:

1. Listar las tareas activas (no cerradas) de un tablero de Trello.
2. Seleccionar una tarea y ver el tiempo ya acumulado en ella.
3. Registrar tiempo de dos formas: **Contabilizar** (cronómetro en vivo que bloquea el resto de la interfaz mientras corre) o **Actualizar** (ajuste manual con justificación obligatoria).
4. Reflejar ese tiempo de vuelta en Trello, de forma consultable y auditable.

Principio rector: **"súper simple"**. Nada de microservicios, colas de mensajes, contenedores orquestados ni infraestructura que no se necesita para un usuario único. Un backend monolito y una SPA bastan.

---

## 2. Alcance

### 2.1 V1 (esta fase)

- Login vía OAuth de Trello (un solo usuario por instancia de la app).
- Al iniciar sesión, se listan todos los tableros abiertos de esa cuenta.
- Al entrar a un tablero, se listan sus tarjetas **no cerradas** (ver §7.3 para la definición exacta).
- Al seleccionar una tarjeta: pantalla con tiempo acumulado + dos botones, **Contabilizar** / **Actualizar**.
- **Contabilizar:** inicia un cronómetro server-side; mientras corre, la UI bloquea cualquier otra acción hasta presionar "Detener".
- **Actualizar:** pide minutos/horas a ajustar + justificación obligatoria (texto libre, no puede quedar vacía).
- Al detener/confirmar cualquiera de las dos, se postea un comentario de auditoría en la tarjeta de Trello con el detalle (delta + acumulado). **No se escribe ningún Custom Field en Trello** — se evaluó y se descartó, ver [ADR-0005](adr/0005-descartar-custom-field-de-trello.md).
- Toda sesión de tiempo (contabilizada o manual) queda también en la base de datos local.

### 2.2 Fase 2 (fuera de alcance ahora, solo se deja la puerta abierta en el modelo de datos)

- Pregunta en pantalla principal: "¿Este tablero ya está completado?"
- Si se responde que sí, se copia todo lo acumulado de ese tablero (tareas + tiempos) a una base de datos repositorio, sin visualización todavía.

---

## 3. Stack tecnológico — costo cero

Todo el stack es open source / capa gratuita, sin licencias que pagar. Es un proyecto de un solo usuario corriendo típicamente en tu propia máquina, así que ni siquiera hay costo de hosting obligatorio.

| Capa | Tecnología | Licencia | Por qué |
|---|---|---|---|
| Frontend | React + Vite + TypeScript | MIT (gratis) | SPA liviana, buen manejo de estado para un cronómetro en vivo y un modal de bloqueo |
| Estilos | Tailwind CSS | MIT (gratis) | Prototipa rápido sin diseñar un sistema de componentes desde cero |
| Backend | Node.js (LTS) + Express + TypeScript | MIT (gratis) | Mismo lenguaje que el frontend (TypeScript de punta a punta); simple de mantener para un backend chico |
| ORM | Prisma | Apache 2.0 (gratis) | Migraciones y modelo de datos tipado; migrar de SQLite a Postgres después es trivial si algún día hace falta |
| Base de datos | SQLite (archivo local) | Public domain (gratis) | Cero infraestructura, cero servidor de BD que mantener — perfecto para un solo usuario. Un archivo `.db` es todo el "servidor" |
| Integración | Trello REST API (HTTP directo, sin SDK) | Gratis para uso personal/desarrollo | No hace falta librería adicional, solo `fetch`/`axios` |
| Autenticación | Trello OAuth (flujo de token) | Gratis | Ver §7.1 |

**Nota sobre costo "peor caso":** si en algún momento decides desplegarlo en la nube en vez de correrlo localmente (por ejemplo para mostrarlo como demo en vivo de portafolio), hay capas gratuitas suficientes para esta escala:

- Frontend estático → Vercel o Netlify (free tier).
- Backend + SQLite → Render o Fly.io (free tier; con la limitación de que el servicio puede "dormir" tras inactividad, aceptable para una demo de portafolio).
- Si eventualmente migras a Postgres administrado: Neon o Supabase tienen free tier permanente.

Ninguna de estas piezas es necesaria para v1 — se listan solo como plan B con costo $0 igual, por si se necesita una URL pública.

---

## 4. Arquitectura de alto nivel (modelo C4)

Se documenta con el [modelo C4](https://c4model.com/) (Contexto → Contenedores → Componentes → Código) — el estándar actual para diagramas de arquitectura, más liviano y con niveles de zoom más claros que un diagrama de bloques suelto. Para el tamaño de este proyecto, los niveles de Contexto y Contenedores ya cuentan la historia completa; no hace falta bajar a Componentes/Código.

### 4.1 Nivel 1 — Contexto

Quién usa el sistema y con qué otros sistemas habla, sin entrar en detalle interno:

```mermaid
flowchart TB
    User(["👤 Usuario<br/>Cualquier persona con cuenta de Trello"])
    App["📦 P3-TimeTracker<br/>(este sistema)"]
    Trello["☁️ Trello<br/>(sistema externo — SaaS de terceros)"]

    User -- "Usa desde el navegador:<br/>login, ver tableros, contabilizar/actualizar tiempo" --> App
    App -- "Lee tableros y tarjetas,<br/>postea comentarios de auditoría" --> Trello
    Trello -- "Autoriza el login (OAuth),<br/>devuelve datos de tableros/tarjetas" --> App
```

### 4.2 Nivel 2 — Contenedores

Cómo se divide el sistema por dentro, y cómo se comunican sus piezas:

```mermaid
flowchart TB
    subgraph Navegador del usuario
        SPA["Frontend<br/>React + Vite + TypeScript<br/>(SPA, archivos estáticos)"]
    end

    subgraph Servidor
        API["Backend<br/>Node.js + Express + TypeScript<br/>(API REST propia)"]
        DB[("Base de datos<br/>SQLite (dev) / Turso (prod)<br/>vía Prisma")]
    end

    TrelloAPI["Trello REST API<br/>(sistema externo)"]

    SPA -- "HTTPS/JSON (fetch)" --> API
    API -- "Lee/escribe" --> DB
    API -- "HTTPS/JSON (axios)" --> TrelloAPI
```

**Por qué el cronómetro vive en el backend y no solo en el navegador:** si el timer solo existiera en el estado de React, cerrar la pestaña por accidente perdería la sesión en curso. El backend guarda `started_at` al presionar "Contabilizar"; la duración se calcula siempre como `ahora − started_at`, nunca contando ticks del cliente. El frontend solo recibe ese valor para mostrarlo (ver [ADR-0002](adr/0002-cache-local-y-sync-no-bloqueante-con-trello.md) para el principio general detrás de esto).

---

## 5. Modelo de datos (v1, SQLite vía Prisma)

```sql
CREATE TABLE users (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  trello_member_id  TEXT UNIQUE NOT NULL,
  trello_username   TEXT NOT NULL,
  trello_token      TEXT NOT NULL,        -- cifrado en reposo, ver §8
  created_at        DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE boards_cache (
  id                  TEXT PRIMARY KEY,   -- id de tablero en Trello
  name                TEXT NOT NULL,
  custom_field_id     TEXT,               -- sin uso — se dejó tal cual tras descartar el Custom Field, ver ADR-0005
  completed           BOOLEAN DEFAULT 0,  -- marcado en Fase 2
  last_synced_at      DATETIME
);

CREATE TABLE cards_cache (
  id                    TEXT PRIMARY KEY, -- id de tarjeta en Trello
  board_id              TEXT NOT NULL REFERENCES boards_cache(id),
  name                  TEXT NOT NULL,
  list_name             TEXT,
  closed                BOOLEAN DEFAULT 0, -- espejo directo del atributo nativo `closed` de Trello
  accumulated_minutes   INTEGER DEFAULT 0,
  last_synced_at        DATETIME
);

CREATE TABLE time_entries (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id             TEXT NOT NULL REFERENCES cards_cache(id),
  user_id             INTEGER NOT NULL REFERENCES users(id),
  tipo                TEXT CHECK(tipo IN ('contabilizado','actualizacion')) NOT NULL,
  started_at          DATETIME,           -- solo aplica a 'contabilizado'
  stopped_at          DATETIME,
  duration_minutes    INTEGER NOT NULL,
  justificacion       TEXT,               -- obligatoria si tipo = 'actualizacion'
  synced_to_trello    BOOLEAN DEFAULT 0,
  created_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

`time_entries` es también la fuente para Fase 2: cuando se marca un tablero como completado, se copian sus filas hacia la BD repositorio (misma estructura, otro archivo SQLite o, si más adelante hay multiusuario, Postgres).

---

## 6. Requisitos funcionales — flujo paso a paso

1. Usuario abre la app → botón "Conectar con Trello" → redirige al flujo de autorización de Trello → vuelve con un token.
2. Backend guarda/actualiza el usuario y su token; frontend pasa a la pantalla de tableros.
3. Backend llama `GET /1/members/me/boards?filter=open` → se listan los tableros abiertos de esa cuenta.
4. Usuario elige un tablero → backend trae sus tarjetas.
5. Backend trae las tarjetas del tablero con `GET /1/boards/{id}/cards?filter=open` (Trello ya filtra `closed:false` del lado del servidor, sin lógica adicional que mantener).
6. Usuario selecciona una tarjeta → pantalla muestra el acumulado (`accumulated_minutes`, fuente de verdad local — ver [ADR-0002](adr/0002-cache-local-y-sync-no-bloqueante-con-trello.md)) y los dos botones. Si la tarjeta tiene un cronómetro corriendo (propio o de otra sesión/pestaña), la pantalla lo retoma en vez de ofrecer "Contabilizar" de nuevo (ver [ADR-0004](adr/0004-limite-12h-cronometros-abandonados.md)).
7. **Contabilizar:** `POST /timer/start` (guarda `started_at`) → UI entra en modo bloqueado, mostrando el cronómetro corriendo → `POST /timer/stop` calcula duración, crea `time_entries` (tipo `contabilizado`), reemplaza el acumulado local y postea el comentario de auditoría en Trello, libera la UI. **No se escribe ningún Custom Field** (ver [ADR-0005](adr/0005-descartar-custom-field-de-trello.md)).
8. **Actualizar:** formulario pide minutos y justificación (campo obligatorio, no se puede enviar vacío) → `POST /time/manual` crea `time_entries` (tipo `actualizacion`), reemplaza el acumulado local (ver [ADR-0003](adr/0003-actualizacion-manual-reemplaza-no-suma.md)) y postea el comentario con la justificación en Trello.

---

## 7. Integración con Trello — detalle técnico

### 7.1 Autenticación

Trello ya delega su login en Google/Microsoft/Atlassian, así que autorizar contra Trello cubre el caso "cuenta Google" sin que esta app maneje un segundo proveedor de identidad.

Para v1 (un solo usuario, uso personal) se usa el **flujo simple de token de Trello**: redirigir a
`https://trello.com/1/authorize?expiration=never&scope=read,write&response_type=token&key=API_KEY&return_url=...`
Trello devuelve un token directamente. Es la forma más simple posible y no requiere manejar el secreto de la API en el intercambio. Si el proyecto evoluciona a multiusuario/público, ahí sí conviene migrar al flujo OAuth1.0a de tres pasos, que mantiene el token fuera de la URL del navegador — se deja anotado como mejora de seguridad futura, no bloqueante para v1.

### 7.2 Custom Field de tiempo — descartado

El diseño original (v1) planteaba escribir el acumulado en un Custom Field numérico de Trello, además del comentario de auditoría. **No se implementó** — ver [ADR-0005](adr/0005-descartar-custom-field-de-trello.md) para el detalle completo, pero en resumen: Trello retiró el Power-Up gratuito de Custom Fields (hoy requiere el plan pago Standard, violando el requisito de costo cero) y, aparte del costo, ya no permite que apps de terceros lo habiliten por API. La visibilidad del tiempo en Trello queda cubierta enteramente por el comentario de auditoría (§7.4); los reportes de Fase 2 leen directamente de la base de datos local, no de Trello.

### 7.3 Definición de "cerrado / terminado"

Se usa el atributo nativo de Trello: `closed: true` en la tarjeta (tarjeta archivada). Es una señal 100% confiable y no depende de convenciones de nombres de lista, así que el filtro queda simple: se listan todas las tarjetas del tablero con `closed: false`. **Decisión cerrada, sin partes configurables pendientes.**

### 7.4 Log de auditoría

Cada sesión (contabilizada o manual) se postea como **comentario** en la tarjeta de Trello (`POST /1/cards/{id}/actions/comments`), con tipo, duración y, si aplica, la justificación. Al no existir un Custom Field (§7.2), el comentario es la única representación del dato en Trello — y también la trazabilidad completa evento por evento, incluyendo los cierres automáticos por el límite de 12h ([ADR-0004](adr/0004-limite-12h-cronometros-abandonados.md)).

### 7.5 Límites de la API

Trello limita a ~300 solicitudes/10s por API key y ~100/10s por token — muy por encima de lo que un solo usuario interactivo puede generar. No requiere manejo especial en v1 más allá de reintentos simples ante error 429.

---

## 8. Consideraciones de seguridad (aun en un proyecto de portafolio)

- El token de Trello **se guarda cifrado en reposo** con AES-256-GCM (`backend/src/services/cryptoService.ts`), clave de 32 bytes en la variable de entorno `ENCRYPTION_KEY`, nunca en el repo — ver [ADR-0006](adr/0006-cifrado-del-token-de-trello-en-reposo.md) para el detalle y las alternativas descartadas.
- `.env` con `TRELLO_API_KEY`, `TRELLO_API_SECRET`, `ENCRYPTION_KEY` — excluido de git vía `.gitignore`. Cada ambiente (dev, UAT, producción) usa su propia `ENCRYPTION_KEY`, nunca la misma entre ambientes (ver `docs/despliegue.md`).
- **HTTPS:** Render lo fuerza automáticamente en todo tráfico (redirect HTTP→HTTPS no desactivable) — no hace falta ningún código propio para esto.
- **CORS:** un único origen permitido (`env.frontendUrl`, nunca `"*"`), métodos y headers explícitos.
- **Rate limiting:** `express-rate-limit` sobre toda la API, con un límite más estricto sobre el intercambio de token con Trello.
- **API Key de Trello:** vive solo en el backend, nunca llega al bundle del frontend (verificado — el frontend solo recibe la URL de autorización ya armada).
- **Login CSRF:** parámetro `state` propio (Trello no lo incluye en el flujo simple de token) para que un link de callback capturado por un tercero no pueda hacer que otra persona complete el login con una cuenta que no es la suya.

Checklist completo, con el porqué de cada punto y las alternativas descartadas, en [ADR-0007](adr/0007-checklist-de-seguridad-pre-publicacion.md).

---

## 9. Estructura de carpetas propuesta

```
P3-TimeTracker/
├── docs/
│   ├── arquitectura-y-requisitos.md   (este documento)
│   ├── historias-de-usuario.md        (qué hace la app, por historia de usuario)
│   ├── adr/                           (decisiones de arquitectura, formato MADR)
│   │   ├── README.md
│   │   └── 0001-...  0006-...
│   ├── openapi.yaml                   (contrato de la API REST)
│   ├── despliegue.md                  (guía de despliegue dev/UAT/producción)
│   ├── guia-puesta-en-marcha.md        (puesta en marcha local/dev)
│   └── estilo-visual.md               (paleta, tipografía)
├── backend/
│   ├── src/
│   │   ├── routes/        (auth, boards, cards, timer, manual-update)
│   │   ├── services/      (trelloClient.ts, timeService.ts)
│   │   ├── prisma/        (schema.prisma, migrations)
│   │   └── index.ts
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── pages/          (Login, Boards, Cards, CardDetail)
│   │   ├── components/     (TimerModal, ManualUpdateForm)
│   │   └── main.tsx
│   └── package.json
└── README.md
```

---

## 10. Requisitos para iniciar el desarrollo — checklist

- [ ] Cuenta de Trello con al menos un tablero de prueba.
- [ ] API Key + Secret de Trello (se generan gratis en `trello.com/power-ups/admin` o `trello.com/app-key`).
- [ ] Node.js LTS instalado localmente.
- [ ] Decidir si el proyecto vive en un solo repo (monorepo `frontend/` + `backend/`, como en §9) o en dos repos separados.

---

## 11. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Se cierra la pestaña con el cronómetro corriendo | Timer vive en el backend (`started_at` persistido); el frontend solo refleja el estado y lo retoma al volver a abrir la tarjeta |
| Alguien olvida detener un cronómetro por horas/días | Cierre automático a las 12h sin acreditar tiempo + comentario de auditoría ([ADR-0004](adr/0004-limite-12h-cronometros-abandonados.md)) |
| Base de datos filtrada (backup expuesto, acceso no autorizado) | Token de Trello cifrado en reposo con AES-256-GCM ([ADR-0006](adr/0006-cifrado-del-token-de-trello-en-reposo.md)) |
| Token de Trello expira o se revoca | Detectar 401 de la API y forzar re-autorización desde la UI |

---

## 12. Roadmap de fases

**V1 (este documento):** login, listado de tableros/tarjetas abiertas, cronómetro server-side con bloqueo de UI y resume real, límite de 12h para cronómetros abandonados, actualización manual con justificación, comentario de auditoría en Trello por cada sesión, token cifrado en reposo. (El Custom Field numérico de Trello se evaluó y se descartó — ver [ADR-0005](adr/0005-descartar-custom-field-de-trello.md).)

**Fase 2:** pregunta "¿tablero completado?" en pantalla principal → copia de todo lo acumulado del tablero a una BD repositorio separada. Sin visualización todavía (eso queda para una fase futura, no cubierta aquí).

---

## 13. Consideraciones de portafolio profesional

Este proyecto se va a mostrar como parte de un portafolio de TI, así que además de funcionar, tiene que **leerse bien** para alguien que lo revise en 5 minutos (reclutador, cliente técnico, colega). Todo lo siguiente es gratis y de bajo esfuerzo relativo al valor que agrega — se incluye desde el arranque, no como pulido de último momento:

| Área | Qué hacer | Por qué importa en un portafolio |
|---|---|---|
| Control de versiones | Repo Git desde el commit inicial, mensajes descriptivos (idealmente [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`…), commits pequeños y frecuentes en vez de un solo commit "proyecto completo" | Un historial legible demuestra proceso de trabajo, no solo el resultado final |
| `.gitignore` | Excluir `node_modules/`, `.env`, `*.db` de desarrollo | Higiene básica esperada en cualquier repo serio |
| Licencia | `LICENSE` con MIT (o la que prefieras) | Señal de buenas prácticas open source, cuesta un archivo |
| `README.md` | Badges de stack (shields.io), 2-3 líneas de "qué problema resuelve", el diagrama de arquitectura de este documento, instrucciones de instalación local paso a paso, y una sección corta de "decisiones de diseño" (por qué SQLite, por qué el bloqueo de UI durante el cronómetro, etc.) | Es lo primero — a veces lo único — que se lee de un repo |
| Calidad de código | ESLint + Prettier configurados en frontend y backend desde el inicio | Consistencia visible sin esfuerzo extra una vez configurado |
| Tests | Un puñado de tests con Vitest/Jest en las partes con lógica real: cálculo de duración del timer, validación de justificación obligatoria, filtro de tarjetas abiertas | No hace falta cobertura exhaustiva — unos pocos tests bien elegidos ya demuestran rigor |
| CI | Un workflow simple de GitHub Actions (`lint` + `test` en cada push) | Gratis (repos públicos ilimitado, privados con minutos gratis) y es la prueba de que el proyecto no depende de "funciona en mi máquina" |
| Documentación de API | Al menos un `docs/api.md` con los endpoints; opcionalmente anotarlos con OpenAPI/Swagger (swagger-ui es gratis) | Da peso técnico extra sin ser obligatorio para que la app funcione |
| Evidencia visual | 1-2 capturas o un GIF corto mostrando: selección de tarjeta → cronómetro corriendo con la UI bloqueada → el comentario de auditoría publicado en Trello | Es lo más convincente para alguien que no va a clonar el repo y correrlo |
| Demo en vivo (opcional, alto impacto) | Ya que el hosting gratuito está cubierto en §3, vale la pena desplegarlo de verdad y linkear la URL en el README en vez de dejarlo solo en local | Un link clicable pesa mucho más que "clona y corre" para quien revisa rápido |

Nada de esto cambia el stack ni el alcance funcional ya definidos — es la capa de presentación/proceso que hace que el mismo proyecto se vea como trabajo profesional y no como script personal.

## 14. Próximos pasos sugeridos

1. Generar la API Key/Secret de Trello y el tablero de prueba.
2. Inicializar el repositorio Git con `.gitignore`, `LICENSE` y el README base (§13) antes del primer código funcional.
3. Hacer el scaffolding inicial (`backend/` con Express+Prisma+SQLite, `frontend/` con Vite+React+TS), con ESLint/Prettier configurados desde el primer commit de código.
