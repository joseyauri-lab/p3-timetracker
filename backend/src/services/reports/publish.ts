import type { ReportPerson } from "../../generated/prisma/client.js";
import { HttpError } from "../../httpError.js";
import { getLogo, savePdf } from "./google.js";
import { openHoursSheet, updateHoursSheet } from "./hoursSheet.js";
import { pdfName, renderPdf } from "./pdf.js";
import { getWeeklyReport, isBlocked } from "./weekly.js";
import type { Week } from "./weeks.js";

export async function buildPdf(person: ReportPerson, week: Week, notes: string) {
  const report = await getWeeklyReport(person, week);
  if (isBlocked(report)) throw new HttpError(409, "report_blocked");
  return { report, name: pdfName(report), pdf: await renderPdf(report, notes, await getLogo()) };
}

// Una publicación a la vez por persona: dos juntas leerían la misma hoja y escribirían filas
// repetidas. Alcanza con la memoria del proceso porque hay uno solo (ver ADR-0013).
const running = new Set<number>();

// Actualiza la hoja y sube el PDF. Repetirlo no duplica nada, y completa lo que haya faltado.
export async function publishReport(person: ReportPerson, week: Week, notes: string) {
  if (running.has(person.id)) throw new HttpError(409, "report_running");
  running.add(person.id);
  try {
    // El PDF se arma antes de escribir: si no se puede, la hoja queda como estaba.
    const { report, name, pdf } = await buildPdf(person, week, notes);
    const sheet = await openHoursSheet(person.fileName);
    await updateHoursSheet(sheet.id, week, report.rows);
    const pdfUrl = await savePdf(name, pdf).then(
      (file) => file.webViewLink,
      (err: unknown) => {
        console.error("La hoja quedó al día, pero no se pudo subir el PDF:", err);
        return null;
      },
    );
    return { sheetUrl: sheet.webViewLink, pdfUrl };
  } finally {
    running.delete(person.id);
  }
}
