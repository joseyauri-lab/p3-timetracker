import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import { env } from "../../config/env.js";
import { HttpError } from "../../httpError.js";
import { ProviderError, type ExternalItem, type ExternalRef, type TaskProvider, type Tokens } from "./types.js";

// Permisos que se le piden a la persona. offline_access entrega el token de renovación; los
// demás tienen que estar marcados en la consola de Atlassian (docs/despliegue.md §5.1).
const SCOPES = "read:jira-work write:jira-work read:jira-user offline_access";

// Una actividad terminada sigue en pantalla estos días, para registrar o corregir su tiempo.
const DONE_DAYS = 14;

// Marca en cada registro de trabajo, para reconocer cuál corresponde a cada registro de tiempo.
const WORKLOG_PROPERTY = "p3-timetracker";

const http = axios.create({ timeout: 10_000 });

http.interceptors.response.use(undefined, (err: unknown) => {
  throw err instanceof AxiosError ? new ProviderError("jira", err.response?.status) : err;
});

async function request<T>(url: string, token: string, config: AxiosRequestConfig = {}): Promise<T> {
  const { data } = await http.request<T>({
    url: `https://api.atlassian.com${url}`,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    ...config,
  });
  return data;
}

const api = <T>(site: string, path: string, token: string, config?: AxiosRequestConfig) =>
  request<T>(`/ex/jira/${encodeURIComponent(site)}/rest/api/3${path}`, token, config);

const issuePath = (item: ExternalRef) => `/issue/${encodeURIComponent(item.externalId)}`;
const callbackUrl = () => new URL("/auth/jira/callback", env.frontendUrl).href;

function requireKeys() {
  if (!env.jiraClientId || !env.jiraClientSecret) throw new HttpError(503, "not_configured", "Jira");
}

async function requestTokens(grant: Record<string, string>): Promise<Tokens> {
  requireKeys();
  try {
    const { data } = await axios.post<{ access_token: string; refresh_token?: string; expires_in: number }>(
      "https://auth.atlassian.com/oauth/token",
      { client_id: env.jiraClientId, client_secret: env.jiraClientSecret, ...grant },
      { timeout: 10_000 },
    );
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: new Date(Date.now() + data.expires_in * 1000),
    };
  } catch (err) {
    if (!(err instanceof AxiosError)) throw err;
    const reason: unknown = err.response?.data?.error;
    // "invalid_grant": el código o el token ya no sirven, y la persona tiene que volver a
    // autorizar. Cualquier otro rechazo es de la configuración: no lo arregla reconectarse.
    if (reason === "invalid_grant") throw new ProviderError("jira", 401);
    console.error("Atlassian no entregó los tokens:", err.response?.status, reason);
    throw new ProviderError("jira", undefined);
  }
}

interface Site {
  id: string;
  name: string;
  scopes: string[];
}

// Los sitios que la persona autorizó. Atlassian repite el id si autorizó varios productos.
async function getSites(token: string): Promise<Site[]> {
  const sites = await request<Site[]>("/oauth/token/accessible-resources", token);
  const withJira = sites.filter(({ scopes }) => scopes.includes("read:jira-work"));
  return [...new Map(withJira.map((site) => [site.id, site])).values()];
}

interface Issue {
  id: string;
  key: string;
  fields: {
    summary: string;
    status: { id: string; name: string };
    project: { id: string };
    assignee: { accountId: string; displayName: string } | null;
    issuetype: { hierarchyLevel: number }; // -1 subtarea, 0 actividad, 1 épica
    parent?: { id: string; fields: { summary: string; issuetype: { hierarchyLevel: number } } };
  };
}

const ISSUE_FIELDS = "summary,status,project,assignee,issuetype,parent";

function epicOf({ id, fields: { summary, issuetype, parent } }: Issue): ExternalItem["epic"] {
  if (issuetype.hierarchyLevel >= 1) return { id, name: summary };
  if (!parent) return null;
  if (parent.fields.issuetype.hierarchyLevel >= 1) return { id: parent.id, name: parent.fields.summary };
  return undefined; // subtarea: la épica es la de su actividad
}

