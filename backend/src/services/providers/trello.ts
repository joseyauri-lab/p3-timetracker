import axios, { AxiosError } from "axios";
import { env } from "../../config/env.js";
import { HttpError } from "../../httpError.js";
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
  storesNames: true,

  // Flujo simple de token — ver docs/arquitectura-y-requisitos.md §7.1.
  authorizeUrl(state) {
    if (!env.trelloApiKey) throw new HttpError(503, "not_configured", "Trello");
    const returnUrl = `${env.frontendUrl}/auth/callback${state ? `?state=${state}` : ""}`;
    return (
      `https://trello.com/1/authorize` +
      `?expiration=never&scope=read,write&response_type=token` +
      `&key=${env.trelloApiKey}` +
      `&return_url=${encodeURIComponent(returnUrl)}`
    );
  },

  // Trello le entrega al navegador el token definitivo, que no vence.
  authenticate: async (token) => ({ accessToken: token }),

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
      site: "",
      externalId: board.id,
      name: board.name,
      groupName: groupNames.get(board.idOrganization ?? "") ?? null,
    }));
  },

  // Trello ya devuelve las listas de izquierda a derecha.
  getColumns: (board, token) => get(`/boards/${board.externalId}/lists`, token, { filter: "open", fields: "id,name" }),

  async getOpenItems(board, token) {
    const cards = await get<TrelloCard[]>(`/boards/${board.externalId}/cards`, token, {
      filter: "open",
      ...CARD_PARAMS,
    });
    return cards.map(toItem);
  },

  async getItem(item, token) {
    const card = await get<TrelloCard & { list?: { name: string } }>(`/cards/${item.externalId}`, token, {
      ...CARD_PARAMS,
      list: "true",
    });
    return { ...toItem(card), columnName: card.list?.name ?? null };
  },

  // El comentario es la única escritura que la app hace en Trello: los Custom
  // Fields se evaluaron y se descartaron (docs/adr/0005-descartar-custom-field-de-trello.md).
  async recordTime(item, record, language, token) {
    await trelloApi.post(`/cards/${item.externalId}/actions/comments`, null, {
      params: { key: env.trelloApiKey, token, text: buildAuditCommentText(record, language) },
    });
  },
};
