# ADR-0010: Sesiones en el servidor y varias personas por tarjeta

- **Estado:** Propuesta
- **Fecha:** 2026-12-23

## Contexto

1. El token de Trello, que permite actuar en Trello en nombre de la persona, quedaba en texto plano en `localStorage` y viajaba en cada request. Cualquier script que lograra correr en la página podía leerlo.
2. El código del cronómetro llamaba directamente a Trello, y Jira viene después.
3. Una tarjeta admitía un solo cronómetro entre todas las personas, y "Actualizar" reemplazaba el total de todos.

## Decisión

**Sesión.** El token llega al servidor una vez, al entrar, y se queda ahí cifrado ([ADR-0006](0006-cifrado-del-token-de-trello-en-reposo.md)). El navegador recibe una cookie con un valor al azar, `HttpOnly`, `Secure` y `SameSite=Strict`. La tabla `sessions` guarda solo su hash. La sesión vence tras 30 días sin uso (desde [ADR-0012](0012-elegir-la-cuenta-en-cada-entrada.md), 12 horas o al cerrar el navegador), y al cerrarla se borra en el servidor. Si la persona revoca el acceso en Trello, la sesión termina.

**Un solo dominio.** El frontend y el backend están en subdominios distintos de `onrender.com`, que los navegadores tratan como sitios ajenos, y varios rechazarían la cookie. Una regla `/api/*` en el frontend de Render lleva esas rutas al backend, y el proxy de Vite hace lo mismo en desarrollo. Con eso CORS sobra y se quitó. Las respuestas de `/api` llevan `Cache-Control: no-store`, para que la red de distribución del frontend no guarde datos de una persona.

**Proveedores.** Trello queda detrás de la interfaz `TaskProvider` (`backend/src/services/providers/`). La API usa los ids propios de `boards` y `work_items`, no los de Trello. Iniciar o corregir sigue comprobando con el proveedor que la persona es miembro del tablero; detener no le pregunta nada.

**Varias personas.** Cada persona tiene su propio cronómetro en la tarjeta. "Actualizar" reemplaza solo el tiempo propio, con justificación obligatoria. La pantalla muestra "Tu tiempo" y "Entre todos", sin detallar las horas de cada uno: quién puede ver las de los demás está por decidir. El comentario del cierre automático a las 12 horas sale con la cuenta del dueño del cronómetro, no con la de quien miró la tarjeta.

**Límite de solicitudes.** Se cuenta por persona cuando hay sesión, porque una oficina comparte la IP. En el inicio de sesión solo cuentan los intentos fallidos.

## Alternativas consideradas

- **Cookie entre dominios (`SameSite=None`):** Safari y otros navegadores la bloquean por ser de terceros.
- **JWT en el navegador:** no se puede anular antes de que venza, y tendría que guardarse donde los scripts lo leen.
- **Dominio propio:** también resuelve la cookie, pero tiene costo. Es la salida si la regla de Render no sirviera.

## Consecuencias

- La regla `/api/*` es obligatoria: sin ella la app no funciona ([despliegue.md](../despliegue.md) §4).
- `VITE_API_URL` ya no se usa.
- Todas las personas tienen que volver a entrar una vez. Los enlaces guardados a un tablero o una tarjeta dejan de servir.
- El frontend y el backend de versiones distintas no se entienden: para volver atrás hay que hacer Rollback en los dos.
- Cambiar `ENCRYPTION_KEY` obliga a todos a volver a entrar, porque ahora el token guardado sí se usa.
