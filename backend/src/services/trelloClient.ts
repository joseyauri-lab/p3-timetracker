import axios, { AxiosError } from "axios";
import { env } from "../config/env.js";

const trelloApi = axios.create({
  baseURL: "https://api.trello.com/1",
  timeout: 10_000, // sin esto, un Trello colgado dejaría la request esperando para siempre
});

// Error de Trello sin los datos de la request. El AxiosError original incluye los
// query params (o sea, el token del usuario) y terminaría impreso en los logs.
export class TrelloError extends Error {
  constructor(public status: number | undefined) {
    super(`Trello respondió con error (${status ?? "sin respuesta"})`);
  }

  // Trello contestó que no (token inválido, sin permiso, no existe), a
  // diferencia de estar caído, con rate limit o inalcanzable.
  get isRejection(): boolean {
    return this.status !== undefined && [400, 401, 403, 404].includes(this.status);
  }
}

trelloApi.interceptors.response.use(undefined, (err: unknown) => {
  throw err instanceof AxiosError ? new TrelloError(err.response?.status) : err;
});

// Trello no usa Bearer tokens: la key/token del usuario van como query params
// en cada llamada. Este helper arma esos params una sola vez.
function authParams(userToken: string) {
  return { key: env.trelloApiKey, token: userToken };
}

export interface TrelloMember {
  id: string;
  username: string;
  fullName: string;
}

export interface TrelloBoard {
  id: string;
  name: string;
  closed: boolean;
  idOrganization: string | null;
}

export interface TrelloOrganization {
  id: string;
  name: string;
  displayName: string;
}

export interface TrelloCard {
  id: string;
  name: string;
  idList: string;
  idBoard: string;
  closed: boolean;
}

export interface TrelloList {
  id: string;
  name: string;
}

export async function getMe(userToken: string): Promise<TrelloMember> {
  const { data } = await trelloApi.get<TrelloMember>("/members/me", {
    params: authParams(userToken),
  });
  return data;
}

export async function getOpenBoards(userToken: string): Promise<TrelloBoard[]> {
  const { data } = await trelloApi.get<TrelloBoard[]>("/members/me/boards", {
    params: { ...authParams(userToken), filter: "open", fields: "id,name,closed,idOrganization" },
  });
  return data;
}

// Los workspaces (antes "organizations" en la API de Trello) del usuario —
// se usan para agrupar sus tableros por workspace en la pantalla de "Tus tableros".
export async function getOrganizations(userToken: string): Promise<TrelloOrganization[]> {
  const { data } = await trelloApi.get<TrelloOrganization[]>("/members/me/organizations", {
    params: { ...authParams(userToken), fields: "id,name,displayName" },
  });
  return data;
}

export async function getOpenCards(boardId: string, userToken: string): Promise<TrelloCard[]> {
  const { data } = await trelloApi.get<TrelloCard[]>(`/boards/${boardId}/cards`, {
    params: { ...authParams(userToken), filter: "open", fields: "id,name,idList,idBoard,closed" },
  });
  return data;
}

export async function getCard(cardId: string, userToken: string): Promise<TrelloCard> {
  const { data } = await trelloApi.get<TrelloCard>(`/cards/${cardId}`, {
    params: { ...authParams(userToken), fields: "id,name,idList,idBoard,closed" },
  });
  return data;
}

// Las listas (columnas) abiertas de un tablero — se usan para agrupar las
// tarjetas por columna en la pantalla de "Tarjetas abiertas". Trello ya las
// devuelve en su orden real de izquierda a derecha (por "pos").
export async function getOpenLists(boardId: string, userToken: string): Promise<TrelloList[]> {
  const { data } = await trelloApi.get<TrelloList[]>(`/boards/${boardId}/lists`, {
    params: { ...authParams(userToken), filter: "open", fields: "id,name" },
  });
  return data;
}

// Nota: no hay funciones para leer/escribir Custom Fields de Trello aquí a
// propósito — se evaluó esa vía y se descartó, ver
// docs/adr/0005-descartar-custom-field-de-trello.md. El comentario de
// auditoría (postAuditComment, abajo) es la única escritura que esta app
// hace en Trello para registrar tiempo.

export async function postAuditComment(
  cardId: string,
  text: string,
  userToken: string,
): Promise<void> {
  await trelloApi.post(`/cards/${cardId}/actions/comments`, null, {
    params: { ...authParams(userToken), text },
  });
}
