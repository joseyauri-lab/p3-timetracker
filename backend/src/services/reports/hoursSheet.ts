import { HttpError } from "../../httpError.js";
import {
  createSheetFile,
  findFile,
  getSpreadsheet,
  readRanges,
  renameFile,
  SHEET_TYPE,
  updateSpreadsheet,
  type DriveFile,
} from "./google.js";
import type { DayProject } from "./weekly.js";
import type { Week } from "./weeks.js";

// La hoja de horas de una persona. DAILY DETAIL tiene una fila por día y proyecto;
// CONSOLIDATED SUMMARY, una por semana y proyecto, una fila en blanco y el total sin
// facturar. La app solo escribe las filas de la semana que se genera (ver ADR-0014).

const DETAIL = "DAILY DETAIL";
const SUMMARY = "CONSOLIDATED SUMMARY";
const DETAIL_HEADERS = ["Date", "Project", "Minutes", "Hours"];
const SUMMARY_HEADERS = ["Year", "Week", "Project", "Hours", "Billed"];
const TOTAL_LABEL = "Total Unbilled Hours";

const DAY_MS = 24 * 60 * 60 * 1000;
// Las hojas de cálculo guardan las fechas como días desde el 30 de diciembre de 1899.
const toSerial = (date: string) => (Date.parse(date) - Date.UTC(1899, 11, 30)) / DAY_MS;

interface DetailRow {
  date: number;
  project: string;
  minutes: number;
}

interface SummaryRow {
  year: number;
  week: number;
  project: string;
  minutes: number; // NaN si la celda tiene un error
  billed: string;
}

interface HoursData {
  detail: DetailRow[]; // la fila 2 de la hoja es la posición 0
  summary: SummaryRow[];
}

const unexpected = (place: string) => new HttpError(409, "report_sheet_unexpected", place);
const isEmpty = (row: unknown[] = []) => row.every((cell) => cell === "" || cell === undefined || cell === null);

// Ante cualquier cosa que no reconozca se detiene, para no escribir en el lugar equivocado.
export function parseHours(detailCells: unknown[][], summaryCells: unknown[][]): HoursData {
  const checkHeaders = (sheet: string, cells: unknown[][], headers: string[]) => {
    if (headers.some((header, i) => cells[0]?.[i] !== header)) throw unexpected(`${sheet}!A1`);
  };
  checkHeaders(DETAIL, detailCells, DETAIL_HEADERS);
  checkHeaders(SUMMARY, summaryCells, SUMMARY_HEADERS);

  const detail = detailCells.slice(1).map(([date, project, minutes], i): DetailRow => {
    if (!Number.isInteger(date) || typeof project !== "string" || !project || typeof minutes !== "number") {
      throw unexpected(`${DETAIL}!A${i + 2}`);
    }
    return { date: date as number, project, minutes };
  });

  const totalAt = summaryCells.findIndex((row) => row[2] === TOTAL_LABEL);
  if (totalAt < 2 || !isEmpty(summaryCells[totalAt - 1])) throw unexpected(`${SUMMARY}: ${TOTAL_LABEL}`);
  const summary = summaryCells.slice(1, totalAt - 1).map(([year, week, project, hours, billed], i): SummaryRow => {
    if (!Number.isInteger(year) || !Number.isInteger(week) || typeof project !== "string" || !project) {
      throw unexpected(`${SUMMARY}!A${i + 2}`);
    }
    const minutes = typeof hours === "number" ? Math.round(hours * 1440) : NaN;
    return { year: year as number, week: week as number, project, minutes, billed: String(billed ?? "") };
  });

  const checkOrder = (sheet: string, keys: number[]) => {
    const at = keys.findIndex((key, i) => i > 0 && key < keys[i - 1]!);
    if (at !== -1) throw unexpected(`${sheet}!A${at + 2}`);
  };
  checkOrder(DETAIL, detail.map(({ date }) => date));
  checkOrder(SUMMARY, summary.map(({ year, week }) => year * 100 + week));
  return { detail, summary };
}

function sumByProject(rows: { project: string; minutes: number }[]): Map<string, number> {
  const sums = new Map<string, number>();
  for (const { project, minutes } of rows) sums.set(project, (sums.get(project) ?? 0) + minutes);
  return sums;
}

