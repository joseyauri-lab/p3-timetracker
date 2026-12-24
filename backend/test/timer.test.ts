import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { createTestDatabase } from "./database.js";

// Pruebas de punta a punta de la API: Express real + Postgres real (una base
// temporal), con un Trello falso que reemplaza el transporte HTTP de axios.
// Las variables de entorno y el adapter se fijan ANTES de importar la app.
const database = await createTestDatabase();
process.env.TRELLO_API_KEY = "test-key";
process.env.ENCRYPTION_KEY = "0".repeat(64);
process.env.FRONTEND_URL = "https://app.example.com";

const MEMBERS: Record<string, { id: string; username: string; boards: string[] }> = {
  "token-ana": { id: "mAna", username: "ana", boards: ["board1"] },
  "token-beto": { id: "mBeto", username: "beto", boards: ["board1"] },
  "token-externo": { id: "mExterno", username: "externo", boards: ["board2"] },
  "token-nuevo-ok": { id: "mNuevo", username: "nuevo", boards: ["board1"] },
};
let comments: { cardId: string; text: string; by: string }[] = [];
const revoked = new Set<string>();
let trelloDown = false;

axios.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
  const reply = (status: number, data: unknown) => {
    const response = { status, data, statusText: "", headers: {}, config };
    if (status < 400) return response;
    throw new AxiosError(`status ${status}`, undefined, config, null, response);
  };
  if (trelloDown) return reply(503, "down");
  const member = MEMBERS[config.params.token];
  if (!member || revoked.has(config.params.token)) return reply(401, "invalid token");

  const url = config.url ?? "";
  if (url === "/members/me") return reply(200, member);
  if (url === "/members/me/boards") {
    return reply(200, member.boards.map((id) => ({ id, name: id, closed: false, idOrganization: null })));
  }
  const comment = url.match(/^\/cards\/(\w+)\/actions\/comments$/);
  if (comment) {
    comments.push({ cardId: comment[1]!, text: config.params.text, by: member.username });
    return reply(200, {});
  }
  // board1 es público a propósito: cualquiera puede LEER card1, pero solo sus
  // miembros deben poder registrar tiempo en ella.
  if (url === "/cards/card403") return reply(401, "unauthorized card permission requested");
  if (url === "/cards/card1") {
    return reply(200, { id: "card1", name: "Tarjeta", idList: "l1", closed: false, idBoard: "board1" });
  }
  if (url === "/members/me/organizations") return reply(200, []);
  if (url === "/boards/board1/lists") return reply(200, [{ id: "l1", name: "Haciendo" }]);
  if (url === "/boards/board1/cards") {
    const card = { name: "Tarjeta", idList: "l1", closed: false, idBoard: "board1" };
    return reply(200, [{ id: "card1", ...card }, { id: "card2", ...card }]);
  }
  return reply(404, "not found");
};

const { app } = await import("../src/app.js");
const { prisma } = await import("../src/db/prisma.js");

let server: Server;
let baseUrl: string;
let ana: number;
let beto: number;
let anaCookie: string;
let betoCookie: string;
let externoCookie: string;
let boardId: number;
let cardId: number;

async function call(method: string, url: string, cookie?: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, setCookie: res.headers.getSetCookie(), body: await res.json() };
}

// Entra con un token de Trello y devuelve la cookie, como la mandaría el navegador.
async function signIn(token: string, cookie?: string) {
  const res = await call("POST", "/auth/trello/session", cookie, { token });
  assert.equal(res.status, 200);
  return res.setCookie.at(-1)!.split(";")[0]!;
}
const userIdOf = async (externalAccountId: string) =>
  (await prisma.connection.findFirstOrThrow({ where: { externalAccountId } })).userId;

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const openTimer = (userId: number, minutes: number) =>
  prisma.timeEntry.create({
    data: { workItemId: cardId, userId, tipo: "contabilizado", startedAt: minutesAgo(minutes), durationMinutes: 0 },
  });
