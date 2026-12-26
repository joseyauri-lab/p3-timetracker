import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import { createTestDatabase } from "./database.js";
import { fake, installFakeAtlassian } from "./fakeAtlassian.js";

// Igual que timer.test.ts, pero con Jira: Express y Postgres reales, y un Atlassian falso.
const database = await createTestDatabase();
process.env.JIRA_CLIENT_ID = "jira-client";
process.env.JIRA_CLIENT_SECRET = "jira-secret";
process.env.ENCRYPTION_KEY = "0".repeat(64);
process.env.FRONTEND_URL = "https://app.example.com";
installFakeAtlassian();

const { app } = await import("../src/app.js");
const { prisma } = await import("../src/db/prisma.js");

let server: Server;
let baseUrl: string;
let ana: string;
let beto: string;
let boardId: number;
let cardId: number;

async function call(method: string, url: string, cookie?: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, setCookie: res.headers.getSetCookie(), body: await res.json() };
}

async function signIn(person: string, language?: string) {
  const res = await call("POST", "/auth/jira/session", undefined, { token: `code-${person}`, language });
  assert.equal(res.status, 200);
  return res.setCookie.at(-1)!.split(";")[0]!;
}
const detail = async (cookie: string) => (await call("GET", `/boards/${boardId}/cards/${cardId}`, cookie)).body;
const fix = (cookie: string, myMinutes: number, justificacion = "olvido") =>
  call("POST", "/time/manual", cookie, { cardId, myMinutes, justificacion });

// Cronómetro que ya lleva esos minutos, detenido por la API.
async function track(cookie: string, minutes: number) {
  const { body } = await call("POST", "/timer/start", cookie, { cardId });
  const startedAt = new Date(Date.now() - minutes * 60_000);
  await prisma.timeEntry.update({ where: { id: body.id }, data: { startedAt } });
  assert.equal((await call("POST", "/timer/stop", cookie, { entryId: body.id })).status, 200);
  return startedAt;
}
const minutesInJira = () => fake.worklogs.map(({ timeSpentSeconds }) => timeSpentSeconds / 60);
const commentOf = (i: number) => JSON.stringify(fake.worklogs[i]!.comment);
const expireTokens = () => prisma.connection.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

after(async () => {
  server.close();
  await prisma.$disconnect();
  await database.drop();
});

beforeEach(async () => {
  Object.assign(fake, { down: false, loseNextReply: false, denyWorklogs: false, refreshes: 0, worklogs: [] });
  fake.revoked.clear();
  await prisma.timeEntry.deleteMany();
  await prisma.user.updateMany({ data: { language: "en" } });
  ana = await signIn("ana");
  beto = await signIn("beto");
  boardId = (await call("GET", "/boards", ana)).body[0].id;
  cardId = (await call("GET", `/boards/${boardId}/cards`, ana)).body.cards[0].id;
});

// --- Entrar con Atlassian ---

test("la autorización va a Atlassian con los permisos, la vuelta y el state", async () => {
  const { body } = await call("GET", "/auth/jira/authorize-url?state=abcdefgh1234");
  const url = new URL(body.url);
  assert.equal(url.origin + url.pathname, "https://auth.atlassian.com/authorize");
  assert.equal(url.searchParams.get("client_id"), "jira-client");
  assert.equal(url.searchParams.get("redirect_uri"), "https://app.example.com/auth/jira/callback");
  assert.equal(url.searchParams.get("state"), "abcdefgh1234");
  assert.match(url.searchParams.get("scope")!, /write:jira-work.*offline_access/);
  assert.doesNotMatch(body.url, /jira-secret/);
  assert.equal((await call("GET", "/auth/otra/authorize-url")).status, 400);
});

