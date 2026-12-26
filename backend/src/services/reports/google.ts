import crypto from "node:crypto";
import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import { env } from "../../config/env.js";
import { HttpError } from "../../httpError.js";

// Google Drive y Sheets con la cuenta de servicio de los reportes (docs/reportes.md). Solo
// alcanza la carpeta que se le compartió.

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const SCOPES = "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/spreadsheets";
export const SHEET_TYPE = "application/vnd.google-apps.spreadsheet";

export const isGoogleReady = () => env.googleServiceAccountKey !== "" && env.reportFolderId !== "";

function readKey(): { client_email: string; private_key: string } {
  if (!isGoogleReady()) throw new HttpError(503, "not_configured", "Google");
  try {
    // El contenido del archivo, tal cual o en base64.
    const value = env.googleServiceAccountKey;
    const key = JSON.parse(value.startsWith("{") ? value : Buffer.from(value, "base64").toString("utf8"));
    if (typeof key.client_email === "string" && typeof key.private_key === "string") return key;
  } catch {
    // El error de JSON.parse cita el texto, que es la clave: no se registra.
  }
  console.error("GOOGLE_SERVICE_ACCOUNT_KEY no es el archivo JSON de la clave.");
  throw new HttpError(503, "not_configured", "Google");
}

// El error original de axios incluye el token: se registra solo lo que dijo Google.
function toHttpError(err: unknown): unknown {
  if (!(err instanceof AxiosError)) return err;
  const status = err.response?.status;
  const data = err.response?.data;
  console.error("Google respondió con error:", status, data?.error?.message ?? data?.error ?? err.code);
  const denied = status !== undefined && [400, 401, 403, 404].includes(status);
  return denied ? new HttpError(502, "report_google_denied") : new HttpError(503, "provider_down", "Google");
}

let cached: { token: string; expiresAt: number } | null = null;

async function getToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const { client_email, private_key } = readKey();
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: client_email, scope: SCOPES, aud: TOKEN_URL, iat: now, exp: now + 3600 };
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`;
  let signature: string;
  try {
    signature = crypto.sign("RSA-SHA256", Buffer.from(unsigned), private_key).toString("base64url");
  } catch {
    console.error("La clave privada de GOOGLE_SERVICE_ACCOUNT_KEY no es válida.");
    throw new HttpError(503, "not_configured", "Google");
  }
  const { data } = await axios.post<{ access_token: string; expires_in: number }>(
    TOKEN_URL,
    { grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` },
    { timeout: 15_000 },
  );
  cached = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cached.token;
}

async function request<T>(config: AxiosRequestConfig): Promise<T> {
  try {
    const headers = { ...config.headers, Authorization: `Bearer ${await getToken()}` };
    return (await axios.request<T>({ timeout: 30_000, ...config, headers })).data;
  } catch (err) {
    throw toHttpError(err);
  }
}

const sharedDrive = { supportsAllDrives: true }; // la carpeta está en una unidad compartida

export interface DriveFile {
  id: string;
  webViewLink: string;
}

// El archivo de la carpeta con ese nombre exacto, o null. Con dos iguales no se puede saber
// cuál es el bueno.
export async function findFile(name: string, mimeType: string): Promise<DriveFile | null> {
  const quote = (text: string) => `'${text.replace(/[\\']/g, "\\$&")}'`;
  const { files } = await request<{ files: (DriveFile & { name: string })[] }>({
    url: DRIVE,
    params: {
      ...sharedDrive,
      includeItemsFromAllDrives: true,
      q: `name = ${quote(name)} and mimeType = ${quote(mimeType)} and ${quote(env.reportFolderId)} in parents and trashed = false`,
      fields: "files(id,name,webViewLink)",
    },
  });
  const same = files.filter((file) => file.name === name);
  if (same.length > 1) throw new HttpError(409, "report_sheet_unexpected", name);
  return same[0] ?? null;
}

export function createSheetFile(name: string): Promise<DriveFile> {
  return request({
    method: "POST",
    url: DRIVE,
    params: { ...sharedDrive, fields: "id,webViewLink" },
    data: { name, mimeType: SHEET_TYPE, parents: [env.reportFolderId] },
  });
}

export async function renameFile(id: string, name: string): Promise<void> {
  await request({ method: "PATCH", url: `${DRIVE}/${id}`, params: sharedDrive, data: { name } });
}

// Sube el PDF o, si ya hay uno con ese nombre, reemplaza su contenido: el enlace no cambia.
export async function savePdf(name: string, pdf: Buffer): Promise<DriveFile> {
  const type = "application/pdf";
  const existing = await findFile(name, type);
  if (existing) {
    return request({
      method: "PATCH",
      url: `${UPLOAD}/${existing.id}`,
      params: { ...sharedDrive, uploadType: "media", fields: "id,webViewLink" },
      headers: { "Content-Type": type },
      data: pdf,
    });
  }
  const boundary = crypto.randomUUID();
  const metadata = JSON.stringify({ name, mimeType: type, parents: [env.reportFolderId] });
  return request({
    method: "POST",
    url: UPLOAD,
    params: { ...sharedDrive, uploadType: "multipart", fields: "id,webViewLink" },
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    data: Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
      Buffer.from(`--${boundary}\r\nContent-Type: ${type}\r\n\r\n`),
      pdf,
      Buffer.from(`\r\n--${boundary}--`),
    ]),
  });
}

// El logo no se guarda en el repositorio, que es público.
let logo: Buffer | null = null;

export async function getLogo(): Promise<Buffer | null> {
  if (logo || !env.reportLogoFileId || !isGoogleReady()) return logo;
  const data = await request<ArrayBuffer>({
    url: `${DRIVE}/${encodeURIComponent(env.reportLogoFileId)}`,
    params: { ...sharedDrive, alt: "media" },
    responseType: "arraybuffer",
  });
  return (logo = Buffer.from(data));
}

export function getSpreadsheet<T>(id: string, fields: string): Promise<T> {
  return request({ url: `${SHEETS}/${id}`, params: { fields } });
}

export async function readRanges(id: string, ranges: string[]): Promise<unknown[][][]> {
  const params = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "SERIAL_NUMBER" });
  for (const range of ranges) params.append("ranges", range);
  const { valueRanges } = await request<{ valueRanges: { values?: unknown[][] }[] }>({
    url: `${SHEETS}/${id}/values:batchGet`,
    params,
  });
  return valueRanges.map(({ values }) => values ?? []);
}

// Google aplica todos los cambios o ninguno.
export async function updateSpreadsheet(id: string, requests: object[]): Promise<void> {
  await request({ method: "POST", url: `${SHEETS}/${id}:batchUpdate`, data: { requests } });
}
