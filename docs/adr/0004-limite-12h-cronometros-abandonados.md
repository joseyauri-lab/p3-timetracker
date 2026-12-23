# ADR-0004: Límite de 12 horas para cronómetros abandonados, cierre automático sin acreditar tiempo

- **Estado:** Aceptada
- **Fecha:** 2026-09-12

## Contexto

El cronómetro vive en el servidor (`TimeEntry.startedAt`, sin proceso corriendo — solo una fila con una fecha de inicio). Esto permite "resume" real: si alguien cierra la pestaña y vuelve después, la app puede devolverlo a la pantalla de conteo. Pero sin un tope, alguien podría olvidar detener el cronómetro por días, dejando una tarjeta con horas acumuladas que nadie trabajó realmente — un problema de **integridad de datos**, no de recursos del servidor (no hay ningún proceso "vivo" consumiendo CPU mientras el cronómetro está abierto).

## Decisión

Un `TimeEntry` abierto (`startedAt` sin `stoppedAt`) se revisa de forma perezosa (lazy) cada vez que alguien consulta esa tarjeta o el listado de tarjetas de su tablero — no hay ningún job/cron corriendo en segundo plano, porque eso tendría un costo de infraestructura fuera del alcance de este proyecto. Si al revisarlo ya pasaron más de **12 horas** desde `startedAt`:

- Se cierra automáticamente con **duración cero** — no se acredita ningún tiempo a la tarjeta.
- Se postea un comentario de auditoría (`⚠️ Cronómetro cerrado automáticamente...`) para que quede rastro y el supervisor pueda preguntar qué pasó.
- Si el trabajo sí se realizó, el usuario corrige el total a mano con "Actualizar" (ADR-0003), que exige justificación.

La misma regla se aplica si alguien le da "Detener" a un cronómetro que ya pasó las 12 horas (por ejemplo, una pestaña que quedó abierta): se cierra con duración cero, con el mismo comentario, y la pantalla explica cómo corregirlo. *(Aclarado el 2026-12-23: antes ese camino acreditaba toda la duración.)*

## Alternativas consideradas

- **Acreditar la duración real al vencer:** se descartó porque abriría la puerta a que alguien "olvide" el cronómetro a propósito para sumar horas no trabajadas.
- **Reiniciar el contador a cero sin dejar rastro:** se descartó porque borraría evidencia — el comentario de auditoría es lo que permite detectar y cuestionar el olvido.
- **Un job en segundo plano que revise cada tanto:** más "correcto" en el sentido de que el cierre ocurriría exactamente a las 12h, pero requiere infraestructura adicional (un proceso corriendo aparte) que no se justifica para este volumen de uso.

## Consecuencias

- Ningún cronómetro puede acumular tiempo indefinidamente sin que se note.
- El cierre no ocurre exactamente al llegar a las 12h, sino la próxima vez que alguien consulte esa tarjeta o tablero — aceptable porque no hay impacto visible mientras tanto (nadie ve nada raro hasta que efectivamente se consulta).