const accumulated = async (userId?: number) =>
  (await prisma.timeEntry.aggregate({ where: { workItemId: cardId, userId }, _sum: { durationMinutes: true } }))._sum
    .durationMinutes ?? 0;
const fix = (cookie: string, myMinutes: unknown, justificacion: unknown = "corrección") =>
  call("POST", "/time/manual", cookie, { cardId, myMinutes, justificacion });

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
  trelloDown = false;
  comments = [];
  revoked.clear();
  await prisma.timeEntry.deleteMany();
  await prisma.workItem.deleteMany();
  await prisma.board.deleteMany();
  anaCookie = await signIn("token-ana");
  betoCookie = await signIn("token-beto");
  externoCookie = await signIn("token-externo");
  ana = await userIdOf("mAna");
  beto = await userIdOf("mBeto");
  boardId = (await prisma.board.create({ data: { provider: "trello", externalId: "board1", name: "board1" } })).id;
  cardId = (
    await prisma.workItem.create({ data: { provider: "trello", externalId: "card1", boardId, name: "Tarjeta" } })
  ).id;
  // La tarjeta arranca con 100 minutos de Ana.
  await prisma.timeEntry.create({
    data: { workItemId: cardId, userId: ana, tipo: "actualizacion", durationMinutes: 100, justificacion: "inicial" },
  });
});

// --- Sesiones ---

test("la cookie de sesión no la puede leer la página, y el token de Trello nunca vuelve al navegador", async () => {
  const res = await call("POST", "/auth/trello/session", undefined, { token: "token-ana" });
  const cookie = res.setCookie.at(-1)!;
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  assert.doesNotMatch(cookie + JSON.stringify(res.body), /token-ana/);
  assert.equal(res.headers.get("cache-control"), "no-store");

  // En la base tampoco queda nada que sirva para entrar.
  const value = cookie.split(";")[0]!.split("=")[1]!;
  assert.equal(await prisma.session.count({ where: { idHash: value } }), 0);
});

test("sin sesión, con una inventada o con el header antiguo no se puede hacer nada", async () => {
  const entry = await openTimer(ana, 10);
  for (const cookie of [undefined, `p3tt_session=${"x".repeat(43)}`]) {
    const results = [
      await call("GET", "/boards", cookie),
      await call("GET", `/boards/${boardId}/cards/${cardId}`, cookie),
      await call("POST", "/timer/start", cookie, { cardId }),
      await call("POST", "/timer/stop", cookie, { entryId: entry.id }),
      await call("POST", "/time/manual", cookie, { cardId, myMinutes: 0, justificacion: "x" }),
    ];
    assert.deepEqual(results.map((r) => r.status), [401, 401, 401, 401, 401]);
  }
  const old = await fetch(`${baseUrl}/boards`, { headers: { "x-trello-token": "token-ana" } });
  assert.equal(old.status, 401);
  assert.equal(await accumulated(), 100);
});

test("el login con un token inválido responde 401 y no abre sesión", async () => {
  const res = await call("POST", "/auth/trello/session", undefined, { token: "falso" });
  assert.equal(res.status, 401);
  assert.deepEqual(res.setCookie, []);
});

test("cerrar sesión la anula en el servidor, no solo en el navegador", async () => {
  assert.equal((await call("GET", "/auth/session", anaCookie)).body.displayName, "ana");
  assert.equal((await call("POST", "/auth/logout", anaCookie)).status, 200);
  assert.equal((await call("GET", "/auth/session", anaCookie)).status, 401);
  assert.equal((await call("GET", "/auth/session", betoCookie)).status, 200);
});

test("entrar con otra cuenta en el mismo navegador anula la sesión anterior", async () => {
  const cookie = await signIn("token-beto", anaCookie);
  assert.equal((await call("GET", "/auth/session", cookie)).body.displayName, "beto");
  assert.equal((await call("GET", "/auth/session", anaCookie)).status, 401);
});

