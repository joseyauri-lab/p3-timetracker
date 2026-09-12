import axios from "axios";
import { env } from "../config/env.js";

const trelloApi = axios.create({
  baseURL: "https://api.trello.com/1",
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
    params: { ...authParams(userToken), filter: "open", fields: "id,name,idList,closed" },
  });
  return data;
}

export async function getCard(cardId: string, userToken: string): Promise<TrelloCard> {
  const { data } = await trelloApi.get<TrelloCard>(`/cards/${cardId}`, {
    params: { ...authParams(userToken), fields: "id,name,idList,closed" },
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

// TODO (siguiente iteración): habilitar el Power-Up "Custom Fields" en el tablero
// si no lo está, y crear/ubicar el campo "Tiempo registrado (min)" — ver §7.2 del
// documento de arquitectura. De momento se deja como función a completar.
export async function ensureTimeCustomField(
  _boardId: string,
  _userToken: string,
): Promise<string> {
  throw new Error("TODO: implementar ensureTimeCustomField (ver docs/arquitectura-y-requisitos.md §7.2)");
}

export async function setCustomFieldValue(
  cardId: string,
  customFieldId: string,
  minutes: number,
  userToken: string,
): Promise<void> {
  await trelloApi.put(`/cards/${cardId}/customField/${customFieldId}/item`, {
    value: { number: String(minutes) },
    ...authParams(userToken),
  });
}

export async function postAuditComment(
  cardId: string,
  text: string,
  userToken: string,
): Promise<void> {
  await trelloApi.post(`/cards/${cardId}/actions/comments`, null, {
    params: { ...authParams(userToken), text },
  });
}
