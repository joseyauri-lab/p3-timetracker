import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import { createTestDatabase } from "./database.js";
import { fake, installFakeAtlassian } from "./fakeAtlassian.js";
import { addSheet, google, googleAdapter, SERVICE_ACCOUNT_KEY, tabOf, valuesOf, type FakeFile } from "./fakeGoogle.js";

// Reportes semanales de punta a punta, con Jira y Google falsos. Todos los nombres son de
// ejemplo. La semana 52 de 2026 va del 21 al 27 de diciembre.
const database = await createTestDatabase();
process.env.ENCRYPTION_KEY = "0".repeat(64);
process.env.FRONTEND_URL = "https://app.example.com";
process.env.JIRA_CLIENT_ID = "jira-id";
process.env.JIRA_CLIENT_SECRET = "jira-secret";
process.env.GOOGLE_SERVICE_ACCOUNT_KEY = SERVICE_ACCOUNT_KEY;
process.env.HOURS_DRIVE_FOLDER_ID = "folder-1";
process.env.REPORT_START_DATE = "2026-12-21";
process.env.REPORT_ADMIN_ACCOUNTS = "jira:acc-ana";
installFakeAtlassian(googleAdapter);

const { app } = await import("../src/app.js");
const { prisma } = await import("../src/db/prisma.js");
const { availableWeeks, isDate, localDate, weekOf } = await import("../src/services/reports/weeks.js");
const { hoursFormula } = await import("../src/services/reports/hoursSheet.js");

const DETAIL = "DAILY DETAIL";
const SUMMARY = "CONSOLIDATED SUMMARY";
const ALPHA = "ACM-001 Alpha";
const BETA = "ACM-002 Beta";

let server: Server;
let baseUrl: string;
let admin: string; // Ana, que administra y no tiene horas propias
let beto: string;
let betoId: number;
let personId: number;
let boards: { alpha: number; beta: number };
let tasks: { alpha: number; beta: number };

