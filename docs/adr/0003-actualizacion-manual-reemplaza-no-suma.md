# ADR-0003: La actualización manual reemplaza el total acumulado, no lo suma

- **Estado:** Aceptada. Desde el [ADR-0010](0010-sesiones-en-el-servidor-y-uso-en-equipo.md), lo que se reemplaza es el tiempo propio, no el de todos.
- **Fecha:** 2026-09-05

## Contexto

La primera implementación de "Actualizar" trataba el valor ingresado como un delta adicional a sumar sobre el acumulado existente (igual que el cronómetro). Al revisarlo, se identificó que esto no reflejaba el caso de uso real: una actualización manual existe para **corregir** un total que quedó mal (por ejemplo, un cronómetro que se olvidó detener), no para sumar tiempo nuevo — eso ya lo cubre "Contabilizar".

## Decisión

El campo de "Actualizar" pide el **total acumulado correcto**, no un delta. El backend:
- Calcula la diferencia (`delta = totalNuevo − totalAnterior`) solo para dejarla registrada en el historial (`TimeEntry.durationMinutes`) con fines de auditoría.
- Reemplaza directamente `CardCache.accumulatedMinutes` con el valor nuevo (no lo incrementa).
- El formulario muestra el acumulado actual como referencia antes de pedir el nuevo valor, para que el usuario corrija en vez de tener que recalcular de memoria.
- La justificación sigue siendo obligatoria en ambos casos.

## Consecuencias

- El significado de "Actualizar" es inequívoco: reemplazo total, con justificación. Ningún otro flujo suma tiempo salvo el cronómetro.
- El comentario de auditoría en Trello muestra tanto el delta como el nuevo acumulado (`Actualización manual: +00h 00m — Acumulado: 00h 00m — Justificación: ...`), preservando trazabilidad aunque el usuario piense en términos de total.