const toItem = ({ id, key, fields }: Issue): ExternalItem => ({
  externalId: id,
  boardExternalId: fields.project.id,
  columnId: fields.status.id,
  name: fields.summary,
  key,
  epic: epicOf({ id, key, fields }),
  closed: false, // Jira no archiva actividades sueltas; las terminadas se filtran por fecha
  assignees: fields.assignee ? [{ externalId: fields.assignee.accountId, name: fields.assignee.displayName }] : [],
});

const CATEGORY_ORDER = ["new", "indeterminate", "done"];

// Texto en el formato de documentos de Atlassian.
const toDocument = (text: string) => ({
  type: "doc",
  version: 1,
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

interface Worklog {
  id: string;
  timeSpentSeconds: number;
  properties?: { key: string; value: { entryId?: number } }[];
}

const MINUTE_MS = 60_000;

// Cada proyecto de Jira es un tablero de la app, con una columna por estado. Los tableros
// propios de Jira piden permisos aparte y no existen en todos los proyectos (ver ADR-0013).
export const jira: TaskProvider = {
  label: "Jira",
  storesNames: false,

  authorizeUrl(state) {
    requireKeys();
    const params = new URLSearchParams({
      audience: "api.atlassian.com",
      client_id: env.jiraClientId,
      scope: SCOPES,
      redirect_uri: callbackUrl(),
      response_type: "code",
      prompt: "consent",
      ...(state && { state }),
    });
    // Con %20 entre permisos, como en la documentación de Atlassian, y no con "+".
    return `https://auth.atlassian.com/authorize?${params.toString().replaceAll("+", "%20")}`;
  },

  authenticate: (code) => requestTokens({ grant_type: "authorization_code", code, redirect_uri: callbackUrl() }),
  refresh: (refreshToken) => requestTokens({ grant_type: "refresh_token", refresh_token: refreshToken }),

  // La cuenta es la misma en todos los sitios: responde el primero que la deje entrar.
  async getAccount(token) {
    let rejection: unknown = new HttpError(403, "no_site", "Jira");
    for (const { id } of await getSites(token)) {
      try {
        const me = await api<{ accountId: string; displayName: string; emailAddress?: string }>(id, "/myself", token);
        return { externalId: me.accountId, username: me.emailAddress ?? "", displayName: me.displayName };
      } catch (err) {
        if (!(err instanceof ProviderError && err.isRejection)) throw err;
        rejection = err;
      }
    }
    throw rejection;
  },

  async getNames(accountIds, token) {
    const names = new Map<string, string>();
    if (accountIds.length === 0) return names;
    for (const { id } of await getSites(token)) {
      const params = new URLSearchParams({ maxResults: "200" });
      for (const accountId of accountIds) params.append("accountId", accountId);
      const { values } = await api<{ values: { accountId: string; displayName: string }[] }>(id, "/user/bulk", token, {
        params,
      });
      for (const { accountId, displayName } of values) names.set(accountId, displayName);
    }
    return names;
  },

  async getBoards(token) {
    const perSite = await Promise.all(
      (await getSites(token)).map(async (site) => {
        const projects: { id: string; key: string; name: string }[] = [];
        try {
          for (let isLast = false; !isLast; ) {
            const page = await api<{ values: typeof projects; isLast: boolean }>(site.id, "/project/search", token, {
              params: { action: "browse", startAt: projects.length, maxResults: 100 },
            });
            projects.push(...page.values);
            isLast = page.isLast || page.values.length === 0;
          }
        } catch (err) {
          // Un sitio que ya no la deja entrar no le quita los demás.
          if (err instanceof ProviderError && (err.status === 403 || err.status === 404)) return [];
          throw err;
        }
        return projects.map(({ id, key, name }) => ({
          site: site.id,
          externalId: id,
          name,
          key,
          groupName: site.name,
        }));
      }),
    );
    return perSite.flat();
  },

  // Los estados del proyecto, de por hacer a terminado. El orden exacto del tablero de Jira
  // solo lo puede leer quien lo administra.
  async getColumns(board, token) {
    const types = await api<{ statuses: { id: string; name: string; statusCategory: { key: string } }[] }[]>(
      board.site,
      `/project/${encodeURIComponent(board.externalId)}/statuses`,
      token,
    );
    const statuses = new Map(types.flatMap((type) => type.statuses).map((status) => [status.id, status]));
    return [...statuses.values()]
      .sort((a, b) => CATEGORY_ORDER.indexOf(a.statusCategory.key) - CATEGORY_ORDER.indexOf(b.statusCategory.key))
      .map(({ id, name }) => ({ id, name }));
  },

  async getOpenItems(board, token) {
    const issues: Issue[] = [];
    let nextPageToken: string | undefined;
    do {
      const page = await api<{ issues: Issue[]; nextPageToken?: string }>(board.site, "/search/jql", token, {
        params: {
          jql:
            `project = ${Number(board.externalId)} AND ` +
            `(statusCategory != Done OR statusCategoryChangedDate >= -${DONE_DAYS}d) ORDER BY created ASC`,
          fields: ISSUE_FIELDS,
          maxResults: 100,
          nextPageToken,
        },
      });
      issues.push(...page.issues);
      nextPageToken = page.nextPageToken;
    } while (nextPageToken);
    return issues.map(toItem);
  },

  async getItem(item, token) {
    const issue = await api<Issue>(item.site, issuePath(item), token, { params: { fields: ISSUE_FIELDS } });
    const found = { ...toItem(issue), columnName: issue.fields.status.name };
    if (found.epic === undefined) {
      const parent = { site: item.site, externalId: issue.fields.parent!.id };
      found.epic = epicOf(await api<Issue>(item.site, issuePath(parent), token, { params: { fields: ISSUE_FIELDS } }));
    }
    return found;
  },

  worklogs: {
    async find(item, entryId, startedAt, token) {
      for (let startAt = 0; ; ) {
        const page = await api<{ worklogs: Worklog[]; total: number }>(item.site, `${issuePath(item)}/worklog`, token, {
          params: {
            startAt,
            startedAfter: startedAt.getTime() - MINUTE_MS,
            startedBefore: startedAt.getTime() + MINUTE_MS,
            expand: "properties",
          },
        });
        const found = page.worklogs.find(({ properties }) =>
          properties?.some(({ key, value }) => key === WORKLOG_PROPERTY && value.entryId === entryId),
        );
        if (found) return found.id;
        startAt += page.worklogs.length;
        if (page.worklogs.length === 0 || startAt >= page.total) return null;
      }
    },

    async create(item, { entryId, startedAt, minutes, comment }, token) {
      const { id } = await api<Worklog>(item.site, `${issuePath(item)}/worklog`, token, {
        method: "POST",
        data: {
          started: startedAt.toISOString().replace("Z", "+0000"), // el único formato que acepta Jira
          timeSpentSeconds: minutes * 60,
          comment: toDocument(comment),
          properties: [{ key: WORKLOG_PROPERTY, value: { entryId } }],
        },
      });
      return id;
    },

    async getMinutes(item, worklogId, token) {
      try {
        const { timeSpentSeconds } = await api<Worklog>(item.site, `${issuePath(item)}/worklog/${worklogId}`, token);
        return Math.round(timeSpentSeconds / 60);
      } catch (err) {
        if (err instanceof ProviderError && err.status === 404) return 0; // la persona lo borró en Jira
        throw err;
      }
    },

    async setMinutes(item, worklogId, minutes, comment, token) {
      await api(item.site, `${issuePath(item)}/worklog/${worklogId}`, token, {
        method: "PUT",
        data: { timeSpentSeconds: minutes * 60, comment: toDocument(comment) },
      });
    },

    async remove(item, worklogId, token) {
      await api(item.site, `${issuePath(item)}/worklog/${worklogId}`, token, { method: "DELETE" });
    },
  },
};