test("la sesión vence, y se alarga con el uso", async () => {
  const DAY = 24 * 60 * 60 * 1000;
  const setExpiry = (ms: number) =>
    prisma.session.updateMany({ where: { userId: ana }, data: { expiresAt: new Date(Date.now() + ms) } });

  const fresh = await call("GET", "/auth/session", anaCookie);
  assert.deepEqual(fresh.setCookie, []); // recién abierta: no hace falta alargarla

  await setExpiry(5 * DAY);
  const renewed = await call("GET", "/auth/session", anaCookie);
  assert.equal(renewed.setCookie.length, 1);
  assert.equal(renewed.setCookie[0]!.split(";")[0], anaCookie);

  await setExpiry(-1000);
  assert.equal((await call("GET", "/auth/session", anaCookie)).status, 401);
});

test("si la persona revoca el acceso en Trello, la sesión termina", async () => {
  revoked.add("token-ana");
  assert.equal((await call("GET", "/boards", anaCookie)).status, 401);
  assert.equal((await call("GET", "/auth/session", anaCookie)).status, 401);
});

test("una tarjeta sin permiso responde 403 y no cierra la sesión", async () => {
  const hidden = await prisma.workItem.create({
    data: { provider: "trello", externalId: "card403", boardId, name: "Oculta" },
  });
  assert.equal((await call("POST", "/timer/start", anaCookie, { cardId: hidden.id })).status, 403);
  assert.equal((await call("GET", "/auth/session", anaCookie)).status, 200);
});

test("un equipo entero puede entrar a la vez desde la misma IP", async () => {
  for (let i = 0; i < 25; i++) await signIn("token-ana");
});

test("alguien nuevo que entra varias veces a la vez queda registrado una sola vez", async () => {
  const people = await prisma.user.count();
  await Promise.all(Array.from({ length: 5 }, () => signIn("token-nuevo-ok")));
  assert.equal(await prisma.connection.count({ where: { externalAccountId: "mNuevo" } }), 1);
  assert.equal(await prisma.user.count(), people + 1);
});

// --- Varias personas en la misma tarjeta ---

test("dos personas contabilizan la misma tarjeta a la vez, cada una lo suyo", async () => {
  await openTimer(ana, 10);
  const start = await call("POST", "/timer/start", betoCookie, { cardId });
  assert.equal(start.status, 201);
  await prisma.timeEntry.update({ where: { id: start.body.id }, data: { startedAt: minutesAgo(30) } });

  const forBeto = (await call("GET", `/boards/${boardId}/cards/${cardId}`, betoCookie)).body;
  assert.equal(forBeto.timers.mine.entryId, start.body.id);
  assert.equal(forBeto.timers.others, 1);

  const stop = await call("POST", "/timer/stop", betoCookie, { entryId: start.body.id });
  assert.deepEqual([stop.body.myMinutes, stop.body.totalMinutes], [30, 130]);
  assert.equal(comments.length, 1);
  assert.equal(comments[0]!.by, "beto");
  assert.match(comments[0]!.text, /\+00h 30m — Acumulado: 02h 10m/);

  // El de Ana sigue corriendo.
  const forAna = (await call("GET", `/boards/${boardId}/cards/${cardId}`, anaCookie)).body;
  assert.ok(forAna.timers.mine);
  assert.deepEqual([forAna.myMinutes, forAna.totalMinutes, forAna.timers.others], [100, 130, 0]);
});

test("nadie puede detener el cronómetro de otra persona", async () => {
  const entry = await openTimer(ana, 10);
  assert.equal((await call("POST", "/timer/stop", betoCookie, { entryId: entry.id })).status, 403);
  assert.equal(await accumulated(), 100);
});

