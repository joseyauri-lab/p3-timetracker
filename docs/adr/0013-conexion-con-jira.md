# ADR-0013: Conexión con Jira y horas como registros de trabajo

- **Estado:** Propuesta
- **Fecha:** 2026-12-24

## Contexto

GIQ-XR lleva sus actividades en Jira. La app tenía que ofrecer lo mismo que con Trello: entrar con la cuenta propia, ver solo lo que esa cuenta puede abrir y dejar el tiempo registrado allá.

## Decisión

**Entrada.** OAuth 2.0 (3LO) de Atlassian, con las reglas de [ADR-0012](0012-elegir-la-cuenta-en-cada-entrada.md). El token vence en una hora y el servidor lo renueva con otro de un solo uso; si ya no puede, pide conectarse de nuevo.

**Un proyecto de Jira es un tablero de la app,** con una columna por estado. No se usan los tableros propios de Jira porque piden permisos aparte, leer sus columnas exige administrarlos y los proyectos de tipo negocio no aparecen en esa API (uno de los dos de GIQ-XR es de ese tipo). Las actividades terminadas se ven durante 14 días.

**El tiempo va al registro de trabajo de la actividad,** a nombre de la persona:

| En la app | En Jira |
|---|---|
| Detener el cronómetro | Un registro con la hora de inicio y la duración |
| Corregir hacia arriba | Un registro por la diferencia, con el motivo |
| Corregir hacia abajo | Se recortan o borran los registros que creó la app, desde el más reciente, porque Jira no admite tiempo negativo |
| Cierre a las 12 horas | Nada, porque no suma tiempo |

**Si Jira no responde,** el tiempo queda guardado en la app y pendiente de envío. Se reintenta al abrir la actividad o al registrar más tiempo en ella. Cada registro lleva el id de la app en una propiedad, y antes de crear uno se comprueba que no exista.

**No se guardan el nombre ni el correo de quien entra con Jira.** Atlassian [exige](https://developer.atlassian.com/cloud/jira/platform/user-privacy-developer-guide/) a las apps que guardan datos personales informar cada semana qué cuentas tienen. La base guarda solo el id de la cuenta, y el nombre se le pide a Jira al mostrarlo.

## Consecuencias

- Las cuentas de Trello y de Jira de una misma persona son dos personas para la app: sus horas no se suman entre sí.
- Las horas cargadas directamente en Jira no se cuentan en la app, y una corrección no las toca.
- Una corrección hacia abajo que borra un registro completo no deja el motivo en Jira; queda en la app.
- Dentro de "en curso", el orden de las columnas puede no ser el del tablero de Jira.
- Los reportes de equipo tendrán que pedirle los nombres a Jira.
- Cada persona necesita en Jira los permisos "Work on issues" y, para corregir, editar y borrar sus propios registros de trabajo.
- La renovación de tokens y el envío se ordenan en la memoria del proceso: con más de una instancia del backend habría que pasarlos a la base.
