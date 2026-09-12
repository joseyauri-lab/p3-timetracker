# ADR-0002: Caché local como fuente de verdad, sincronización con Trello no bloqueante

- **Estado:** Aceptada
- **Fecha:** 2026-09-01

## Contexto

La app depende de Trello para mostrar tableros/tarjetas y para dejar un rastro de auditoría (comentarios). Trello es un servicio externo: puede estar caído, responder lento, o aplicar límites de solicitudes (rate limiting). Si cada acción del usuario dependiera de una respuesta exitosa de Trello, cualquier falla externa tumbaría la app entera.

## Decisión

1. Cada tablero y tarjeta que el usuario visita se **cachea localmente** (SQLite) mediante `upsert` (actualiza si existe, crea si no).
2. El tiempo acumulado (`CardCache.accumulatedMinutes`) se calcula y guarda **primero en la base local** — es la fuente de verdad de la app, no Trello.
3. Recién después, la app intenta postear el comentario de auditoría en Trello, envuelto en su propio `try/catch`, separado del resto de la operación. Si falla, se registra el error (`syncedToTrello: false`) pero la respuesta al usuario ya fue exitosa.

## Consecuencias

- Un fallo de Trello nunca bloquea al usuario ni le hace perder un registro de tiempo ya calculado — **degradación controlada** (graceful degradation).
- Los reportes de Fase 2 pueden construirse leyendo directamente la base local, sin depender de la disponibilidad de Trello ni de sus límites de solicitudes (ver ADR-0005, que además confirma que esta decisión hace innecesario cualquier campo adicional en Trello para ese fin).
- Contrapartida asumida: si el posteo de un comentario falla y nadie lo reintenta manualmente, ese comentario específico queda "pendiente" (`syncedToTrello: false`) sin un mecanismo automático de reintento — aceptable para v1, señalado como mejora futura.