function weekRows({ detail, summary }: HoursData, { year, week, from, to }: Week) {
  const [first, last] = [toSerial(from), toSerial(to)];
  return {
    detail: detail.filter(({ date }) => date >= first && date <= last),
    summary: summary.filter((row) => row.year === year && row.week === week),
    // Cuántas filas hay antes de la semana.
    detailBefore: detail.filter(({ date }) => date < first).length,
    summaryBefore: summary.filter((row) => row.year * 100 + row.week < year * 100 + week).length,
  };
}

// Las horas facturadas no se tocan: si el reporte las cambiaría, no se escribe nada.
function checkBilled(current: ReturnType<typeof weekRows>, next: Map<string, number>): void {
  const written = sumByProject(current.detail);
  for (const { project, billed } of current.summary) {
    const isBilled = billed.trim().toLowerCase() === "yes";
    if (isBilled && next.get(project) !== written.get(project)) throw new HttpError(409, "report_billed", project);
  }
}

type Cell = number | string; // un texto que empieza con "=" es una fórmula

const toCell = (value: Cell) => ({
  userEnteredValue:
    typeof value === "number"
      ? { numberValue: value }
      : value.startsWith("=")
        ? { formulaValue: value }
        : { stringValue: value },
});

const writeCells = (sheetId: number, rowIndex: number, rows: Cell[][], columnIndex = 0) => ({
  updateCells: {
    start: { sheetId, rowIndex, columnIndex },
    rows: rows.map((row) => ({ values: row.map(toCell) })),
    fields: "userEnteredValue",
  },
});

// Deja `next` filas donde había `current`, a partir de la fila de datos número `before`. Las
// nuevas copian el formato y la lista desplegable de una vecina.
function resize(sheetId: number, columns: number, before: number, current: number, next: number): object[] {
  const row = (index: number, count = 1) => ({
    sheetId,
    startRowIndex: index,
    endRowIndex: index + count,
    startColumnIndex: 0,
    endColumnIndex: columns,
  });
  const range = (startIndex: number, endIndex: number) => ({ sheetId, dimension: "ROWS", startIndex, endIndex });
  const start = 1 + before;
  if (next < current) return [{ deleteDimension: { range: range(start + next, start + current) } }];
  if (next === current) return [];

  const added = next - current;
  const at = start + current;
  const hasRowAbove = at > 1;
  const source = row(hasRowAbove ? at - 1 : at + added);
  return [
    { insertDimension: { range: range(at, at + added), inheritFromBefore: hasRowAbove } },
    ...["PASTE_FORMAT", "PASTE_DATA_VALIDATION"].map((pasteType) => ({
      copyPaste: { source, destination: row(at, added), pasteType },
    })),
  ];
}

export function hoursFormula(row: number): string {
  const column = (letter: string) => `'${DETAIL}'!$${letter}$2:$${letter}$5000`;
  const monday = `(DATE(A${row},1,4)-WEEKDAY(DATE(A${row},1,4),3)+7*(B${row}-1))`;
  return `=SUMIFS(${column("D")},${column("B")},C${row},${column("A")},">="&${monday},${column("A")},"<"&(${monday}+7))`;
}

const totalFormula = (lastRow: number) => `=SUMIF(E2:E${lastRow},"No",D2:D${lastRow})`;

interface BasicFilter {
  range: object;
  filterSpecs?: object[];
}
interface Tab {
  sheetId: number;
  basicFilter?: BasicFilter;
}