test("la sesión muestra la cuenta, y en la base no quedan nombre, correo ni tokens legibles", async () => {
  const session = (await call("GET", "/auth/session", ana)).body;
  assert.deepEqual(session.accounts, [{ provider: "jira", username: "ana@acme.com", displayName: "Ana Ruiz" }]);

  const stored = await prisma.user.findMany({ include: { connections: true } });
  assert.doesNotMatch(JSON.stringify(stored), /Ana|acme|access-|refresh-/);
});

test("un código inválido o una cuenta sin Jira no abren sesión, y dicen por qué", async () => {
  const bad = await call("POST", "/auth/jira/session", undefined, { token: "falso" });
  assert.deepEqual([bad.status, bad.body], [401, { code: "reconnect", tool: "Jira" }]);
  const none = await call("POST", "/auth/jira/session", undefined, { token: "code-sinsitio" });
  assert.deepEqual([none.status, none.body.code], [403, "no_site"]);
  assert.deepEqual([...bad.setCookie, ...none.setCookie], []);
});

test("un token vencido se renueva una sola vez aunque lleguen varias requests", async () => {
  await expireTokens();
  const results = await Promise.all(Array.from({ length: 6 }, () => call("GET", "/boards", ana)));
  assert.deepEqual(results.map((r) => r.status), Array(6).fill(200));
  assert.equal(fake.refreshes, 1);
  await expireTokens(); // la renovación guardó el token siguiente
  assert.equal((await call("GET", "/boards", ana)).status, 200);
  assert.equal(fake.refreshes, 2);
});

test("si ya no se puede renovar o se revocó el acceso, pide conectarse de nuevo", async () => {
  await expireTokens();
  fake.validRefresh.clear();
  const expired = await call("GET", "/boards", ana);
  assert.deepEqual([expired.status, expired.body.code], [401, "reconnect"]);

  ana = await signIn("ana");
  fake.revoked.add("ana");
  assert.equal((await call("GET", "/boards", ana)).status, 401);
  assert.equal((await call("GET", "/auth/session", ana)).status, 401);
});

// --- Proyectos y actividades ---

test("cada persona ve solo los proyectos que su cuenta puede abrir", async () => {
  const names = async (cookie: string) =>
    (await call("GET", "/boards", cookie)).body.map((b: Record<string, unknown>) => [b.groupName, b.key, b.name]);
  const it = ["acme", "IT", "Information Technology"];
  assert.deepEqual(await names(ana), [it, ["acme", "STD", "Standards"]]);
  assert.deepEqual(await names(beto), [it]);

  const hidden = await prisma.board.findFirstOrThrow({ where: { externalId: "501" } });
  assert.equal((await call("GET", `/boards/${hidden.id}/cards`, beto)).status, 403);
});

test("el tablero agrupa por estado, de por hacer a terminado, con clave y asignado", async () => {
  const { columns, cards } = (await call("GET", `/boards/${boardId}/cards`, ana)).body;
  assert.deepEqual(columns.map((c: { name: string }) => c.name), ["Backlog", "In Progress", "Done"]);
  assert.deepEqual(cards.map((c: { key: string }) => c.key), ["IT-1", "IT-2", "IT-3"]);
  assert.deepEqual(cards[0].assignees, [{ name: "Ana Ruiz", isMe: true }]);
  assert.deepEqual(cards[2].assignees, []);

  const card = await detail(ana);
  assert.deepEqual([card.key, card.name, card.columnName], ["IT-1", "Configure the network", "Backlog"]);
});

// --- Horas en Jira ---

test("detener el cronómetro crea el registro de trabajo a nombre de quien trabajó", async () => {
  const startedAt = await track(beto, 45);
  assert.deepEqual(minutesInJira(), [45]);
  assert.equal(fake.worklogs[0]!.author, "beto");
  assert.equal(Date.parse(fake.worklogs[0]!.started), startedAt.getTime());
  assert.equal((await detail(beto)).entries[0].synced, true);
});

