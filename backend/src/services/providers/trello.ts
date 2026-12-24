import axios, { AxiosError } from "axios";
import { env } from "../../config/env.js";
import { buildAuditCommentText } from "../timeService.js";
import { ProviderError, type ExternalItem, type TaskProvider } from "./types.js";

const trelloApi = axios.create({
  baseURL: "https://api.trello.com/1",
  timeout: 10_000, // sin esto, un Trello colgado dejaría la request esperando para siempre
});

trelloApi.interceptors.response.use(undefined, (err: unknown) => {
  throw err instanceof AxiosError ? new ProviderError("trello", err.response?.status) : err;
});

// Trello no usa Bearer tokens: la key/token del usuario van como query params
// en cada llamada.
async function get<T>(path: string, token: string, params: Record<string, string> = {}): Promise<T> {
  const { data } = await trelloApi.get<T>(path, { params: { key: env.trelloApiKey, token, ...params } });
  return data;
}

interface TrelloCard {
  id: string;
  name: string;
  idList: string;
  idBoard: string;
  closed: boolean;
  members?: { id: string; fullName?: string; username: string }[];
}

const CARD_PARAMS = {
  fields: "id,name,idList,idBoard,closed",
  members: "true",
  member_fields: "fullName,username",
};

const toItem = (card: TrelloCard): ExternalItem => ({
  externalId: card.id,
  boardExternalId: card.idBoard,
  columnId: card.idList,
  name: card.name,
  closed: card.closed,
  assignees: (card.members ?? []).map((m) => ({ externalId: m.id, name: m.fullName || m.username })),
});

export const trello: TaskProvider = {
  label: "Trello",

  async getAccount(token) {
    const me = await get<{ id: string; username: string; fullName?: string }>("/members/me", token);
    return { externalId: me.id, username: me.username, displayName: me.fullName || me.username };
  },

  async getBoards(token) {
    const [boards, organizations] = await Promise.all([
      get<{ id: string; name: string; idOrganization: string | null }[]>("/members/me/boards", token, {
        filter: "open",
        fields: "id,name,idOrganization",
      }),
      // Los workspaces, para agrupar los tableros en la pantalla.
      get<{ id: string; name: string; displayName: string }[]>("/members/me/organizations", token, {
        fields: "id,name,displayName",
      }),
    ]);
    const groupNames = new Map(organizations.map((org) => [org.id, org.displayName || org.name]));
    return boards.map((board) => ({
      externalId: board.id,
      name: board.name,
      groupName: groupNames.get(board.idOrganization ?? "") ?? null,
    }));
  },

  // Trello ya devuelve las listas de izquierda a derecha.
  getColumns: (boardId, token) => get(`/boards/${boardId}/lists`, token, { filter: "open", fields: "id,name" }),

  async getOpenItems(boardId, token) {
    const cards = await get<TrelloCard[]>(`/boards/${boardId}/cards`, token, {
      filter: "open",
      ...CARD_PARAMS,
    });
    return cards.map(toItem);
  },

  async getItem(cardId, token) {
    const card = await get<TrelloCard & { list?: { name: string } }>(`/cards/${cardId}`, token, {
      ...CARD_PARAMS,
      list: "true",
    });
    return { ...toItem(card), columnName: card.list?.name ?? null };
  },

  // El comentario es la única escritura que la app hace en Trello: los Custom
  // Fields se evaluaron y se descartaron (docs/adr/0005-descartar-custom-field-de-trello.md).
  async recordTime(cardId, record, language, token) {
    await trelloApi.post(`/cards/${cardId}/actions/comments`, null, {
      params: { key: env.trelloApiKey, token, text: buildAuditCommentText(record, language) },
    });
  },
};
