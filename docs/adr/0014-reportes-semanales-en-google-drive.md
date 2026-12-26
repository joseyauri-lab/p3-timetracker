# ADR-0014: Reportes semanales en Google Drive, con una hoja por persona

- **Estado:** Propuesta
- **Fecha:** 2026-12-26

## Contexto

GIQ-XR lleva las horas en una hoja de Google y entrega un PDF por semana. Se armaban a mano. La app tiene los tiempos reales y debe producir los dos, a demanda y sin costo.

## Decisión

**Quién genera qué.** Cada persona genera solo sus horas. Un administrador genera las de cualquiera. Los administradores se nombran en `REPORT_ADMIN_ACCOUNTS` con el id de su cuenta, que confirma Trello o Atlassian al entrar. No se usa el correo: la app no guarda los de Jira.

**Un administrador habilita a cada persona,** con el nombre corto de sus archivos y su nombre completo. A la app puede entrar cualquiera con una cuenta de Trello, y sin este paso podría crear archivos en el Drive de la compañía o firmar con el nombre de otro. De paso, las cuentas de Trello y de Jira de una persona suman en un solo reporte.

**Una hoja por persona,** llamada `<nombre>-GIQ-XR Hours Detail`. La app la busca por ese nombre en la carpeta y, si no existe, la crea. Los PDF se llaman `<nombre>-GIQ-XR_Weekly_Hours_Report_AAAA-Wss.pdf`.

**El nombre oficial se asigna por tablero o por épica de Jira.** En el Jira de GIQ-XR un solo proyecto reúne varios proyectos de clientes, uno por épica, así que el tablero no alcanza para distinguirlos.

**La hoja se escribe con cuidado.** Solo cambian las filas de la semana, en un único `batchUpdate`. La app se detiene sin escribir si la hoja no tiene la forma esperada o si cambiaría horas facturadas, y al terminar vuelve a leer y compara.

**Google con una cuenta de servicio y su API directa,** sin la librería `googleapis`, que es muy grande para las pocas llamadas que se usan. **El PDF se dibuja con `pdfkit`:** un navegador sin pantalla no cabe en la memoria del plan gratis de Render.

**La hora de Vancouver es UTC-7 fijo.** Columbia Británica dejó de cambiar la hora en 2026, y un servidor con datos de zonas horarias viejos usaría UTC-8 en invierno. Por eso los reportes no sirven para fechas anteriores a marzo de 2026.

## Consecuencias

- Quien tenga acceso a la carpeta de Drive ve los reportes de todos, aunque en la app cada uno genere solo los suyos.
- La app guarda el nombre de las personas habilitadas, escrito por un administrador. No viene de Atlassian (ver ADR-0013).
- Si cambia el nombre corto de alguien, hay que renombrar también su hoja, o la app creará una nueva.
- El texto adicional de la semana no se guarda: al generarla de nuevo hay que volver a escribirlo.
- Entre que la app lee la hoja y la escribe pasa un instante en el que otra persona podría editarla. La comprobación final lo detecta, pero no lo impide.
- Con más de una instancia del backend, el bloqueo de publicaciones simultáneas tendría que pasar a la base.
