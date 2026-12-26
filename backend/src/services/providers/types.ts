import type { Language, Provider } from "../../generated/prisma/client.js";

// Lo que la app necesita de la aplicación donde están las tareas. El resto del
// código habla con esta interfaz y no sabe si detrás está Trello o Jira.
interface BaseProvider {
  label: string; // nombre para los mensajes
  // Si el nombre y el usuario de cada persona se guardan en la base, o se le preguntan al
  // proveedor cada vez que se muestran (ver ADR-0013).
  storesNames: boolean;
  // Página del proveedor donde la persona autoriza la app.
  authorizeUrl(state: string | undefined): string;
  // Cambia lo que el proveedor le entregó al navegador al autorizar por los tokens a guardar.
  authenticate(grant: string): Promise<Tokens>;
  // Solo si los tokens vencen. Falla con un rechazo cuando hay que volver a autorizar.
  refresh?(refreshToken: string): Promise<Tokens>;
  getAccount(token: string): Promise<ExternalAccount>;
  // Nombres de otras cuentas, por id. Solo si no se guardan (`storesNames`).
  getNames?(accountIds: string[], token: string): Promise<Map<string, string>>;
  // Tableros abiertos de los que la persona es miembro.
  getBoards(token: string): Promise<ExternalBoard[]>;
  // En el orden en que se ven en el tablero.
  getColumns(board: ExternalRef, token: string): Promise<ExternalColumn[]>;
  getOpenItems(board: ExternalRef, token: string): Promise<ExternalItem[]>;
  getItem(item: ExternalRef, token: string): Promise<ExternalItem & { columnName: string | null }>;
}

// Cómo queda el tiempo en la tarea, a nombre del dueño del token y en su idioma.
export type TaskProvider = BaseProvider &
  (
    | {
        // Un comentario por cada registro.
        recordTime(item: ExternalRef, record: TimeRecord, language: Language, token: string): Promise<void>;
        worklogs?: undefined;
      }
    | {
        // Registros de trabajo con duración propia (ver worklogSync.ts).
        worklogs: WorklogApi;
      }
  );

export interface WorklogApi {
  // El registro que ya se haya creado para ese registro de tiempo, si existe.
  find(item: ExternalRef, entryId: number, startedAt: Date, token: string): Promise<string | null>;
  create(item: ExternalRef, worklog: NewWorklog, token: string): Promise<string>;
  getMinutes(item: ExternalRef, worklogId: string, token: string): Promise<number>; // 0 si ya no existe
  setMinutes(item: ExternalRef, worklogId: string, minutes: number, comment: string, token: string): Promise<void>;
  remove(item: ExternalRef, worklogId: string, token: string): Promise<void>;
}

export interface NewWorklog {
  entryId: number;
  startedAt: Date;
  minutes: number;
  comment: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
}

// `site` distingue los sitios de Atlassian; en Trello está vacío. Las filas de `boards` y
// `work_items` tienen esta forma.
export interface ExternalRef {
  site: string;
  externalId: string;
}

export interface ExternalAccount {
  externalId: string;
  username: string; // el correo en Jira, que no tiene nombres de usuario
  displayName: string;
}

export interface ExternalBoard extends ExternalRef {
  name: string;
  key?: string; // clave del proyecto de Jira
  groupName: string | null; // workspace de Trello o sitio de Jira
}

export interface ExternalColumn {
  id: string;
  name: string;
}

export interface ExternalPerson {
  externalId: string;
  name: string;
}

export interface ExternalItem {
  externalId: string;
  boardExternalId: string;
  columnId: string;
  name: string;
  key?: string; // clave de la actividad en Jira, como IT-12
  closed: boolean;
  // Épica a la que pertenece (o ella misma, si lo es); null si no tiene. Sin definir, no se
  // sabe: Trello no tiene épicas, y en una lista las subtareas de Jira no la traen.
  epic?: { id: string; name: string } | null;
  assignees: ExternalPerson[];
}

// `totalMinutes` es el acumulado de la tarea entre todas las personas.
export type TimeRecord =
  | { kind: "timer"; durationMinutes: number; totalMinutes: number }
  | { kind: "manual"; durationMinutes: number; totalMinutes: number; justificacion: string }
  | { kind: "expired"; totalMinutes: number };

// Error del proveedor sin los datos de la request. El error original de axios
// incluye el token de la persona y terminaría impreso en los logs.
export class ProviderError extends Error {
  constructor(
    public provider: Provider,
    public status: number | undefined,
  ) {
    super(`${provider} respondió con error (${status ?? "sin respuesta"})`);
  }

  // El proveedor contestó que no (token inválido, sin permiso, no existe), a
  // diferencia de estar caído, con rate limit o inalcanzable.
  get isRejection(): boolean {
    return this.status !== undefined && [400, 401, 403, 404].includes(this.status);
  }
}