test("corregir cambia solo las horas propias, aunque el body diga otra persona", async () => {
  const manual = await call("POST", "/time/manual", betoCookie, {
    cardId,
    myMinutes: 50,
    justificacion: "olvidé el cronómetro",
    userId: ana,
  });
  assert.equal(manual.status, 201);
  assert.deepEqual([manual.body.myMinutes, manual.body.totalMinutes], [50, 150]);
  assert.deepEqual([await accumulated(ana), await accumulated(beto)], [100, 50]);
  assert.match(comments[0]!.text, /\+00h 50m — Acumulado: 02h 30m — Justificación: olvidé el cronómetro/);

  await fix(betoCookie, 0);
  assert.deepEqual([await accumulated(ana), await accumulated(beto)], [100, 0]);
});

test("corregir exige justificación y un tiempo válido", async () => {
  const bad = [
    await fix(anaCookie, 50, ""),
    await fix(anaCookie, 50, "   "),
    await fix(anaCookie, 50, null),
    await fix(anaCookie, -1),
    await fix(anaCookie, 1.5),
    await fix(anaCookie, undefined),
    await call("POST", "/time/manual", anaCookie),
  ];
  assert.deepEqual(bad.map((r) => r.status), Array(7).fill(400));
  assert.match(bad[0]!.body.error, /justificación/);
  assert.equal(await accumulated(), 100);
});

test("dos correcciones simultáneas dejan el tiempo de una de ellas", async () => {
  await Promise.all([fix(anaCookie, 50), fix(anaCookie, 70)]);
  assert.ok([50, 70].includes(await accumulated(ana)));
});

test("un cronómetro vencido lo cierra quien mire la tarjeta, pero el comentario queda a nombre de su dueño", async () => {
  await openTimer(ana, 13 * 60);
  const forBeto = await call("GET", `/boards/${boardId}/cards/${cardId}`, betoCookie);
  assert.equal(forBeto.body.timers.others, 0);
  assert.deepEqual(comments.map((c) => c.by), ["ana"]);
});

// --- Permisos ---

test("quien no es miembro del tablero no ve ni registra tiempo, aunque pueda leer la tarjeta", async () => {
  const results = [
    await call("GET", `/boards/${boardId}/cards`, externoCookie),
    await call("GET", `/boards/${boardId}/cards/${cardId}`, externoCookie),
    await call("POST", "/timer/start", externoCookie, { cardId }),
    await fix(externoCookie, 0),
  ];
  assert.deepEqual(results.map((r) => r.status), [403, 403, 403, 403]);
  assert.equal(await accumulated(), 100);
});

test("un id que no existe o no es un número responde 404", async () => {
  for (const id of [999999, 99999999999, "5f8a1b2c3d4e5f6a7b8c9d0e", { not: "" }, undefined]) {
    assert.equal((await call("POST", "/timer/start", anaCookie, { cardId: id })).status, 404);
  }
  assert.equal((await call("GET", "/boards/5f8a1b2c3d4e5f6a7b8c9d0e/cards", anaCookie)).status, 404);
});

// --- Cronómetro ---

test("iniciar dos veces retoma el mismo cronómetro", async () => {
  const first = await call("POST", "/timer/start", anaCookie, { cardId });
  const second = await call("POST", "/timer/start", anaCookie, { cardId });
  assert.equal(second.status, 200);
  assert.equal(second.body.id, first.body.id);
});

test("detener dos veces seguidas suma el tiempo una sola vez", async () => {
  const entry = await openTimer(ana, 10);
  const first = await call("POST", "/timer/stop", anaCookie, { entryId: entry.id });
  const second = await call("POST", "/timer/stop", anaCookie, { entryId: entry.id });
  assert.deepEqual([first.status, second.status], [200, 200]);
  assert.equal(first.body.totalMinutes, 110);
  assert.equal(second.body.totalMinutes, 110);
  assert.deepEqual(second.body, first.body);
  assert.equal(await accumulated(), 110);
  assert.equal(comments.length, 1);
});

test("varias órdenes de detener simultáneas suman el tiempo una sola vez", async () => {
  const entry = await openTimer(ana, 10);
  const results = await Promise.all(
    Array.from({ length: 5 }, () => call("POST", "/timer/stop", anaCookie, { entryId: entry.id })),
  );
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200, 200, 200]);
  assert.equal(await accumulated(), 110);
  assert.equal(comments.length, 1);
});

