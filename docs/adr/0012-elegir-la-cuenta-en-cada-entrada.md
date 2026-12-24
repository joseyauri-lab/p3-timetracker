# ADR-0012: Elegir la cuenta en cada entrada

- **Estado:** Propuesta
- **Fecha:** 2026-12-24

## Contexto

Con una sesión abierta en el navegador, elegir Trello entraba directo a los tableros de esa cuenta, sin decir cuál era. Quien tiene dos cuentas veía los tableros de la otra. Cerrar la sesión de la app tampoco alcanzaba: Trello sigue abierto en el navegador con su propia cuenta, y volvía a conectar la misma.

## Decisión

- Elegir Trello pasa siempre por la página de Trello, aunque haya una sesión abierta.
- Al volver, la app dice qué cuenta se conectó y espera a que la persona continúe o elija otra.
- El encabezado muestra siempre el usuario conectado. Si en otra pestaña se entra con otra cuenta, las demás se actualizan.
- La sesión termina al cerrar el navegador, tras 12 horas sin uso o con "Cerrar sesión". Reemplaza los 30 días de [ADR-0010](0010-sesiones-en-el-servidor-y-uso-en-equipo.md). Recargar la página no la termina.
- Al cerrar sesión, la app avisa que Trello puede seguir abierto y explica cómo cambiar de cuenta ahí.

## Consecuencias

- Hay un paso más en cada entrada.
- La app no puede cerrar la sesión de Trello: es de otro sitio, y la persona la usa también fuera de la app.
- Un navegador configurado para "continuar donde lo dejaste" puede conservar la sesión al cerrarse. En ese caso vale el límite de 12 horas.
- Los cronómetros corren en el servidor: cerrar la sesión no los detiene.