// Los cambios que dejan la semana al día. Repetirlos da el mismo resultado.
export function planChanges(tabs: { detail: Tab; summary: Tab }, data: HoursData, week: Week, rows: DayProject[]): object[] {
  const current = weekRows(data, week);
  const next = sumByProject(rows);
  checkBilled(current, next);

  const billed = new Map(current.summary.map((row) => [row.project, row.billed]));
  const projects = [...next.keys()].sort((a, b) => (a < b ? -1 : 1));
  const detailId = tabs.detail.sheetId;
  const summaryId = tabs.summary.sheetId;
  const detailStart = current.detailBefore + 1;
  const summaryStart = current.summaryBefore + 1;
  const detailCount = data.detail.length - current.detail.length + rows.length;
  const summaryCount = data.summary.length - current.summary.length + projects.length;

  const requests = [
    ...resize(detailId, DETAIL_HEADERS.length, current.detailBefore, current.detail.length, rows.length),
    ...resize(summaryId, SUMMARY_HEADERS.length, current.summaryBefore, current.summary.length, projects.length),
  ];
  if (rows.length > 0) {
    requests.push(
      writeCells(
        detailId,
        detailStart,
        rows.map(({ date, project, minutes }, i) => [toSerial(date), project, minutes, `=C${detailStart + i + 1}/1440`]),
      ),
      writeCells(
        summaryId,
        summaryStart,
        projects.map((project, i) => [
          week.year,
          week.week,
          project,
          hoursFormula(summaryStart + i + 1),
          billed.get(project) || "No",
        ]),
      ),
    );
  }

  // Al insertar filas justo debajo de los encabezados, Google corre el inicio de los rangos de
  // las fórmulas que ya estaban, y no verían las filas nuevas.
  const later = summaryCount - current.summaryBefore - projects.length;
  if (current.detailBefore === 0 && current.detail.length === 0 && later > 0) {
    const from = summaryStart + projects.length;
    const formulas = Array.from({ length: later }, (_, i) => [hoursFormula(from + i + 1)]);
    requests.push(writeCells(summaryId, from, formulas, 3));
  }

  // Encabezado, datos, una fila en blanco y el total.
  requests.push(writeCells(summaryId, summaryCount + 2, [[totalFormula(Math.max(summaryCount, 1) + 1)]], 3));

  const keepFilter = ({ sheetId, basicFilter }: Tab, columns: number, count: number) => {
    if (!basicFilter) return;
    const range = { sheetId, startRowIndex: 0, endRowIndex: count + 1, startColumnIndex: 0, endColumnIndex: columns };
    requests.push({ setBasicFilter: { filter: { range, filterSpecs: basicFilter.filterSpecs } } });
  };
  keepFilter(tabs.detail, DETAIL_HEADERS.length, detailCount);
  keepFilter(tabs.summary, SUMMARY_HEADERS.length, summaryCount);
  return requests;
}

// Compara lo que quedó en la hoja con el reporte, y que las demás semanas sigan igual.
export function isUpToDate(before: HoursData, after: HoursData, week: Week, rows: DayProject[]): boolean {
  const flat = (items: { project: string; minutes: number; date?: number }[]) =>
    JSON.stringify(items.map(({ date, project, minutes }) => [date, project, minutes]));
  const isOther = (row: SummaryRow) => row.year !== week.year || row.week !== week.week;
  const others = (data: HoursData) => JSON.stringify(data.summary.filter(isOther));

  const written = weekRows(after, week);
  const totals = sumByProject(rows);
  return (
    flat(written.detail) === flat(rows.map((row) => ({ ...row, date: toSerial(row.date) }))) &&
    written.summary.length === totals.size &&
    written.summary.every(({ project, minutes }) => totals.get(project) === minutes) &&
    others(before) === others(after)
  );
}

async function readHours(id: string): Promise<HoursData> {
  const [detail, summary] = await readRanges(id, [`'${DETAIL}'!A1:D`, `'${SUMMARY}'!A1:E`]);
  return parseHours(detail!, summary!);
}

async function getTabs(id: string): Promise<Map<string, Tab>> {
  const { sheets } = await getSpreadsheet<{
    sheets: { properties: { sheetId: number; title: string }; basicFilter?: BasicFilter }[];
  }>(id, "sheets(properties(sheetId,title),basicFilter)");
  return new Map(
    sheets.map(({ properties, basicFilter }) => [properties.title, { sheetId: properties.sheetId, basicFilter }]),
  );
}

// Busca la hoja de la persona por su nombre y, si no tiene, la crea.
export async function openHoursSheet(fileName: string): Promise<DriveFile> {
  const name = `${fileName}-GIQ-XR Hours Detail`;
  const found = await findFile(name, SHEET_TYPE);
  if (found) return found;

  // Toma su nombre al final: si algo falla a mitad de camino, el siguiente intento la completa.
  const draft = `${name} (creating)`;
  const file = (await findFile(draft, SHEET_TYPE)) ?? (await createSheetFile(draft));
  const tabs = await getTabs(file.id);
  if (!tabs.has(DETAIL)) await updateSpreadsheet(file.id, newSheetRequests([...tabs.values()][0]!.sheetId));
  await renameFile(file.id, name);
  return file;
}