test("un cronómetro vencido consultado a la vez deja un solo comentario y no suma tiempo", async () => {
  await openTimer(ana, 13 * 60);
  await Promise.all(Array.from({ length: 4 }, () => call("GET", `/boards/${boardId}/cards/${cardId}`, anaCookie)));
  assert.equal(await accumulated(), 100);
  assert.equal(comments.length, 1);
});

test("detener un cronómetro de más de 12 horas lo cierra sin sumar tiempo", async () => {
  const entry = await openTimer(ana, 12 * 60 + 1);
  const stops = [1, 2].map(() => call("POST", "/timer/stop", anaCookie, { entryId: entry.id }));
  for (const stop of await Promise.all(stops)) {
    assert.equal(stop.status, 200);
    assert.equal(stop.body.expired, true);
    assert.equal(stop.body.durationMinutes, 0);
    assert.equal(stop.body.totalMinutes, 100);
  }
  assert.equal(await accumulated(), 100);
  assert.equal(comments.length, 1);
  assert.match(comments[0]!.text, /cerrado automáticamente/);
});

test("detener un cronómetro de casi 12 horas suma todo el tiempo", async () => {
  const entry = await openTimer(ana, 12 * 60 - 1);
  const stop = await call("POST", "/timer/stop", anaCookie, { entryId: entry.id });
  assert.equal(stop.body.expired, false);
  assert.equal(await accumulated(), 100 + 12 * 60 - 1);
});

test("varias órdenes de iniciar simultáneas abren un solo cronómetro", async () => {
  const starts = await Promise.all(
    Array.from({ length: 5 }, () => call("POST", "/timer/start", anaCookie, { cardId })),
  );
  assert.deepEqual(starts.map((s) => s.status).sort(), [200, 200, 200, 200, 201]);
  assert.equal(new Set(starts.map((s) => s.body.id)).size, 1);
});


test("si Trello se cae, igual se puede detener el cronómetro", async () => {
  const entry = await openTimer(ana, 10);
  trelloDown = true;
  const stop = await call("POST", "/timer/stop", anaCookie, { entryId: entry.id });
  assert.equal(stop.status, 200);
  assert.equal(await accumulated(), 110);
  assert.equal((await prisma.timeEntry.findUniqueOrThrow({ where: { id: entry.id } })).synced, false);

  // Lo que sí necesita a Trello responde "no disponible", sin cerrar la sesión.
  assert.equal((await call("GET", "/boards", anaCookie)).status, 503);
  assert.equal((await call("GET", "/auth/session", anaCookie)).status, 200);
});

test("de los tableros a la tarjeta, empezando con la base vacía", async () => {
  await prisma.timeEntry.deleteMany();
  await prisma.workItem.deleteMany();
  await prisma.board.deleteMany();

  const [board] = (await call("GET", "/boards", anaCookie)).body;
  assert.deepEqual([board.name, board.groupName, board.hasMyTimer], ["board1", null, false]);

  const list = (await call("GET", `/boards/${board.id}/cards`, anaCookie)).body;
  assert.deepEqual(list.columns, [{ id: "l1", name: "Haciendo" }]);
  assert.equal(list.cards.length, 2);
  const { id } = list.cards[0];
  assert.deepEqual(list.cards[0], {
    id,
    name: "Tarjeta",
    columnId: "l1",
    myMinutes: 0,
    totalMinutes: 0,
    timers: { mine: null, others: 0 },
  });

  assert.equal((await call("POST", "/timer/start", anaCookie, { cardId: id })).status, 201);
  assert.equal((await call("GET", "/boards", anaCookie)).body[0].hasMyTimer, true);
  assert.equal((await call("GET", "/boards", betoCookie)).body[0].hasMyTimer, false);
  const forBeto = (await call("GET", `/boards/${board.id}/cards`, betoCookie)).body;
  assert.deepEqual(forBeto.cards[0].timers, { mine: null, others: 1 });
});
