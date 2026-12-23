import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

// Pruebas de punta a punta de la API: Express real + SQLite real (un archivo
// temporal), con un Trello falso que reemplaza el transporte HTTP de axios.
// Las variables de entorno y el adapter se fijan ANTES de importar la app.
const tmpDir = mkdtempSync(path.join(tmpdir(), "p3tt-"));
process.env.DATABASE_URL = `file:${path.join(tmpDir, "test.db")}`;
process.env.TURSO_AUTH_TOKEN = "";
process.env.TRELLO_API_KEY = "test-key";
process.env.ENCRYPTION_KEY = "0".repeat(64);

const MEMBERS: Record<string, { id: string; username: string; boards: string[] }> = {
  "token-ana": { id: "mAna", username: "ana", boards: ["board1"] },
  "token-beto": { id: "mBeto", username: "beto", boards: ["board1"] },
  "token-externo": { id: "mExterno", username: "externo", boards: ["board2"] },
};
let comments: { cardId: string; text: string }[] = [];
let trelloDown = false;

axios.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
  const reply = (status: number, data: unknown) => {
    const response = { status, data, statusText: "", headers: {}, config };
    if (status < 400) return response;
    throw new AxiosError(`status ${status}`, undefined, config, null, response);
  };
  if (trelloDown) return reply(503, "down");
  const member = MEMBERS[config.params.token];
  if (!member) return reply(401, "invalid token");

  const url = config.url ?? "";
  if (url === "/members/me") return reply(200, member);
  if (url === "/members/me/boards") {
    return reply(200, member.boards.map((id) => ({ id, name: id, closed: false, idOrganization: null })));
  }
  const comment = url.match(/^\/cards\/(\w+)\/actions\/comments$/);
  if (comment) {
    comments.push({ cardId: comment[1]!, text: config.params.text });
    return reply(200, {});
  }
  // board1 es público a propósito: cualquiera puede LEER card1, pero solo sus
  // miembros deben poder registrar tiempo en ella.
  if (url === "/cards/card1") {
    return reply(200, { id: "card1", name: "Tarjeta", idList: "l1", closed: false, idBoard: "board1" });
  }
  return reply(404, "not found");
};

const { app } = await import("../src/app.js");
const { prisma } = await import("../src/db/prisma.js");

let server: Server;
let baseUrl: string;
let ana: number;
let beto: number;