async function call(method: string, url: string, cookie?: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const isJson = res.headers.get("content-type")?.includes("json");
  return { status: res.status, headers: res.headers, body: isJson ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}

async function signIn(person: string) {
  const res = await fetch(`${baseUrl}/auth/jira/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: `code-${person}` }),
  });
  assert.equal(res.status, 200);
  return res.headers.getSetCookie().at(-1)!.split(";")[0]!;
}

const preview = (cookie: string, week = 52, year = 2026, person = personId) =>
  call("GET", `/reports/weekly?person=${person}&year=${year}&week=${week}`, cookie);
const publish = (cookie: string, week = 52, notes = "", year = 2026) =>
  call("POST", "/reports/weekly/publish", cookie, { person: personId, year, week, notes });

// Horas de Vancouver.
const at = (local: string) => new Date(`${local}-07:00`);
const timer = (workItemId: number, from: string, to: string | null) =>
  prisma.timeEntry.create({
    data: {
      workItemId,
      userId: betoId,
      tipo: "contabilizado",
      startedAt: at(from),
      stoppedAt: to ? at(to) : null,
      durationMinutes: to ? Math.round((at(to).getTime() - at(from).getTime()) / 60_000) : 0,
    },
  });
const correction = (workItemId: number, workDate: string | null, durationMinutes: number, createdAt = at("2026-12-23T10:00")) =>
  prisma.timeEntry.create({
    data: {
      workItemId,
      userId: betoId,
      tipo: "actualizacion",
      workDate: workDate ? new Date(workDate) : null,
      durationMinutes,
      justificacion: "ajuste",
      createdAt,
    },
  });

const serial = (date: string) => (Date.parse(date) - Date.UTC(1899, 11, 30)) / 86_400_000;
function historicSheet(): FakeFile {
  return addSheet("Beto-GIQ-XR Hours Detail", {
    [DETAIL]: [
      ["Date", "Project", "Minutes", "Hours"],
      [serial("2026-12-14"), ALPHA, 135, "=C2/1440"],
      [serial("2026-12-15"), BETA, 60, "=C3/1440"],
    ],
    [SUMMARY]: [
      ["Year", "Week", "Project", "Hours", "Billed"],
      [2026, 51, ALPHA, hoursFormula(2), "Yes"],
      [2026, 51, BETA, hoursFormula(3), "No"],
      [],
      ["", "", "Total Unbilled Hours", '=SUMIF(E2:E4,"No",D2:D4)'],
    ],
  });
}
const minutes = (value: unknown) => Math.round(Number(value) * 1440);
const detailOf = (file: FakeFile) => valuesOf(file, DETAIL).slice(1).map(([date, project, m, h]) => [date, project, m, minutes(h)]);
const summaryOf = (file: FakeFile) => valuesOf(file, SUMMARY).slice(1).map(([y, w, project, h, b]) => [y, w, project, minutes(h), b]);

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
  Object.assign(google, { files: [], writes: 0, failUploads: false, denied: false, failRename: false });
  await prisma.timeEntry.deleteMany();
  await prisma.workItem.deleteMany();
  await prisma.reportProject.deleteMany();
  await prisma.board.deleteMany();
  await prisma.reportPerson.deleteMany();
  [admin, beto] = [await signIn("ana"), await signIn("beto")];
  betoId = (await prisma.connection.findFirstOrThrow({ where: { externalAccountId: "acc-beto" } })).userId;
  personId = (await call("POST", "/reports/settings/people", admin, { fileName: "Beto", fullName: "Beto Paz" })).body.id;
  assert.equal((await call("PUT", `/reports/settings/accounts/${betoId}`, admin, { personId })).status, 200);

  const create = async (externalId: string, reportName: string) => {
    const board = await prisma.board.create({ data: { provider: "jira", site: "cloud-1", externalId, name: externalId } });
    await prisma.reportProject.create({ data: { boardId: board.id, reportName } });
    const item = await prisma.workItem.create({
      data: { provider: "jira", site: "cloud-1", externalId: `item-${externalId}`, boardId: board.id, name: "Tarea", epicId: "" },
    });
    return [board.id, item.id] as const;
  };
  const [alphaBoard, alpha] = await create("alpha", ALPHA);
  const [betaBoard, beta] = await create("beta", BETA);
  boards = { alpha: alphaBoard, beta: betaBoard };
  tasks = { alpha, beta };
});

// --- Fechas ---

test("las semanas son ISO y en hora de Vancouver", () => {
  assert.deepEqual(weekOf("2026-12-21"), { year: 2026, week: 52, from: "2026-12-21", to: "2026-12-27" });
  assert.deepEqual(weekOf("2027-01-03"), { year: 2026, week: 53, from: "2026-12-28", to: "2027-01-03" });
  assert.deepEqual(weekOf("2027-01-04"), { year: 2027, week: 1, from: "2027-01-04", to: "2027-01-10" });
  assert.deepEqual(weekOf("2024-12-30"), { year: 2025, week: 1, from: "2024-12-30", to: "2025-01-05" });
  // En diciembre Vancouver sigue en UTC-7.
  assert.equal(localDate(new Date("2026-12-22T06:59:00Z")), "2026-12-21");
  assert.equal(localDate(new Date("2026-12-22T07:00:00Z")), "2026-12-22");
  const weeks = availableWeeks("2026-12-21", at("2027-01-05T09:00"));
  assert.deepEqual(weeks.map(({ year, week }) => [year, week]), [[2027, 1], [2026, 53], [2026, 52]]);
  assert.deepEqual([isDate("2026-02-29"), isDate("2028-02-29"), isDate("hoy")], [false, true, false]);
});

// --- Cálculo ---

test("un cronómetro que cruza la medianoche se reparte entre los dos días y las dos semanas", async () => {
  await timer(tasks.alpha, "2026-12-22T23:30", "2026-12-23T00:30");
  await timer(tasks.alpha, "2026-12-20T23:30", "2026-12-21T00:30"); // de la semana 51 a la 52
  const { body } = await preview(beto);
  assert.deepEqual(
    body.days.map((d: { date: string; minutes: number }) => [d.date, d.minutes]),
    [["2026-12-21", 30], ["2026-12-22", 30], ["2026-12-23", 30]],
  );
  assert.equal(body.totalMinutes, 90);
});

test("el total es la suma de los días y de los proyectos, de mayor a menor", async () => {
  await timer(tasks.beta, "2026-12-22T09:00", "2026-12-22T09:07");
  await timer(tasks.alpha, "2026-12-22T10:00", "2026-12-22T12:13");
  await timer(tasks.alpha, "2026-12-24T10:00", "2026-12-24T10:01");
  const { body } = await preview(beto);
  assert.equal(body.totalMinutes, 141);
  assert.deepEqual(body.projects, [{ name: ALPHA, minutes: 134 }, { name: BETA, minutes: 7 }]);
  assert.deepEqual(body.days[0], { date: "2026-12-22", projects: [ALPHA, BETA], minutes: 140 });
});

test("una corrección cuenta en el día en que se trabajó; sin ese dato, en el que se escribió", async () => {
  await correction(tasks.alpha, "2026-12-21", 100);
  await correction(tasks.alpha, "2026-12-21", -40, at("2026-12-29T10:00"));
  await correction(tasks.beta, null, 15, at("2026-12-23T23:59"));
  await correction(tasks.beta, "2026-12-20", 500);
  const { body } = await preview(beto);
  assert.deepEqual(
    body.days.map((d: { date: string; minutes: number }) => [d.date, d.minutes]),
    [["2026-12-21", 60], ["2026-12-23", 15]],
  );
});

test("el formulario de corrección guarda la fecha, y no acepta una futura ni inventada", async () => {
  await call("GET", "/boards", beto);
  const board = await prisma.board.findFirstOrThrow({ where: { externalId: "500" } });
  const { cards } = (await call("GET", `/boards/${board.id}/cards`, beto)).body;
  const fix = (workDate?: string) =>
    call("POST", "/time/manual", beto, { cardId: cards[0].id, myMinutes: 30, justificacion: "olvido", workDate });
  for (const bad of ["2999-01-01", "2026-02-30", "ayer", ""]) assert.equal((await fix(bad)).body.code, "invalid_work_date");
  assert.equal((await fix("2026-12-01")).status, 201);
  const entry = await prisma.timeEntry.findFirstOrThrow({ where: { workItemId: cards[0].id } });
  assert.equal(entry.workDate!.toISOString().slice(0, 10), "2026-12-01");
  // En Jira queda registrado ese mismo día.
  assert.equal(fake.worklogs.at(-1)!.started, "2026-12-01T19:00:00.000+0000");
});

test("un cronómetro en curso se avisa y no se incluye; uno vencido, ni se avisa", async () => {
  const running = await prisma.timeEntry.create({
    data: { workItemId: tasks.alpha, userId: betoId, tipo: "contabilizado", startedAt: new Date(Date.now() - 60_000), durationMinutes: 0 },
  });
  await timer(tasks.beta, "2026-12-21T09:00", null);
  await prisma.timeEntry.updateMany({ where: { workItemId: tasks.beta }, data: { startedAt: new Date(Date.now() - 13 * 3_600_000) } });
  const { year, week } = weekOf(localDate(new Date()));
  const { body } = await preview(beto, week, year);
  assert.deepEqual(body.openTimers, [{ task: "Tarea", board: "alpha", startedAt: running.startedAt!.toISOString() }]);
  assert.deepEqual([body.totalMinutes, body.blocked], [0, false]);
});

test("un día en negativo impide generar y muestra qué lo causa", async () => {
  await timer(tasks.alpha, "2026-12-22T10:00", "2026-12-22T10:30");
  await correction(tasks.alpha, "2026-12-22", -45);
  const { body } = await preview(beto);
  assert.equal(body.blocked, true);
  assert.deepEqual(body.negative, [
    {
      date: "2026-12-22",
      project: ALPHA,
      minutes: -15,
      entries: [{ task: "Tarea", minutes: 30, reason: null }, { task: "Tarea", minutes: -45, reason: "ajuste" }],
    },
  ]);
  assert.equal((await publish(beto)).body.code, "report_blocked");
  assert.equal(google.files.length, 0);
});

test("un tablero sin nombre oficial impide generar; uno excluido no cuenta", async () => {
  await timer(tasks.alpha, "2026-12-22T10:00", "2026-12-22T10:30");
  await timer(tasks.beta, "2026-12-22T11:00", "2026-12-22T11:10");
  await prisma.reportProject.deleteMany({ where: { boardId: boards.beta } });
  assert.deepEqual((await preview(beto)).body.unassigned, [{ board: "beta", epic: null, minutes: 10 }]);
  assert.equal((await publish(beto)).status, 409);

  const settings = (await call("GET", "/reports/settings", admin)).body;
  assert.deepEqual(
    settings.projects.map((p: { board: string; status: string }) => [p.board, p.status]),
    [["alpha", "included"], ["beta", "pending"]],
  );
  await call("PUT", "/reports/settings/projects", admin, { boardId: boards.beta, epicId: "", included: false });
  const { body } = await preview(beto);
  assert.deepEqual([body.blocked, body.totalMinutes], [false, 30]);
});

test("en Jira cada épica es un proyecto, también para sus actividades y subtareas", async () => {
  await call("GET", "/boards", beto);
  const board = await prisma.board.findFirstOrThrow({ where: { externalId: "500" } });
  const add = (externalId: string) =>
    prisma.workItem.create({ data: { provider: "jira", site: "cloud-1", externalId, boardId: board.id, name: externalId } });
  // Guardadas antes de que la app llevara la épica: se le pregunta a Jira.
  for (const [i, externalId] of ["1004", "1005", "1006", "1001"].entries()) {
    await timer((await add(externalId)).id, `2026-12-22T1${i}:00`, `2026-12-22T1${i}:10`);
  }
  const { body } = await preview(beto);
  assert.deepEqual(body.unassigned, [
    { board: "Information Technology", epic: "Office move", minutes: 30 },
    { board: "Information Technology", epic: null, minutes: 10 },
  ]);
  await call("PUT", "/reports/settings/projects", admin, { boardId: board.id, epicId: "1004", included: true, reportName: ALPHA });
  await call("PUT", "/reports/settings/projects", admin, { boardId: board.id, epicId: "", included: true, reportName: `  ACM-002   Beta ` });
  assert.deepEqual((await preview(beto)).body.projects, [{ name: ALPHA, minutes: 30 }, { name: BETA, minutes: 10 }]);
});

// --- Permisos ---

test("cada persona solo puede con sus horas, y quien administra con las de cualquiera", async () => {
  const other = (await call("POST", "/reports/settings/people", admin, { fileName: "Carla", fullName: "Carla Sol" })).body.id;
  assert.equal((await preview(beto, 52, 2026, other)).status, 403);
  assert.equal((await call("POST", "/reports/weekly/publish", beto, { person: other, year: 2026, week: 52 })).status, 403);
  assert.equal((await call("POST", "/reports/weekly/pdf", beto, { person: other, year: 2026, week: 52 })).status, 403);
  assert.equal((await preview(admin)).status, 200);
  assert.equal((await preview(admin, 52, 2026, other)).status, 200);

  const forBeto = (await call("GET", "/reports", beto)).body;
  assert.deepEqual([forBeto.admin, forBeto.people.length, forBeto.people[0].fileName], [false, 1, "Beto"]);
  const forAdmin = (await call("GET", "/reports", admin)).body;
  assert.deepEqual([forAdmin.admin, forAdmin.people.length, forAdmin.accounts], [true, 2, ["jira:acc-ana"]]);
});

test("quien no está habilitado no puede generar nada, ni nadie sin sesión", async () => {
  await call("PUT", `/reports/settings/accounts/${betoId}`, admin, { personId: null });
  const { body } = await call("GET", "/reports", beto);
  assert.deepEqual([body.people, body.accounts], [[], ["jira:acc-beto"]]);
  for (const person of [personId, "", "null", 0]) {
    const res = await call("GET", `/reports/weekly?person=${person}&year=2026&week=52`, beto);
    assert.deepEqual([res.status, res.body.code], [403, "report_not_enabled"]);
  }
  assert.equal((await call("GET", "/reports")).status, 401);
  assert.equal((await call("POST", "/reports/weekly/publish")).status, 401);
});

test("la configuración es solo de quien administra", async () => {
  const results = [
    await call("GET", "/reports/settings", beto),
    await call("POST", "/reports/settings/people", beto, { fileName: "X", fullName: "X" }),
    await call("PUT", `/reports/settings/people/${personId}`, beto, { fileName: "X", fullName: "X" }),
    await call("PUT", `/reports/settings/accounts/${betoId}`, beto, { personId: null }),
    await call("PUT", "/reports/settings/projects", beto, { boardId: boards.alpha, epicId: "", included: false }),
  ];
  assert.deepEqual(results.map((r) => [r.status, r.body.code]), Array(5).fill([403, "report_admin_only"]));
  const { accounts } = (await call("GET", "/reports/settings", admin)).body;
  assert.deepEqual(accounts.map((a: { name: string }) => a.name).sort(), ["Ana Ruiz", "Beto Paz"]);
});

test("el nombre de los archivos es único y válido", async () => {
  const create = (fileName: string, fullName = "Alguien") => call("POST", "/reports/settings/people", admin, { fileName, fullName });
  assert.equal((await create("beto")).body.code, "report_name_taken");
  for (const bad of ["", "a/b", "../x", "it's", "x".repeat(41)]) assert.equal((await create(bad)).body.code, "report_name_invalid");
  assert.equal((await create("Beto P.")).status, 201);
  assert.equal((await create("Núria", " ")).status, 400);
});

// --- PDF ---

test("el PDF se descarga con el nombre de la persona, sin escribir en Google", async () => {
  await timer(tasks.alpha, "2026-12-22T10:00", "2026-12-22T12:13");
  const res = await call("POST", "/reports/weekly/pdf", admin, { person: personId, year: 2026, week: 52 });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-disposition")!, /filename="Beto-GIQ-XR_Weekly_Hours_Report_2026-W52\.pdf"/);
  assert.equal(res.body.subarray(0, 5).toString(), "%PDF-");
  assert.equal(google.writes + google.files.length, 0);
});

// --- Hoja ---

test("publicar agrega la semana, sin tocar las anteriores, y repetirlo no duplica nada", async () => {
  const sheet = historicSheet();
  await timer(tasks.beta, "2026-12-22T10:00", "2026-12-22T10:07");
  await timer(tasks.alpha, "2026-12-22T11:00", "2026-12-22T12:00");
  await timer(tasks.alpha, "2026-12-23T11:00", "2026-12-23T11:30");

  const res = await publish(beto, 52, "Vacation on Friday");
  assert.equal(res.status, 200);
  assert.match(res.body.pdfUrl, /drive\.example\.com/);
  assert.equal(res.body.sheetUrl, `https://drive.example.com/${sheet.id}`);

  const detail = [
    [serial("2026-12-14"), ALPHA, 135, 135],
    [serial("2026-12-15"), BETA, 60, 60],
    [serial("2026-12-22"), ALPHA, 60, 60],
    [serial("2026-12-22"), BETA, 7, 7],
    [serial("2026-12-23"), ALPHA, 30, 30],
  ];
  const summary = [
    [2026, 51, ALPHA, 135, "Yes"],
    [2026, 51, BETA, 60, "No"],
    [2026, 52, ALPHA, 90, "No"],
    [2026, 52, BETA, 7, "No"],
    [undefined, undefined, undefined, NaN, undefined],
    ["", "", "Total Unbilled Hours", 157, undefined],
  ];
  const check = () => {
    assert.deepEqual(detailOf(sheet), detail);
    assert.deepEqual(summaryOf(sheet), summary);
    // Las filas nuevas tienen el formato y la lista de las demás, y el filtro las alcanza.
    const rows = tabOf(sheet, SUMMARY).rows;
    assert.deepEqual(rows[4]!.map((c) => [c.format, c.validation]), rows[1]!.map((c) => [c.format, c.validation]));
    assert.equal(tabOf(sheet, SUMMARY).basicFilter!.range.endRowIndex, 5);
    assert.equal(tabOf(sheet, DETAIL).basicFilter!.range.endRowIndex, 6);
    assert.equal(rows[6]![3]!.value!.formulaValue, '=SUMIF(E2:E5,"No",D2:D5)');
  };
  check();
  assert.equal((await publish(admin)).status, 200);
  check();
  assert.deepEqual(google.files.map((f) => f.name), [
    "Beto-GIQ-XR Hours Detail",
    "Beto-GIQ-XR_Weekly_Hours_Report_2026-W52.pdf",
  ]);
});

test("al volver a publicar una semana con otra después, agrega y quita filas en su lugar", async () => {
  const sheet = historicSheet();
  const first = await timer(tasks.alpha, "2026-12-22T11:00", "2026-12-22T12:00");
  await prisma.timeEntry.create({
    data: {
      workItemId: tasks.alpha, userId: betoId, tipo: "contabilizado", durationMinutes: 20,
      startedAt: at("2026-12-29T10:00"), stoppedAt: at("2026-12-29T10:20"),
    },
  });
  const { getWeeklyReport } = await import("../src/services/reports/weekly.js");
  const { updateHoursSheet } = await import("../src/services/reports/hoursSheet.js");
  const person = await prisma.reportPerson.findUniqueOrThrow({ where: { id: personId } });
  // La semana 53 puede no haber empezado todavía: se llama al servicio, sin pasar por la ruta.
  const update = async (date: string) => updateHoursSheet(sheet.id, weekOf(date), (await getWeeklyReport(person, weekOf(date))).rows);
  await update("2026-12-29");
  await update("2026-12-22");
  await timer(tasks.beta, "2026-12-21T11:00", "2026-12-21T11:05");
  await update("2026-12-22");
  assert.deepEqual(summaryOf(sheet).slice(2, 5), [
    [2026, 52, ALPHA, 60, "No"],
    [2026, 52, BETA, 5, "No"],
    [2026, 53, ALPHA, 20, "No"],
  ]);
  await prisma.timeEntry.delete({ where: { id: first.id } });
  await update("2026-12-22");
  assert.deepEqual(summaryOf(sheet).slice(2, 4), [[2026, 52, BETA, 5, "No"], [2026, 53, ALPHA, 20, "No"]]);
  assert.equal(summaryOf(sheet).at(-1)![3], 60 + 5 + 20);
});

test("lo facturado no cambia: avisa y no escribe nada", async () => {
  const sheet = historicSheet();
  await timer(tasks.alpha, "2026-12-22T11:00", "2026-12-22T12:00");
  await timer(tasks.beta, "2026-12-22T12:00", "2026-12-22T12:10");
  await publish(beto);
  tabOf(sheet, SUMMARY).rows[3]![4]!.value = { stringValue: "Yes" }; // Alpha, semana 52

  // Otro proyecto sí puede cambiar, y la marca se conserva.
  await timer(tasks.beta, "2026-12-23T12:00", "2026-12-23T12:10");
  assert.equal((await publish(beto)).status, 200);
  assert.deepEqual(summaryOf(sheet).slice(2, 4), [[2026, 52, ALPHA, 60, "Yes"], [2026, 52, BETA, 20, "No"]]);

  const { writes } = google;
  await timer(tasks.alpha, "2026-12-24T11:00", "2026-12-24T11:01");
  const res = await publish(beto);
  assert.deepEqual([res.status, res.body.code, res.body.tool], [409, "report_billed", ALPHA]);
  await prisma.timeEntry.deleteMany({ where: { workItemId: tasks.alpha } }); // tampoco puede desaparecer
  assert.equal((await publish(beto)).body.code, "report_billed");
  assert.equal(google.writes, writes);
});

test("quien no tiene hoja recibe una nueva, y las semanas se pueden publicar en cualquier orden", async () => {
  google.failRename = true;
  await timer(tasks.alpha, "2026-12-22T11:00", "2026-12-22T12:00");
  assert.equal((await publish(beto)).status, 503); // quedó a medio crear
  google.failRename = false;
  assert.equal((await publish(beto)).status, 200);
  assert.equal(google.files.filter((f) => f.tabs).length, 1);
  const sheet = google.files.find((f) => f.name === "Beto-GIQ-XR Hours Detail")!;
  assert.deepEqual(summaryOf(sheet), [
    [2026, 52, ALPHA, 60, "No"],
    [undefined, undefined, undefined, NaN, undefined],
    ["", "", "Total Unbilled Hours", 60, undefined],
  ]);

  // Una semana anterior a todas las que ya están: sus filas van justo debajo del encabezado.
  const { updateHoursSheet } = await import("../src/services/reports/hoursSheet.js");
  await updateHoursSheet(sheet.id, weekOf("2026-12-15"), [{ date: "2026-12-15", project: BETA, minutes: 9 }]);
  assert.deepEqual(summaryOf(sheet).slice(0, 2), [[2026, 51, BETA, 9, "No"], [2026, 52, ALPHA, 60, "No"]]);
  await publish(beto);
  assert.equal(summaryOf(sheet).at(-1)![3], 69);
});

test("si la hoja no tiene la forma esperada, no escribe", async () => {
  await timer(tasks.alpha, "2026-12-22T11:00", "2026-12-22T12:00");
  const breakIt: ((sheet: FakeFile) => void)[] = [
    (s) => (tabOf(s, DETAIL).rows[0]![2]!.value = { stringValue: "Min" }),
    (s) => (tabOf(s, SUMMARY).rows[4]![2]!.value = { stringValue: "Total" }),
    (s) => (tabOf(s, DETAIL).rows[1]![0]!.value = { stringValue: "2026-12-14" }),
    (s) => tabOf(s, DETAIL).rows.reverse().unshift(tabOf(s, DETAIL).rows.pop()!), // desordenada
    (s) => (tabOf(s, SUMMARY).title = "Otra"),
  ];
  for (const change of breakIt) {
    google.files = [];
    change(historicSheet());
    const res = await publish(beto);
    assert.deepEqual([res.status, res.body.code], [409, "report_sheet_unexpected"]);
  }
  historicSheet(); // dos con el mismo nombre
  assert.equal((await publish(beto)).body.code, "report_sheet_unexpected");
  assert.equal(google.writes, 0);
});

test("si falla el PDF lo dice, y repetir completa lo que faltó", async () => {
  historicSheet();
  await timer(tasks.alpha, "2026-12-22T11:00", "2026-12-22T12:00");
  google.failUploads = true;
  const partial = await publish(beto);
  assert.deepEqual([partial.status, partial.body.pdfUrl], [200, null]);
  google.failUploads = false;
  assert.match((await publish(beto)).body.pdfUrl, /drive/);
  google.denied = true;
  assert.equal((await publish(beto)).body.code, "report_google_denied");
});

test("dos publicaciones a la vez no se pisan", async () => {
  const sheet = historicSheet();
  await timer(tasks.alpha, "2026-12-22T11:00", "2026-12-22T12:00");
  const results = await Promise.all([publish(beto), publish(admin)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(detailOf(sheet).length, 3);
});

test("no se puede generar una semana anterior al inicio, futura o inventada", async () => {
  for (const [week, year] of [[51, 2026], [30, 2026], [1, 2999], [54, 2026], [0, 0]] as const) {
    assert.equal((await preview(beto, week, year)).body.code, "report_week_unavailable");
    assert.equal((await publish(beto, week, "", year)).status, 400);
  }
});
