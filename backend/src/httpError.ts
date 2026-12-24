// Error con una respuesta HTTP definida: el mensaje le llega tal cual a la persona.
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
