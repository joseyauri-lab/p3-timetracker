# Cómo funciona el registro de tiempo — caché local + sincronización con Trello

Este documento explica, en detalle, cómo quedaron implementadas las pantallas de tarjetas y el registro de tiempo (el cronómetro y "Corregir mi tiempo", que antes se llamaban Contabilizar y Actualizar). Está pensado como referencia técnica para explicar el proyecto — por ejemplo, en una entrevista o al presentar el portafolio.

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

1. Cuando el usuario ve un tablero o una tarjeta, la app **copia esos datos a su propia base de datos** (Postgres) — eso es tener una **caché** de los datos externos.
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

La base de datos tiene tres tablas relacionadas: `boards` → `work_items` → `time_entries` (ver `docs/arquitectura-y-requisitos.md` §5). Una tarjeta (`WorkItem`) **no puede existir sin su tablero** (`Board`) — es una llave foránea, igual que en SQL Server. Por eso el backend guarda primero los tableros (al visitar "Tus tableros") y solo después puede guardar las tarjetas de ese tablero.

## 5. Endpoints nuevos del backend (API REST propia)

| Método + ruta | Qué hace |
|---|---|
| `GET /api/boards` | Trae los tableros de Trello y los guarda en caché local. Sus ids, y los de las tarjetas, son los de esta base, no los de Trello |
| `GET /api/boards/:boardId/cards` | Trae las tarjetas del tablero, las guarda en caché, y les agrega el tiempo propio y el de todos, de la base local |
| `GET /api/boards/:boardId/cards/:cardId` | Detalle de una tarjeta puntual — con el historial propio |
| `GET /api/timer/active` | Los cronómetros en curso de la persona, para la barra que se ve en todas las pantallas |
| `POST /api/timer/start` | Crea una entrada de tiempo con hora de inicio |
| `POST /api/timer/stop` | Solo para quien lo inició, y una sola vez aunque la orden llegue repetida ([ADR-0008](adr/0008-identidad-verificada-y-detener-idempotente.md)). Calcula la duración, suma el acumulado local, y postea el comentario de auditoría en Trello |
| `POST /api/time/manual` | Reemplaza el tiempo propio en la tarjeta, con justificación obligatoria; postea el comentario en Trello |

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

## 9. Ciclo de vida del cronómetro: resume y cierre automático por abandono

Al principio, el modal del cronómetro decía "cerrar esta pestaña no lo pierde" — cierto a medias: el dato (`TimeEntry.startedAt`) sí sobrevivía en la base, pero la pantalla nunca preguntaba si ya había uno abierto, así que siempre volvía a mostrar los botones de inicio. Esto se corrigió con dos piezas que trabajan juntas:

**a) Resume real.** Cada vez que se consulta una tarjeta (`GET /api/boards/:boardId/cards/:cardId`) o la lista de tarjetas de un tablero (`GET /api/boards/:boardId/cards`), el backend busca si existe un `TimeEntry` con `startedAt` puesto y `stoppedAt` vacío para esa tarjeta. Si la persona tiene uno, lo devuelve en `timers.mine`; en `timers.others` dice cuántas personas más están contabilizando. El frontend pide además `GET /api/timer/active` en cada pantalla (`SignedIn.tsx`), y si la tarea abierta tiene un cronómetro, salta directo a la pantalla de conteo (`Task.tsx`) en vez de mostrar los botones — ya no depende de que el navegador "recuerde" nada, la fuente de verdad es siempre la base de datos.

**b) Cierre automático por abandono (tope de 12 horas).** Un `TimeEntry` abierto no es un proceso corriendo — es solo una fila con una fecha de inicio, no consume CPU ni memoria mientras nadie lo mira. El riesgo real no es de recursos del servidor, sino de **datos**: si alguien olvida detenerlo, la tarjeta terminaría mostrando semanas acumuladas que nadie trabajó. Por eso, la misma consulta que busca los cronómetros (`getActiveTimers` en `timerLifecycle.ts`) también revisa cuánto lleva abierto: si pasó el tope (`TIMER_AUTO_CLOSE_HOURS = 12`), lo cierra ahí mismo con duración **cero** — no se acredita ningún tiempo — y postea un comentario de auditoría en Trello (⚠️) para que el supervisor pueda preguntar qué pasó. Si el trabajo sí se hizo, la corrección se hace a mano con "Corregir mi tiempo" (que ya exige justificación). Este diseño evita dos problemas a la vez: que alguien use un olvido para sumar horas no trabajadas, y que un `TimeEntry` quede abierto para siempre sin que nadie se entere.

No hay ningún job ni cron corriendo en segundo plano — eso tendría un costo de infraestructura fuera del alcance de este proyecto. La revisión ocurre "de paso" (lazy) cada vez que alguien consulta una tarjeta o un tablero; si nadie vuelve a mirarla, el registro simplemente queda abierto en la base (sin costo) hasta la próxima visita.

**c) Marca visual.** Con esa misma lista, todas las pantallas muestran arriba una barra por cada cronómetro en curso (`TimerStrip.tsx`), y las tarjetas y tableros que tienen uno se destacan.

## 10. Qué queda pendiente

Según `docs/arquitectura-y-requisitos.md` §7.2, además del comentario de auditoría, el diseño original pide un **Custom Field** numérico en Trello con el total limpio de minutos (visible directamente en la tarjeta, no solo en los comentarios). Eso todavía no está implementado — es la función `ensureTimeCustomField` en `backend/src/services/trelloClient.ts`, que sigue como TODO. Requiere habilitar el Power-Up "Custom Fields" en el tablero (por API) y crear el campo si no existe.
