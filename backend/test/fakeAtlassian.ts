import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";

// Atlassian de mentira para las pruebas: reemplaza el transporte HTTP de axios. Guarda los
// registros de trabajo como lo haría Jira, y rechaza lo que Jira rechaza.
export interface FakeWorklog {
  id: string;
  issueId: string;
  author: string;
  started: string;
  timeSpentSeconds: number;
  comment: unknown;
  properties?: { key: string; value: { entryId: number } }[];
}

const NAMES: Record<string, string> = { ana: "Ana Ruiz", beto: "Beto Paz", sinsitio: "Sin Sitio" };
const SITES = [
  { id: "cloud-1", name: "acme", scopes: ["read:jira-work", "write:jira-work", "read:jira-user"] },
  { id: "cloud-1", name: "acme", scopes: ["read:confluence-content.all"] },
];
const status = (id: string, name: string, category: string) => ({ id, name, statusCategory: { key: category } });
const STATUSES = [
  status("3", "In Progress", "indeterminate"),
  status("9", "Done", "done"),
  status("1", "Backlog", "new"),
];
const EPIC = { id: "1004", fields: { summary: "Office move", issuetype: { hierarchyLevel: 1 } } };
const issue = (n: number, summary: string, statusId: string, assignee: string | null, level = 0, parent?: object) => ({
  id: `100${n}`,
  key: `IT-${n}`,
  fields: {
    summary,
    status: STATUSES.find(({ id }) => id === statusId)!,
    project: { id: "500" },
    assignee: assignee && { accountId: `acc-${assignee}`, displayName: NAMES[assignee] },
    issuetype: { hierarchyLevel: level },
    parent,
  },
});

export const fake = {
  down: false,
  loseNextReply: false, // Jira guarda el registro pero la respuesta no llega
  denyWorklogs: false,
  revoked: new Set<string>(),
  validRefresh: new Map<string, string>(), // token de renovación vigente -> persona
  refreshes: 0,
  worklogs: [] as FakeWorklog[],
  // Dos proyectos: el segundo no lo ve Beto.
  projects: [
    { id: "500", key: "IT", name: "Information Technology", hiddenFrom: "" },
    { id: "501", key: "STD", name: "Standards", hiddenFrom: "beto" },
  ],
  issues: [
    issue(1, "Configure the network", "1", "ana"),
    issue(2, "Update the laptops", "3", "beto"),
    issue(3, "Renew the licenses", "9", null),
  ],
  // Una épica, una actividad suya y una subtarea de esa actividad.
  epicIssues: [
    issue(4, "Office move", "1", null, 1),
    issue(5, "Pack the desks", "1", null, 0, EPIC),
    issue(6, "Buy boxes", "1", null, -1, { id: "1005", fields: { summary: "Pack", issuetype: { hierarchyLevel: 0 } } }),
  ],
};

let nextId = 1;

