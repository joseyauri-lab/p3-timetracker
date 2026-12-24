# ADR-0006: Cifrar el token de Trello en reposo

- **Estado:** Aceptada. Desde el [ADR-0010](0010-sesiones-en-el-servidor-y-uso-en-equipo.md), la app sí descifra este token para llamar a Trello; ya no llega en cada request.
- **Fecha:** 2026-09-12

## Contexto

El token de Trello de cada usuario se guarda en la tabla `users` para tener un registro asociado a su cuenta. El scaffold inicial lo guardaba en texto plano — aceptable para probar el flujo, pero un riesgo real si la base de datos llegara a filtrarse (un backup expuesto, acceso no autorizado al archivo `.db`): ese token permite actuar en Trello en nombre de la persona.

## Decisión

Cifrar el token con **AES-256-GCM** (cifrado simétrico autenticado) antes de guardarlo, usando una clave de 32 bytes en la variable de entorno `ENCRYPTION_KEY` (nunca en el repo). El valor guardado incluye el IV y el authTag necesarios para descifrar, concatenados en un solo string (`iv:authTag:datos`, todo en hexadecimal) — ninguno de los dos es secreto por sí solo, solo la clave lo es.

Implementado en `backend/src/services/cryptoService.ts` (`encrypt`/`decrypt`), usado por `auth.routes.ts` al guardar el token. El resto de la app nunca lee el token cifrado de la base para operar — cada request trae su propio token sin cifrar en el header `x-trello-token` (ver `docs/como-funciona-registro-de-tiempo.md`), así que `decrypt()` existe para completitud/uso futuro, no porque el flujo actual lo invoque.

## Alternativas consideradas

- **Hashear el token (como una contraseña):** descartado — un hash es de un solo sentido, y la app necesita poder recuperar el token real más adelante si algún proceso lo llegara a necesitar. El cifrado (reversible con la clave) es lo correcto aquí, no el hasheo (irreversible).
- **Cifrado a nivel de base de datos (SQLCipher u otro):** más robusto en teoría, pero añade una dependencia binaria adicional al proyecto por un solo campo sensible — desproporcionado para el alcance actual.

## Consecuencias

- Si la base de datos se filtrara, el token no es utilizable sin la clave de cifrado (que vive solo en la variable de entorno del servidor, nunca en el repo ni en la base).
- Requiere generar y gestionar `ENCRYPTION_KEY` como secreto en cada ambiente (dev, UAT, producción) — cada ambiente debe tener su propia clave, nunca la misma (ver `docs/despliegue.md`).
