# Historias de usuario — P3-TimeTracker

Este documento reconstruye, en retrospectiva, lo que la app ya hace como historias de usuario con criterios de aceptación — el formato moderno equivalente al antiguo "documento funcional". No se escribieron antes de construir cada pieza (partimos de la idea general en `arquitectura-y-requisitos.md` y fuimos ajustando en el camino); quedan documentadas ahora para que cualquier persona nueva entienda **qué** hace la app sin tener que leer el código.

Formato: `Como <rol>, quiero <acción>, para <beneficio>` + criterios de aceptación verificables.

---

## Épica 1 — Autenticación con Trello o Jira

### HU-01 — Conectar mi cuenta de Trello
**Como** usuario, **quiero** conectar mi cuenta de Trello con un clic, **para** no tener que crear ni recordar una contraseña nueva para esta app.

**Criterios de aceptación:**
- La primera pantalla pregunta dónde están mis tareas: Trello o Jira.
- Al elegir Trello, soy redirigido a la pantalla oficial de autorización de Trello.
- Si apruebo el acceso, vuelvo a la app ya con sesión iniciada.
- Cada usuario autoriza con su propia cuenta — nadie necesita pedir o generar un token manualmente (ver `docs/adr/` para el porqué del flujo elegido).
- Cada vez que elijo Trello paso por su página, y al volver veo qué cuenta se conectó: puedo continuar o usar otra.
- Al cerrar sesión o cerrar el navegador tengo que entrar de nuevo. Recargar la página no me saca, y mis cronómetros siguen corriendo.
- Todas las pantallas muestran con qué usuario de Trello estoy conectado.
- Mi token de Trello no queda en el navegador; se guarda cifrado en el servidor, nunca en texto plano (ver ADR-0006).

### HU-10 — Usar la app en mi idioma
**Como** usuario, **quiero** usar la app en inglés, francés o español, **para** trabajar en el idioma en que me siento cómodo.

**Criterios de aceptación:**
- La app arranca en inglés. El selector de idioma está en todas las pantallas.
- Mi elección queda en mi perfil y me sigue a otros navegadores.
- También cambian los errores, las fechas y los comentarios que quedan en Trello a mi nombre. Los nombres de tableros, columnas y tarjetas se ven como están en Trello.

---

## Épica 2 — Navegación de tableros y tarjetas

### HU-02 — Ver mis tableros organizados por workspace
**Como** usuario con varios tableros (posiblemente en distintos workspaces de Trello), **quiero** verlos agrupados por workspace y ordenados alfabéticamente, **para** encontrar el que busco sin desplazarme por una lista plana.

**Criterios de aceptación:**
- Los tableros se agrupan bajo el nombre de su workspace de Trello; los que no pertenecen a ninguno caen en "Tableros personales".
- Dentro de cada grupo, los tableros están ordenados alfabéticamente según el idioma elegido (tildes y mayúsculas no alteran el orden esperado).
- Los grupos mismos también están ordenados alfabéticamente.

### HU-03 — Ver las tarjetas de un tablero agrupadas por columna
**Como** usuario, **quiero** ver las tarjetas de un tablero agrupadas por su columna de Trello y ordenadas alfabéticamente dentro de cada una, **para** ubicar una tarjeta puntual en tableros con muchas tarjetas.

**Criterios de aceptación:**
- Las columnas se muestran en el mismo orden en que aparecen en Trello (izquierda a derecha), no alfabético.
- Las tarjetas dentro de cada columna sí están ordenadas alfabéticamente.
- Una columna sin tarjetas igual se muestra (con su título, vacía).
- Cada tarjeta muestra a quién está asignada, y puedo ver solo las mías con "Asignadas a mí".

---

## Épica 3 — Registro de tiempo

### HU-04 — Contabilizar tiempo con un cronómetro en vivo
**Como** usuario, **quiero** iniciar un cronómetro sobre una tarjeta mientras trabajo en ella, **para** registrar el tiempo real sin tener que calcularlo a mano después.

**Criterios de aceptación:**
- Al presionar "Iniciar cronómetro", arranca un cronómetro visible en pantalla completa.
- La duración real se calcula en el servidor (`ahora − hora de inicio`), nunca contando el tiempo transcurrido en el navegador — cerrar la pestaña no altera el cálculo final.
- Al presionar "Detener y guardar", el tiempo transcurrido (redondeado a minutos) se suma al acumulado de la tarjeta.
- Varias personas pueden contabilizar la misma tarjeta a la vez, cada una con su cronómetro.
- Se puede tener más de una tarjeta contabilizando en paralelo (caso válido aunque poco frecuente — ver HU-08).

### HU-05 — Actualizar el tiempo manualmente, con justificación obligatoria
**Como** usuario, **quiero** corregir a mano mi tiempo en una tarjeta cuando me olvidé de detener el cronómetro, **para** que el registro final sea correcto sin perder trazabilidad de por qué cambió.

