import type { ErrorCode } from "./errorCodes.js";

// Error con una respuesta HTTP definida. `tool` es el nombre de la aplicación conectada
// (Trello o Jira), para los mensajes que la mencionan. En los errores de reportes es el proyecto
// o la celda a la que se refiere el mensaje.
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    public tool?: string,
  ) {
    super(code);
  }
}