async function call(method: string, url: string, token?: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { "x-trello-token": token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const openTimer = (userId: number, minutes: number) =>
  prisma.timeEntry.create({
    data: { cardId: "card1", userId, tipo: "contabilizado", startedAt: minutesAgo(minutes), durationMinutes: 0 },
  });
const accumulated = async () =>
  (await prisma.cardCache.findUniqueOrThrow({ where: { id: "card1" } })).accumulatedMinutes;

before(async () => {
  const migrations = path.join(import.meta.dirname, "../prisma/migrations");
  for (const dir of readdirSync(migrations, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const sql = readFileSync(path.join(migrations, dir.name, "migration.sql"), "utf8");
    for (const statement of sql.split(";").filter((s) => s.trim())) await prisma.$executeRawUnsafe(statement);
  }
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  // Una sola vez: el login tiene un límite de 20 intentos cada 15 minutos.
  ana = (await call("POST", "/auth/trello/session", undefined, { token: "token-ana" })).body.userId;
  beto = (await call("POST", "/auth/trello/session", undefined, { token: "token-beto" })).body.userId;
});

after(async () => {
  server.close();
  await prisma.$disconnect();
  rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 });
});

beforeEach(async () => {
  trelloDown = false;
  comments = [];
  await prisma.timeEntry.deleteMany();
  await prisma.cardCache.deleteMany();
  await prisma.boardCache.deleteMany();
  await prisma.boardCache.create({ data: { id: "board1", name: "board1" } });
  await prisma.cardCache.create({
    data: { id: "card1", boardId: "board1", name: "Tarjeta", accumulatedMinutes: 100 },
  });
});

test("un token inválido no puede iniciar, detener ni ajustar tiempo", async () => {
  const entry = await openTimer(ana, 10);
  const start = await call("POST", "/timer/start", "falso", { cardId: "card1", userId: ana });
  const stop = await call("POST", "/timer/stop", "falso", { entryId: entry.id });
  const manual = await call("POST", "/time/manual", "falso", {
    cardId: "card1",
    userId: ana,
    totalMinutes: 0,
    justificacion: "x",
  });
  assert.deepEqual([start.status, stop.status, manual.status], [401, 401, 401]);
  assert.equal(await accumulated(), 100);
  assert.equal(await prisma.timeEntry.count(), 1);
});

test("el login con un token inválido responde 401", async () => {
  const res = await call("POST", "/auth/trello/session", undefined, { token: "falso" });
  assert.equal(res.status, 401);
});

test("el registro queda a nombre del dueño del token aunque el body diga otro userId", async () => {
  const start = await call("POST", "/timer/start", "token-ana", { cardId: "card1", userId: beto });
  assert.equal(start.status, 201);
  assert.equal(start.body.userId, ana);

  const manual = await call("POST", "/time/manual", "token-ana", {
    cardId: "card1",
    userId: beto,
    totalMinutes: 50,
    justificacion: "corrección",
  });
  assert.equal(manual.status, 201);
  assert.equal(manual.body.userId, ana);
  assert.equal(manual.body.durationMinutes, -50);
  assert.equal(await accumulated(), 50);
});

test("nadie puede detener ni retomar el cronómetro de otra persona", async () => {
  const entry = await openTimer(ana, 10);
  assert.equal((await call("POST", "/timer/stop", "token-beto", { entryId: entry.id })).status, 403);
  assert.equal((await call("POST", "/timer/start", "token-beto", { cardId: "card1" })).status, 409);
  assert.equal(await accumulated(), 100);

  const forBeto = await call("GET", "/boards/board1/cards/card1", "token-beto");
  assert.equal(forBeto.body.activeTimer.isMine, false);
  const forAna = await call("GET", "/boards/board1/cards/card1", "token-ana");
  assert.equal(forAna.body.activeTimer.isMine, true);
});

test("quien no es miembro del tablero no puede registrar tiempo, aunque pueda leer la tarjeta", async () => {
  const start = await call("POST", "/timer/start", "token-externo", { cardId: "card1" });
  const manual = await call("POST", "/time/manual", "token-externo", {
    cardId: "card1",
    totalMinutes: 0,
    justificacion: "x",
  });
  assert.deepEqual([start.status, manual.status], [403, 403]);
  assert.equal(await accumulated(), 100);
});

test("un cardId que no es un id simple se rechaza", async () => {
  for (const cardId of [{ not: "" }, "../members/me"]) {
    assert.equal((await call("POST", "/timer/start", "token-ana", { cardId })).status, 400);
  }
});

test("iniciar dos veces retoma el mismo cronómetro", async () => {
  const first = await call("POST", "/timer/start", "token-ana", { cardId: "card1" });
  const second = await call("POST", "/timer/start", "token-ana", { cardId: "card1" });
  assert.equal(second.status, 200);
  assert.equal(second.body.id, first.body.id);
});

test("detener dos veces seguidas suma el tiempo una sola vez", async () => {
  const entry = await openTimer(ana, 10);
  const first = await call("POST", "/timer/stop", "token-ana", { entryId: entry.id });
  const second = await call("POST", "/timer/stop", "token-ana", { entryId: entry.id });
  assert.deepEqual([first.status, second.status], [200, 200]);
  assert.equal(first.body.accumulatedMinutes, 110);
  assert.equal(second.body.accumulatedMinutes, 110);
  assert.equal(second.body.stoppedAt, first.body.stoppedAt);
  assert.equal(await accumulated(), 110);
  assert.equal(comments.length, 1);
});

test("varias órdenes de detener simultáneas suman el tiempo una sola vez", async () => {
  const entry = await openTimer(ana, 10);
  const results = await Promise.all(
    Array.from({ length: 5 }, () => call("POST", "/timer/stop", "token-ana", { entryId: entry.id })),
  );
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200, 200, 200]);
  assert.equal(await accumulated(), 110);
  assert.equal(comments.length, 1);
});

test("un cronómetro vencido consultado a la vez deja un solo comentario y no suma tiempo", async () => {
  await openTimer(ana, 13 * 60);
  await Promise.all(Array.from({ length: 4 }, () => call("GET", "/boards/board1/cards/card1", "token-ana")));
  assert.equal(await accumulated(), 100);
  assert.equal(comments.length, 1);
});

test("detener un cronómetro de más de 12 horas lo cierra sin sumar tiempo", async () => {
  const entry = await openTimer(ana, 12 * 60 + 1);
  const stops = [1, 2].map(() => call("POST", "/timer/stop", "token-ana", { entryId: entry.id }));
  for (const stop of await Promise.all(stops)) {
    assert.equal(stop.status, 200);
    assert.equal(stop.body.expired, true);
    assert.equal(stop.body.durationMinutes, 0);
    assert.equal(stop.body.accumulatedMinutes, 100);
  }
  assert.equal(await accumulated(), 100);
  assert.equal(comments.length, 1);
  assert.match(comments[0]!.text, /cerrado automáticamente/);
});

test("detener un cronómetro de casi 12 horas suma todo el tiempo", async () => {
  const entry = await openTimer(ana, 12 * 60 - 1);
  const stop = await call("POST", "/timer/stop", "token-ana", { entryId: entry.id });
  assert.equal(stop.body.expired, undefined);
  assert.equal(await accumulated(), 100 + 12 * 60 - 1);
});

test("si Trello se cae, quien ya estaba verificado puede detener su cronómetro", async () => {
  const entry = await openTimer(ana, 10);
  await call("GET", "/boards/board1/cards/card1", "token-ana"); // deja la identidad verificada
  trelloDown = true;
  const stop = await call("POST", "/timer/stop", "token-ana", { entryId: entry.id });
  assert.equal(stop.status, 200);
  assert.equal(await accumulated(), 110);
  assert.equal((await prisma.timeEntry.findUniqueOrThrow({ where: { id: entry.id } })).syncedToTrello, false);

  // Un token nunca verificado no pasa: se responde "no disponible", no "inválido".
  assert.equal((await call("POST", "/timer/stop", "token-nuevo", { entryId: entry.id })).status, 503);
});