test("corregir hacia arriba agrega la diferencia, con el motivo en el idioma de la persona", async () => {
  await track(ana, 30);
  await call("PUT", "/auth/language", ana, { language: "es" });
  await fix(ana, 50, "reunión");
  assert.deepEqual(minutesInJira(), [30, 20]);
  assert.match(commentOf(1), /Tiempo corregido: \+00h 20m\. Motivo: reunión/);
});

test("corregir hacia abajo recorta lo propio desde lo más reciente, sin tocar lo de otros", async () => {
  await track(beto, 60);
  await track(ana, 40);
  await track(ana, 30);
  const manual = { id: "manual", issueId: "1001", author: "ana", started: "2026-01-01T00:00:00.000+0000" };
  fake.worklogs.push({ ...manual, timeSpentSeconds: 600, comment: null }); // cargado directo en Jira

  await fix(ana, 25);
  assert.deepEqual(minutesInJira(), [60, 25, 10]);
  assert.match(commentOf(1), /Time corrected: -00h 45m\. Reason: olvido/);

  await fix(ana, 0);
  assert.deepEqual(minutesInJira(), [60, 10]);
  await fix(ana, 15); // y se puede volver a subir
  assert.deepEqual(minutesInJira(), [60, 10, 15]);
});

test("si la persona ya había reducido el registro en Jira, la corrección no resta de más", async () => {
  await track(ana, 60);
  fake.worklogs[0]!.timeSpentSeconds = 20 * 60;
  await fix(ana, 30);
  assert.deepEqual(minutesInJira(), [20]);
  await fix(ana, 10);
  assert.deepEqual(minutesInJira(), [10]);
});

test("con Jira caído el tiempo queda pendiente, y se envía una vez al reabrir la actividad", async () => {
  const { body } = await call("POST", "/timer/start", ana, { cardId });
  await prisma.timeEntry.update({ where: { id: body.id }, data: { startedAt: new Date(Date.now() - 45 * 60_000) } });
  fake.down = true;
  const stop = await call("POST", "/timer/stop", ana, { entryId: body.id });
  assert.deepEqual([stop.status, stop.body.myMinutes], [200, 45]);
  const session = await call("GET", "/auth/session", ana);
  assert.deepEqual([session.status, session.body.accounts[0].username], [200, ""]);
  fake.down = false;

  const views = await Promise.all([detail(ana), detail(ana), detail(ana)]);
  assert.ok(views.every((view) => view.entries[0].synced));
  assert.deepEqual(minutesInJira(), [45]);
});

test("si se pierde la respuesta de Jira, el reintento no duplica el registro", async () => {
  fake.loseNextReply = true;
  await track(ana, 45);
  assert.equal(await prisma.timeEntry.count({ where: { synced: false } }), 1);
  assert.equal((await detail(ana)).entries[0].synced, true);
  assert.deepEqual(minutesInJira(), [45]);
});

test("lo pendiente se envía en orden, aunque una corrección lo reduzca después", async () => {
  fake.denyWorklogs = true;
  await track(ana, 40);
  await fix(ana, 15);
  assert.deepEqual(minutesInJira(), []);
  assert.deepEqual((await detail(ana)).entries.map((e: { synced: boolean }) => e.synced), [false, false]);
  fake.denyWorklogs = false;
  await detail(ana);
  assert.deepEqual(minutesInJira(), [15]);
});

test("un cronómetro cerrado a las 12 horas no registra nada en Jira ni queda pendiente", async () => {
  await track(ana, 13 * 60);
  assert.deepEqual(minutesInJira(), []);
  const [entry] = (await detail(ana)).entries;
  assert.deepEqual([entry.kind, entry.synced], ["expired", true]);
});

test("sin las claves de Jira en el servidor, lo dice en vez de fallar", async () => {
  const { env } = await import("../src/config/env.js");
  const { jiraClientSecret } = env;
  env.jiraClientSecret = "";
  const res = await call("GET", "/auth/jira/authorize-url");
  env.jiraClientSecret = jiraClientSecret;
  assert.deepEqual([res.status, res.body], [503, { code: "not_configured", tool: "Jira" }]);
});
