import type { Language, Provider } from "../../generated/prisma/client.js";

// Lo que la app necesita de la aplicación donde están las tareas. El resto del
// código habla con esta interfaz y no sabe si detrás está Trello o Jira.
export interface TaskProvider {
  label: string; // nombre para los mensajes
  getAccount(token: string): Promise<ExternalAccount>;
  // Tableros abiertos de los que la persona es miembro.
  getBoards(token: string): Promise<ExternalBoard[]>;
  // En el orden en que se ven en el tablero.
  getColumns(boardExternalId: string, token: string): Promise<ExternalColumn[]>;
  getOpenItems(boardExternalId: string, token: string): Promise<ExternalItem[]>;
  getItem(itemExternalId: string, token: string): Promise<ExternalItem & { columnName: string | null }>;
  // Deja constancia del tiempo en la tarea, a nombre del dueño del token y en su idioma.
  recordTime(itemExternalId: string, record: TimeRecord, language: Language, token: string): Promise<void>;
}

export interface ExternalAccount {
  externalId: string;
  username: string;
  displayName: string;
}

export interface ExternalBoard {
  externalId: string;
  name: string;
  groupName: string | null; // workspace de Trello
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
  closed: boolean;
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
