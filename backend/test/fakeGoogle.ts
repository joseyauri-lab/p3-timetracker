import crypto from "node:crypto";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";

// Google Drive y Sheets de mentira. Las hojas mueven las filas y corrigen las referencias de
// las fórmulas al insertar y borrar, como hace Google: de eso dependen los totales.

type Value = { numberValue?: number; stringValue?: string; formulaValue?: string };
interface Cell {
  value?: Value;
  format?: string;
  validation?: boolean;
}
interface Tab {
  sheetId: number;
  title: string;
  rows: Cell[][];
  basicFilter?: { range: { endRowIndex: number }; filterSpecs?: object[] };
}
export interface FakeFile {
  id: string;
  name: string;
  mimeType: string;
  content?: Buffer;
  tabs?: Tab[];
}

const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
export const SERVICE_ACCOUNT_KEY = Buffer.from(
  JSON.stringify({
    client_email: "reports@example.iam.gserviceaccount.com",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  }),
).toString("base64");

export const google = {
  files: [] as FakeFile[],
  writes: 0,
  failUploads: false,
  denied: false,
  failRename: false,
};

let nextId = 1;
const COLUMNS = 5;
const emptyRow = (): Cell[] => Array.from({ length: COLUMNS }, () => ({}));

const toValue = (value: string | number): Value =>
  typeof value === "number" ? { numberValue: value } : value.startsWith("=") ? { formulaValue: value } : { stringValue: value };

export function addSheet(name: string, tabs: Record<string, (string | number)[][]>): FakeFile {
  const file: FakeFile = {
    id: `file${nextId++}`,
    name,
    mimeType: "application/vnd.google-apps.spreadsheet",
    tabs: Object.entries(tabs).map(([title, rows], i) => ({
      sheetId: 100 + i,
      title,
      rows: rows.map((row) =>
        Array.from({ length: COLUMNS }, (_, c) => ({
          ...(row[c] !== undefined && row[c] !== "" && { value: toValue(row[c]) }),
          format: `${title}-${c}`,
          validation: c === 4,
        })),
      ),
      basicFilter: { range: { endRowIndex: rows.length }, filterSpecs: [] },
    })),
  };
  google.files.push(file);
  return file;
}

export const tabOf = (file: FakeFile, title: string) => file.tabs!.find((tab) => tab.title === title)!;

// Corre las referencias a filas de una pestaña en todas las fórmulas del archivo.
function shiftFormulas(file: FakeFile, changed: Tab, move: (row: number, isEnd: boolean) => number) {
  for (const tab of file.tabs!) {
    for (const cell of tab.rows.flat()) {
      const formula = cell.value?.formulaValue;
      if (!formula) continue;
      cell.value = {
        formulaValue: formula.replace(
          /('[^']+'!)?(\$?[A-E]\$?)(\d+)(?::(\$?[A-E]\$?)(\d+))?/g,
          (text, sheet: string | undefined, c1: string, r1: string, c2?: string, r2?: string) => {
            if ((sheet?.slice(1, -2) ?? tab.title) !== changed.title) return text;
            const start = `${sheet ?? ""}${c1}${move(Number(r1), false)}`;
            return c2 ? `${start}:${c2}${move(Number(r2), true)}` : start;
          },
        ),
      };
    }
  }
}

