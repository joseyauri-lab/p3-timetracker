# Reportes semanales

En **Reportes**, cada persona elige una semana, revisa sus horas y genera el PDF y su hoja de Google. Las decisiones están en el [ADR-0014](adr/0014-reportes-semanales-en-google-drive.md).

## Configuración (una sola vez)

Todo va en el backend de Render, en **Environment**. Nada de esto se sube a Git, que es público.

### 1. Administrador

1. Entra a la app con la cuenta que va a administrar y abre **Reportes**. Se ve "Código de tu cuenta".
2. Copia ese código en `REPORT_ADMIN_ACCOUNTS`. Para más de una cuenta, sepáralas con comas.

Con esto ya se puede ver y descargar el PDF.

### 2. Google

1. En [Google Cloud](https://console.cloud.google.com/), crea un proyecto y activa **Google Sheets API** y **Google Drive API**.
2. En **IAM y administración → Cuentas de servicio**, crea una cuenta, sin roles.
3. En esa cuenta, **Claves → Agregar clave → JSON**. Se descarga un archivo.
4. Comparte la carpeta de Drive con el correo de la cuenta de servicio (termina en `iam.gserviceaccount.com`), como **Colaborador** o editor. Comparte también el logo si está en otra carpeta.

Si Google no deja crear la clave o compartir la carpeta, lo bloquea una política de la organización y lo cambia el administrador de Google.

| Variable | Valor |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_KEY` | Todo el contenido del archivo JSON, tal cual o en base64 |
| `HOURS_DRIVE_FOLDER_ID` | Lo que va después de `/folders/` en la dirección de la carpeta |
| `REPORT_LOGO_FILE_ID` | Lo que va entre `/d/` y `/view` en el enlace del logo (PNG o JPG) |
| `REPORT_START_DATE` | Primer lunes que genera la app. Por defecto, `2026-12-21`; nunca antes de marzo de 2026 |

### 3. Personas y proyectos

En **Reportes → Personas y proyectos**:

1. Agrega a cada persona y asígnale sus cuentas.
2. Escribe el nombre oficial de cada tablero o épica con tiempo, igual que en la hoja de horas.

**Si alguien ya tiene una hoja,** renómbrala a `<nombre corto>-GIQ-XR Hours Detail` antes de su primer reporte. Si no, la app crea una nueva.

## Qué escribe en la hoja

- `DAILY DETAIL`: reemplaza las filas de la semana.
- `CONSOLIDATED SUMMARY`: agrega o quita las filas de la semana, conserva `Billed` y actualiza el total.

No ordenes las filas de otra forma ni cambies los encabezados: la app se detiene si no reconoce la hoja. Los filtros no molestan.
