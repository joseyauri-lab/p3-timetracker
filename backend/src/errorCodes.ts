// Errores que la API le puede mostrar a la persona. Viaja el código, y la pantalla lo
// traduce (frontend/src/i18n/). Al agregar uno aquí, frontend/test/i18n.test.ts falla
// hasta que exista su texto en los tres idiomas.
export const ERROR_CODES = [
  "bad_request", // la pantalla mandó algo mal formado; no lo causa la persona
  "session_ended",
  "reconnect",
  "not_connected",
  "not_configured", // faltan las claves de la aplicación en el servidor
  "no_site", // la cuenta de Atlassian no tiene ningún sitio de Jira
  "access_denied",
  "provider_down",
  "too_many_requests",
  "too_many_sign_ins",
  "board_not_found",
  "task_not_found",
  "not_a_member",
  "not_your_timer",
  "invalid_time",
  "reason_required",
  "invalid_work_date",
  "report_not_enabled", // un administrador todavía no habilitó a la persona
  "report_admin_only",
  "report_week_unavailable",
  "report_blocked", // hay tableros sin nombre oficial o días en negativo
  "report_running",
  "report_name_taken",
  "report_name_invalid",
  "report_billed", // cambiaría horas ya facturadas
  "report_sheet_unexpected", // la hoja no tiene la forma esperada
  "report_check_failed",
  "report_google_denied",
  "internal",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
