# Cómo funciona el registro de tiempo — caché local + sincronización con Trello

Este documento explica, en detalle, cómo quedaron implementadas las pantallas de tarjetas y el registro de tiempo (Contabilizar/Actualizar). Está pensado como referencia técnica para explicar el proyecto — por ejemplo, en una entrevista o al presentar el portafolio.

---

## 1. El problema que resuelve esta parte

Antes de esto, la app mostraba **datos de ejemplo** (un tablero inventado, una tarjeta inventada) — suficiente para probar el diseño de las pantallas, pero sin ninguna conexión real. Esta pieza conecta tres pantallas a datos y acciones reales:

| Pantalla | Antes | Ahora |
|---|---|---|
| Lista de tarjetas | Una tarjeta inventada | Tarjetas reales del tablero de Trello, con su tiempo acumulado |
| Detalle de tarjeta | Botones sin función | "Contabilizar" corre un cronómetro real y lo guarda; "Actualizar" guarda un ajuste manual real |
| Trello (destino) | No recibía nada | Recibe un comentario de auditoría por cada sesión de tiempo registrada |

## 2. Patrón de arquitectura: caché local + sincronización

Este es el concepto central de todo el diseño. La app **no consulta Trello en cada clic** — eso sería lento y frágil (si Trello se cae o hay un límite de solicitudes, la app se cae con él). En cambio:

1. Cuando el usuario ve un tablero o una tarjeta, la app **copia esos datos a su propia base de datos local** (SQLite) — eso es tener una **caché** de los datos externos.
2. El tiempo acumulado se calcula y se guarda **primero en la base local** — esa es la fuente de verdad de la app.
3. Recién después, la app le avisa a Trello (posteando un comentario). Si ese aviso falla, el dato local ya quedó guardado — no se pierde nada.

Es el mismo principio usado desde hace años en integraciones entre sistemas empresariales (ej. un ERP que cachea datos de un proveedor externo en vez de consultarlo en cada transacción); hoy se implementa con una llamada HTTP a una API REST en vez de un job nocturno o una cola de mensajes.

## 3. Base de datos: la operación `upsert`

**Upsert** = "update or insert": actualiza una fila si ya existe, o la crea si no existe, en una sola operación.

```typescript
await prisma.boardCache.upsert({
  where: { id: board.id },
  update: { name: board.name },                 // si ya existe, actualiza esto
  create: { id: board.id, name: board.name },    // si no existe, créala así
});
```

Equivalente hace 10-15 años, en SQL Server: un `MERGE` statement, o un `IF EXISTS (...) UPDATE ... ELSE INSERT ...` escrito a mano. Prisma da ese mismo patrón como una función lista.

Se usa para guardar cada tablero y cada tarjeta que el usuario va viendo — así, cuando se le suma tiempo a una tarjeta, ya existe una fila local donde guardar el acumulado.

## 4. Relación entre tablas (llaves foráneas)

La base de datos tiene tres tablas relacionadas: `boards_cache` → `cards_cache` → `time_entries` (ver `docs/arquitectura-y-requisitos.md` §5). Una tarjeta (`CardCache`) **no puede existir sin su tablero** (`BoardCache`) — es una llave foránea, igual que en SQL Server. Por eso el backend guarda primero los tableros (al visitar "Tus tableros") y solo después puede guardar las tarjetas de ese tablero.

## 5. Endpoints nuevos del backend (API REST propia)

| Método + ruta | Qué hace |
|---|---|
| `GET /api/boards` | Trae los tableros de Trello y los guarda en caché local |
| `GET /api/boards/:boardId/cards` | Trae las tarjetas del tablero, las guarda en caché, y les agrega el minuto acumulado de la base local |
| `GET /api/boards/:boardId/cards/:cardId` | Detalle de una tarjeta puntual — la pantalla de Contabilizar/Actualizar |
| `POST /api/timer/start` | Crea una entrada de tiempo con hora de inicio |
| `POST /api/timer/stop` | Calcula la duración, suma el acumulado local, y postea el comentario de auditoría en Trello |
| `POST /api/time/manual` | Ajuste manual con justificación obligatoria; suma el acumulado y postea el comentario en Trello |

## 6. Llamadas reales a la API de Trello

| Llamada | Para qué |
|---|---|
| `GET /1/boards/{id}/cards?filter=open` | Traer las tarjetas abiertas de un tablero |
| `GET /1/cards/{id}` | Traer el detalle de una tarjeta puntual |
| `POST /1/cards/{id}/actions/comments` | Postear el comentario de auditoría |

Todas llevan la `API Key` de la app y el `token` del usuario como parámetros de la URL — así funciona la autenticación de Trello (no usa el header `Authorization: Bearer` de otras APIs modernas).

## 7. Manejo de errores no bloqueante hacia un servicio externo

La llamada a Trello (el comentario de auditoría) está envuelta en su propio `try/catch`, separado del resto de la operación:

```typescript
try {
  await postAuditComment(...)
} catch (trelloErr) {
  console.error(...); // se registra el error, pero no se detiene la respuesta
}
```

Decisión de diseño deliberada: si Trello está caído o da un error, la app **no debe fallar** — el tiempo ya se guardó en la base local, que es lo importante. Se conoce como **degradación controlada** (graceful degradation).

## 8. Frontend: hooks de React usados

- **`useState`** — guarda datos que cambian en pantalla (la lista de tarjetas, si está cargando, si hay un error). Conceptualmente equivale a una variable de instancia en un formulario de escritorio (WinForms/WPF) que dispara un refresco visual al cambiar.
- **`useEffect`** — código que corre automáticamente cuando la pantalla se monta (ej. "al entrar a esta pantalla, pedir las tarjetas al backend"). Equivale al evento `Page_Load` / `OnInit` de desarrollo web tradicional.
- **`useParams`** — lee partes de la URL (el `:boardId` y `:cardId` de la ruta). Equivale a leer un parámetro de ruta en ASP.NET MVC (`{id}` en la definición de la ruta).

## 9. Qué queda pendiente

Según `docs/arquitectura-y-requisitos.md` §7.2, además del comentario de auditoría, el diseño original pide un **Custom Field** numérico en Trello con el total limpio de minutos (visible directamente en la tarjeta, no solo en los comentarios). Eso todavía no está implementado — es la función `ensureTimeCustomField` en `backend/src/services/trelloClient.ts`, que sigue como TODO. Requiere habilitar el Power-Up "Custom Fields" en el tablero (por API) y crear el campo si no existe.