**Criterios de aceptación:**
- El formulario de "Corregir mi tiempo" muestra mi tiempo actual como referencia antes de pedir el nuevo valor.
- El valor ingresado **reemplaza** mi tiempo — no se suma al existente, y no cambia las horas de otras personas.
- La justificación es un campo de texto obligatorio; no se puede enviar vacío.
- Queda guardada la diferencia entre el valor anterior y el nuevo, para que el historial siga siendo legible como una sucesión de cambios.

### HU-06 — Ver el registro reflejado en Trello
**Como** usuario (o alguien que supervisa el tablero), **quiero** ver cada sesión de tiempo como un comentario en la tarjeta de Trello, **para** tener trazabilidad sin depender de esta app para auditar.

**Criterios de aceptación:**
- Cada vez que se detiene un cronómetro o se confirma una actualización manual, se postea un comentario con el formato `Tiempo registrado: +00h 00m — Total: 00h 00m` (o su equivalente para correcciones, incluyendo el motivo), en mi idioma.
- Si Trello no responde (caído, límite de solicitudes), el registro local no se pierde — el historial de la tarea avisa que el comentario no llegó, sin bloquear al usuario (ver ADR-0002).

### HU-07 — Retomar un cronómetro después de cerrar la pestaña
**Como** usuario, **quiero** que si cierro la pestaña con un cronómetro corriendo y vuelvo más tarde a esa misma tarjeta, la app me lleve directo a la pantalla de conteo, **para** confiar en que el tiempo no se pierde ni tengo que recordar reiniciar nada.

**Criterios de aceptación:**
- Al entrar a una tarjeta con un cronómetro activo (no vencido), la app muestra la pantalla de conteo automáticamente, sin pasos manuales.
- Si el cronómetro lleva más de 12 horas corriendo sin que nadie lo haya detenido, se considera abandonado: se cierra automáticamente sin acreditar tiempo, y se dela un comentario de auditoría marcando el cierre automático (ver ADR-0004).

### HU-08 — Detectar de un vistazo qué hay "en curso"
**Como** usuario con varias tarjetas o tableros, **quiero** ver una marca visual en cualquier tarjeta o tablero que tenga un cronómetro corriendo, **para** ubicarlo sin tener que entrar a cada uno.

**Criterios de aceptación:**
- Todas las pantallas muestran arriba una barra por cada cronómetro mío en curso, con el tiempo, un enlace a la tarea y el botón para detenerlo.
- Una tarjeta donde tengo un cronómetro activo se destaca y muestra el tiempo corriendo. Si es de otra persona, lo dice en un texto aparte.
- Un tablero con al menos una tarjeta mía en curso también se destaca en la lista de tableros.
- Desde la pantalla del cronómetro, hay un enlace para volver a la lista de tarjetas sin detener el cronómetro activo (para poder atender otra tarjeta en paralelo).

### HU-06b — Ver el registro reflejado en Jira
**Como** usuario de Jira, **quiero** que mi tiempo quede en el registro de trabajo de la actividad, **para** no cargarlo dos veces.

**Criterios de aceptación:**
- Al detener el cronómetro aparece en Jira un registro a mi nombre, con la hora de inicio y la duración.
- Al corregir mi tiempo, la suma de los registros que creó la app queda igual a mi total. Los de otras personas y los que cargué directamente en Jira no cambian.
- Si Jira no responde, el historial dice que está pendiente y se envía al volver a abrir la actividad, sin duplicarse (ver ADR-0013).

### HU-10 — Generar mi reporte semanal
**Como** persona habilitada, **quiero** elegir una semana y generar mi reporte de horas, **para** entregarlo sin armarlo a mano.

**Criterios de aceptación:**
- Veo una vista previa con el total, el resumen por proyecto y el detalle por día antes de generar.
- Al generar se actualizan solo las filas de esa semana en mi hoja de horas y se guarda el PDF en Drive. Mis archivos empiezan con mi nombre. Repetirlo no duplica nada.
- No puedo generar si hay un tablero sin nombre oficial o un día en negativo, y la pantalla dice cuál.
- Una fila marcada como facturada no cambia: si el reporte la cambiaría, no se escribe nada.
- Solo puedo generar mis propias horas.

### HU-11 — Administrar los reportes
**Como** administrador, **quiero** generar el reporte de cualquier persona y definir quién participa, **para** tener las horas de toda la compañía con los mismos nombres de proyecto.

**Criterios de aceptación:**
- Elijo a la persona en la misma página del reporte.
- Asigno cada cuenta de Trello o Jira a una persona; dos cuentas de la misma persona suman en un solo reporte.
- Asigno el nombre oficial de cada tablero o épica de Jira, o lo dejo fuera de los reportes.
- Quien no es administrador no puede abrir ni cambiar esta configuración.

---

## Épica 4 — Identidad visual

### HU-09 — Una identidad visual propia, no la del empleador
**Como** autor del proyecto (para fines de portafolio), **quiero** que la app tenga una paleta de colores y tipografía propias, distintas de las que uso en mi trabajo, **para** que el proyecto se lea como una pieza personal e independiente.

**Criterios de aceptación:**
- Paleta y tipografía definidas y documentadas en `docs/estilo-visual.md`, aplicadas de forma consistente en todas las pantallas.
- El diseño es responsivo: usable tanto en escritorio como en un teléfono.
