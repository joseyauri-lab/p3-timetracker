# ADR-0011: Tres idiomas y elección de la aplicación al entrar

- **Estado:** Propuesta
- **Fecha:** 2026-12-24

## Contexto

1. La app estaba solo en español, con las frases escritas dentro de cada pantalla y también en las respuestas del servidor. El estándar de Jose para sus aplicaciones es inglés (por defecto), francés y español.
2. La primera pantalla solo hablaba de Trello, y Jira viene después.

## Decisión

**Textos.** Cada idioma es un archivo en `frontend/src/i18n/`. `en.ts` define qué textos existen, y TypeScript no compila si a otro le falta uno. No se usa una librería: tres archivos y un contexto de React alcanzan.

**Idioma de cada persona.** Es inglés hasta que elija otro, sin adivinarlo por el navegador. Lo que elige antes de entrar pasa a su perfil al entrar (`users.language`); si no eligió nada, se respeta el del perfil. Fechas y orden alfabético siguen el idioma.

**Errores.** El servidor manda un código (`{ "code": "not_a_member" }`) y, si el mensaje lo necesita, el nombre de la aplicación (`tool`). La pantalla pone la frase. Los códigos están en `backend/src/errorCodes.ts`, y una prueba del frontend falla si alguno no tiene texto.

**Comentarios en Trello.** Salen en el idioma de quien registró el tiempo, también cuando el cierre automático lo provoca otra persona.

**Primera pantalla.** Pregunta dónde están las tareas: Trello o Jira. Jira aparece como «próximamente» hasta que exista la conexión. Si ya hay una sesión abierta en el navegador, dice de qué cuenta es y deja seguir con ella o usar otra. El encabezado muestra siempre el usuario de Trello conectado. La primera versión entraba directo sin decir la cuenta, y quien tiene dos veía los tableros de la otra.

**Historial.** El detalle de una tarea muestra los registros propios. Los mockups mostraban también los de las demás personas, pero quién puede ver esas horas sigue por decidir ([ADR-0010](0010-sesiones-en-el-servidor-y-uso-en-equipo.md)).

## Consecuencias

- Todas las personas ven la app en inglés hasta que eligen otro idioma, también quienes ya la usaban en español.
- Los comentarios anteriores en Trello no cambian.
- Los nombres de tableros, columnas y tareas se ven como estén escritos en Trello.
- La API ya no devuelve `error` con una frase. El frontend y el backend de versiones distintas no se entienden: para volver atrás hay que hacer Rollback en los dos. La columna nueva no molesta a la versión anterior.