export async function updateHoursSheet(id: string, week: Week, rows: DayProject[]): Promise<void> {
  const tabs = await getTabs(id);
  const [detail, summary] = [tabs.get(DETAIL), tabs.get(SUMMARY)];
  if (!detail) throw unexpected(DETAIL);
  if (!summary) throw unexpected(SUMMARY);
  const before = await readHours(id);
  await updateSpreadsheet(id, planChanges({ detail, summary }, before, week, rows));
  if (!isUpToDate(before, await readHours(id), week, rows)) throw new HttpError(502, "report_check_failed");
}

// El mismo aspecto que la hoja original.
function newSheetRequests(summaryId: number): object[] {
  const detailId = summaryId + 1;
  const ROWS = 1000;
  const font = { fontFamily: "Arial" };
  const hours = { type: "TIME", pattern: "[h]:mm" };
  const cells = (sheetId: number, startRowIndex: number, endRowIndex: number, startColumnIndex: number, endColumnIndex: number) => ({
    sheetId,
    startRowIndex,
    endRowIndex,
    startColumnIndex,
    endColumnIndex,
  });
  const format = (range: object, userEnteredFormat: object) => ({
    repeatCell: {
      range,
      cell: { userEnteredFormat },
      fields: Object.keys(userEnteredFormat)
        .map((key) => `userEnteredFormat.${key}`)
        .join(","),
    },
  });
  const widths = (sheetId: number, sizes: number[]) =>
    sizes.map((pixelSize, i) => ({
      updateDimensionProperties: {
        range: { sheetId, dimension: "COLUMNS", startIndex: i, endIndex: i + 1 },
        properties: { pixelSize },
        fields: "pixelSize",
      },
    }));
  const header = {
    backgroundColor: { red: 0.2902, green: 0.102, blue: 0.7216 },
    textFormat: { ...font, bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
  };
  const total = { ...font, bold: true };

  return [
    {
      updateSpreadsheetProperties: {
        properties: { locale: "en_US", timeZone: "America/Vancouver" },
        fields: "locale,timeZone",
      },
    },
    {
      updateSheetProperties: {
        properties: { sheetId: summaryId, title: SUMMARY, gridProperties: { frozenRowCount: 1 } },
        fields: "title,gridProperties.frozenRowCount",
      },
    },
    { addSheet: { properties: { sheetId: detailId, title: DETAIL, gridProperties: { rowCount: ROWS, columnCount: 26, frozenRowCount: 1 } } } },
    writeCells(summaryId, 0, [SUMMARY_HEADERS]),
    writeCells(detailId, 0, [DETAIL_HEADERS]),
    writeCells(summaryId, 2, [[TOTAL_LABEL, totalFormula(2)]], 2),
    format(cells(summaryId, 1, ROWS, 0, 5), { textFormat: font }),
    format(cells(detailId, 1, ROWS, 0, 4), { textFormat: font }),
    format(cells(summaryId, 1, ROWS, 3, 4), { numberFormat: hours }),
    format(cells(detailId, 1, ROWS, 3, 4), { numberFormat: hours }),
    format(cells(detailId, 1, ROWS, 0, 1), { numberFormat: { type: "DATE", pattern: "yyyy-mm-dd" } }),
    format(cells(summaryId, 0, 1, 0, 5), header),
    format(cells(detailId, 0, 1, 0, 4), header),
    format(cells(summaryId, 2, 3, 2, 3), { textFormat: total, horizontalAlignment: "RIGHT" }),
    format(cells(summaryId, 2, 3, 3, 4), { textFormat: total }),
    {
      setDataValidation: {
        range: cells(summaryId, 1, ROWS, 4, 5),
        rule: {
          condition: { type: "ONE_OF_LIST", values: [{ userEnteredValue: "No" }, { userEnteredValue: "Yes" }] },
          showCustomUi: true,
        },
      },
    },
    ...widths(summaryId, [55, 69, 335, 69, 83]),
    ...widths(detailId, [90, 335, 69, 69]),
  ];
}