function calculate(file: FakeFile, tab: Tab, value: Value | undefined): unknown {
  if (!value) return "";
  if (value.formulaValue === undefined) return value.numberValue ?? value.stringValue;
  const formula = value.formulaValue;
  const at = (sheet: Tab, column: number, row: number) => calculate(file, sheet, sheet.rows[row - 1]?.[column]?.value);

  const division = formula.match(/^=C(\d+)\/1440$/);
  if (division) return Number(at(tab, 2, Number(division[1]))) / 1440;

  const total = formula.match(/^=SUMIF\(E(\d+):E(\d+),"No",D(\d+):D(\d+)\)$/);
  if (total) {
    let sum = 0;
    for (let row = Number(total[1]); row <= Number(total[2]); row++) {
      if (at(tab, 4, row) === "No") sum += Number(at(tab, 3, row));
    }
    return sum;
  }

  const sums = formula.match(/^=SUMIFS\('DAILY DETAIL'!\$D\$(\d+):\$D\$(\d+),.*?,C(\d+),/);
  if (!sums) return "#ERROR!";
  const [first, last, row] = sums.slice(1).map(Number) as [number, number, number];
  const jan4 = Date.UTC(Number(at(tab, 0, row)), 0, 4);
  const monday = (jan4 - Date.UTC(1899, 11, 30)) / 86_400_000 - ((new Date(jan4).getUTCDay() + 6) % 7) + 7 * (Number(at(tab, 1, row)) - 1);
  const detail = tabOf(file, "DAILY DETAIL");
  let sum = 0;
  for (let r = first; r <= Math.min(last, detail.rows.length); r++) {
    const date = Number(at(detail, 0, r));
    if (at(detail, 1, r) === at(tab, 2, row) && date >= monday && date < monday + 7) sum += Number(at(detail, 3, r));
  }
  return sum;
}

export function valuesOf(file: FakeFile, title: string): unknown[][] {
  const tab = tabOf(file, title);
  const rows = tab.rows.map((row) => row.map((cell) => calculate(file, tab, cell.value)));
  for (const row of rows) while (row.length && row.at(-1) === "") row.pop();
  while (rows.length && rows.at(-1)!.length === 0) rows.pop();
  return rows;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- los pedidos de batchUpdate tienen forma libre */
function applyRequest(file: FakeFile, request: any): void {
  const tab = (sheetId: number) => {
    const found = file.tabs!.find((t) => t.sheetId === sheetId);
    if (!found) throw new Error("no such sheet");
    return found;
  };
  if (request.insertDimension) {
    const { range, inheritFromBefore } = request.insertDimension;
    const t = tab(range.sheetId);
    if (inheritFromBefore && range.startIndex === 0) throw new Error("inheritFromBefore");
    const count = range.endIndex - range.startIndex;
    t.rows.splice(range.startIndex, 0, ...Array.from({ length: count }, emptyRow));
    shiftFormulas(file, t, (row) => (row > range.startIndex ? row + count : row));
    if (t.basicFilter && t.basicFilter.range.endRowIndex > range.startIndex) t.basicFilter.range.endRowIndex += count;
  } else if (request.deleteDimension) {
    const { startIndex, endIndex, sheetId } = request.deleteDimension.range;
    const t = tab(sheetId);
    t.rows.splice(startIndex, endIndex - startIndex);
    shiftFormulas(file, t, (row, isEnd) =>
      row > endIndex ? row - (endIndex - startIndex) : row > startIndex ? startIndex + (isEnd ? 0 : 1) : row,
    );
  } else if (request.updateCells) {
    const { start, rows, fields } = request.updateCells;
    if (fields !== "userEnteredValue") throw new Error("fields");
    const t = tab(start.sheetId);
    rows.forEach(({ values }: any, r: number) => {
      while (t.rows.length <= start.rowIndex + r) t.rows.push(emptyRow());
      values.forEach(({ userEnteredValue }: any, c: number) => {
        t.rows[start.rowIndex + r]![start.columnIndex + c]!.value = userEnteredValue;
      });
    });
  } else if (request.copyPaste) {
    const { source, destination, pasteType } = request.copyPaste;
    const t = tab(source.sheetId);
    for (let r = destination.startRowIndex; r < destination.endRowIndex; r++) {
      for (let c = 0; c < destination.endColumnIndex; c++) {
        const from = t.rows[source.startRowIndex]?.[c] ?? {};
        if (pasteType === "PASTE_FORMAT") t.rows[r]![c]!.format = from.format;
        else t.rows[r]![c]!.validation = from.validation;
      }
    }
  } else if (request.setBasicFilter) {
    const { range, filterSpecs } = request.setBasicFilter.filter;
    tab(range.sheetId).basicFilter = { range, filterSpecs };
  } else if (request.addSheet) {
    const { sheetId, title } = request.addSheet.properties;
    file.tabs!.push({ sheetId, title, rows: [emptyRow()] });
  } else if (request.updateSheetProperties) {
    const { sheetId, title } = request.updateSheetProperties.properties;
    tab(sheetId).title = title;
  } else if (
    !request.repeatCell && !request.setDataValidation && !request.updateDimensionProperties && !request.updateSpreadsheetProperties
  ) {
    throw new Error(`pedido desconocido: ${Object.keys(request)}`);
  }
}

export async function googleAdapter(config: InternalAxiosRequestConfig) {
  const reply = (status: number, data: unknown = {}) => {
    const response = { status, data, statusText: "", headers: {}, config };
    if (status < 400) return response;
    throw new AxiosError(`status ${status}`, undefined, config, null, response);
  };
  const url = config.url!;
  const method = config.method ?? "get";
  if (url.startsWith("https://oauth2")) {
    const { assertion } = JSON.parse(config.data);
    const [head, body, signature] = assertion.split(".");
    const valid = crypto.verify("RSA-SHA256", Buffer.from(`${head}.${body}`), crypto.createPublicKey(privateKey), Buffer.from(signature, "base64url"));
    return valid ? reply(200, { access_token: "google-token", expires_in: 3600 }) : reply(400);
  }
  if (config.headers.Authorization !== "Bearer google-token") return reply(401);
  if (google.denied) return reply(404, { error: { message: "File not found" } });

  const params = config.params;
  const byId = (id?: string) => google.files.find((file) => file.id === id);
  const view = (file: FakeFile) => ({ id: file.id, name: file.name, webViewLink: `https://drive.example.com/${file.id}` });

  const sheet = url.match(/\/v4\/spreadsheets\/(\w+)(.*)$/);
  if (sheet) {
    const file = byId(sheet[1]);
    if (!file) return reply(404);
    if (sheet[2] === "/values:batchGet") {
      const titles = (params as URLSearchParams).getAll("ranges").map((range) => range.match(/^'(.*)'!/)![1]!);
      return reply(200, { valueRanges: titles.map((title) => ({ values: valuesOf(file, title) })) });
    }
    if (sheet[2] === ":batchUpdate") {
      const draft = structuredClone(file);
      for (const request of JSON.parse(config.data).requests) applyRequest(draft, request);
      file.tabs = draft.tabs; // todos o ninguno
      google.writes++;
      return reply(200);
    }
    const sheets = file.tabs!.map(({ sheetId, title, basicFilter }) => ({ properties: { sheetId, title }, basicFilter }));
    return reply(200, { sheets });
  }

  if (params.supportsAllDrives !== true) return reply(404);
  const id = url.match(/\/files\/(\w+)$/)?.[1];
  if (url.includes("/upload/")) {
    if (google.failUploads) return reply(500);
    const data = Buffer.from(config.data);
    if (method === "patch") {
      const file = byId(id)!;
      file.content = data;
      return reply(200, view(file));
    }
    const metadata = JSON.parse(data.toString("latin1").split("\r\n\r\n")[1]!.split("\r\n")[0]!);
    const file = { id: `file${nextId++}`, ...metadata, content: data };
    google.files.push(file);
    return reply(200, view(file));
  }
  if (method === "get") {
    const [, name, mimeType, folder] = params.q.match(/^name = '(.*?)' and mimeType = '(.*?)' and '(.*?)' in parents/);
    if (folder !== "folder-1") return reply(404);
    // Drive no distingue mayúsculas.
    const same = google.files.filter((f) => f.name.toLowerCase() === name.toLowerCase() && f.mimeType === mimeType);
    return reply(200, { files: same.map(view) });
  }
  const body = JSON.parse(config.data);
  if (method === "patch") {
    if (google.failRename) return reply(500);
    byId(id)!.name = body.name;
    return reply(200, view(byId(id)!));
  }
  const file: FakeFile = { id: `file${nextId++}`, name: body.name, mimeType: body.mimeType };
  file.tabs = [{ sheetId: 0, title: "Sheet1", rows: [emptyRow()] }];
  google.files.push(file);
  return reply(200, view(file));
}