type Adapter = (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>;

export function installFakeAtlassian(google?: Adapter) {
  axios.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    if (google && config.url?.includes("googleapis.com")) return google(config);
    const reply = (status: number, data: unknown = {}) => {
      const response = { status, data, statusText: "", headers: {}, config };
      if (status < 400) return response;
      throw new AxiosError(`status ${status}`, undefined, config, null, response);
    };
    if (fake.down) return reply(503);
    const body = config.data ? JSON.parse(config.data) : {};
    const url = config.url ?? "";
    const params = config.params ?? {};

    if (url === "https://auth.atlassian.com/oauth/token") {
      const isRefresh = body.grant_type === "refresh_token";
      const person = isRefresh ? fake.validRefresh.get(body.refresh_token) : body.code?.match(/^code-(\w+)$/)?.[1];
      if (body.client_secret !== "jira-secret") return reply(401, { error: "invalid_client" });
      if (!person) return reply(403, { error: "invalid_grant" });
      if (!isRefresh && body.redirect_uri !== `${process.env.FRONTEND_URL}/auth/jira/callback`) return reply(400);
      if (isRefresh) {
        fake.refreshes++;
        fake.validRefresh.delete(body.refresh_token); // cada uno sirve una vez
      }
      const refresh_token = `refresh-${person}-${nextId++}`;
      fake.validRefresh.set(refresh_token, person);
      return reply(200, { access_token: `access-${person}-${nextId++}`, refresh_token, expires_in: 3600 });
    }

    const person = String(config.headers.Authorization).match(/^Bearer access-(\w+)-\d+$/)?.[1];
    if (!person || fake.revoked.has(person)) return reply(401);
    if (url.endsWith("/oauth/token/accessible-resources")) return reply(200, person === "sinsitio" ? [] : SITES);

    const path = url.match(/^https:\/\/api\.atlassian\.com\/ex\/jira\/cloud-1\/rest\/api\/3(.*)$/)?.[1];
    if (!path) return reply(404);
    if (path === "/myself") {
      return reply(200, { accountId: `acc-${person}`, displayName: NAMES[person], emailAddress: `${person}@acme.com` });
    }
    if (path === "/user/bulk") {
      const ids = (params as URLSearchParams).getAll("accountId");
      const values = ids.map((id) => ({ accountId: id, displayName: NAMES[id.slice(4)] })).filter((u) => u.displayName);
      return reply(200, { values });
    }
    const visible = fake.projects.filter(({ hiddenFrom }) => hiddenFrom !== person);
    if (path === "/project/search") {
      // De a uno por página, para probar la paginación.
      return reply(200, { values: visible.slice(params.startAt, params.startAt + 1), isLast: params.startAt + 1 >= visible.length });
    }
    if (path === "/project/500/statuses") return reply(200, [{ statuses: STATUSES }, { statuses: STATUSES }]);
    if (path === "/search/jql") {
      if (!params.jql.startsWith("project = 500 AND")) return reply(200, { issues: [] });
      const at = Number(params.nextPageToken ?? 0);
      const more = at + 2 < fake.issues.length;
      return reply(200, { issues: fake.issues.slice(at, at + 2), ...(more && { nextPageToken: String(at + 2) }) });
    }

    const [, issueId, isWorklog, worklogId] = path.match(/^\/issue\/(\w+)(\/worklog)?(?:\/(\w+))?$/) ?? [];
    const found = [...fake.issues, ...fake.epicIssues].find(({ id }) => id === issueId);
    if (!found) return reply(404);
    if (!isWorklog) return reply(200, found);

    if (!worklogId && config.method === "get") {
      const worklogs = fake.worklogs.filter(
        (w) =>
          w.issueId === issueId &&
          Date.parse(w.started) >= params.startedAfter &&
          Date.parse(w.started) < params.startedBefore,
      );
      return reply(200, { worklogs, total: worklogs.length });
    }
    if (config.method !== "get" && fake.denyWorklogs) return reply(403);
    if (config.method !== "get" && config.method !== "delete" && !(body.timeSpentSeconds >= 60)) return reply(400);
    if (config.method === "post") {
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}\+0000$/.test(body.started)) return reply(400);
      const worklog = { id: `w${nextId++}`, issueId: issueId!, author: person, ...body };
      fake.worklogs.push(worklog);
      if (fake.loseNextReply) {
        fake.loseNextReply = false;
        throw new AxiosError("timeout", "ECONNABORTED", config);
      }
      return reply(201, worklog);
    }
    const worklog = fake.worklogs.find((w) => w.id === worklogId);
    if (!worklog) return reply(404);
    if (config.method === "get") return reply(200, worklog);
    if (worklog.author !== person) return reply(403);
    if (config.method === "delete") {
      fake.worklogs.splice(fake.worklogs.indexOf(worklog), 1);
      return reply(204);
    }
    Object.assign(worklog, body);
    return reply(200, worklog);
  };
}
