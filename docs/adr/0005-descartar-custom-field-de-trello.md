# ADR-0005: Descartar el Custom Field numérico de Trello

- **Estado:** Aceptada (revierte la intención original del §7.2/§2.1 de `arquitectura-y-requisitos.md`)
- **Fecha:** 2026-09-12

## Contexto

El diseño original (v1) planteaba escribir el tiempo acumulado en un **Custom Field** numérico de Trello, además del comentario de auditoría, para que el total fuera visible directamente en la cara de la tarjeta. Al investigar la implementación:

1. Trello **retiró el Power-Up gratuito "Custom Fields"** — la función nativa hoy requiere el plan pago Standard de Trello o superior (verificado en la documentación oficial de soporte de Atlassian, septiembre 2026). Esto viola el requisito de costo cero del proyecto.
2. Aparte del costo, Trello **ya no permite que apps de terceros habiliten Power-Ups por API** (deprecado; solo clientes propios de Trello pueden hacerlo) — aunque el costo no fuera un problema, la activación no se puede automatizar.
3. Se evaluó una alternativa gratuita (escribir el total en la descripción de la tarjeta), pero se descartó por ser una segunda representación del mismo dato en Trello, sin aportar nada que el comentario de auditoría no tuviera ya, a cambio de complejidad de mantenimiento (parsear/reemplazar una porción de la descripción sin romper lo que el usuario haya escrito ahí).
4. Los reportes de Fase 2 no necesitan leer nada de Trello: la base de datos local (`CardCache.accumulatedMinutes`, ver ADR-0002) ya es la fuente de verdad.

## Decisión

No se implementa ningún campo adicional en Trello. La visibilidad del tiempo en Trello queda cubierta enteramente por el comentario de auditoría (HU-06). Los reportes de Fase 2 leerán directamente de la base de datos local.

## Consecuencias

- Se elimina una dependencia de una función paga de Trello, preservando el costo cero del proyecto.
- `BoardCache.customFieldId` queda como columna sin uso en el esquema (se deja tal cual, sin quitarla, para no complicar una migración por un campo `NULL` inofensivo).
- Cualquier persona que retome este tema en el futuro debería releer este ADR antes de intentarlo de nuevo — las restricciones de Trello podrían volver a cambiar.
