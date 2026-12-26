import { createRequire } from "node:module";
import PDFDocument from "pdfkit";
import type { WeeklyReport } from "./weekly.js";

// El reporte semanal en PDF, siempre en inglés. Se dibuja con pdfkit y no con un navegador
// sin pantalla, que no cabe en la memoria del plan gratis de Render.

const { resolve } = createRequire(import.meta.url);
const FONTS = {
  title: resolve("@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff"),
  text: resolve("@fontsource/inter/files/inter-latin-400-normal.woff"),
  bold: resolve("@fontsource/inter/files/inter-latin-700-normal.woff"),
};

const PRIMARY = "#6D28F2";
const DARK = "#4A1AB8";
const ACCENT = "#F72C8C";
const INK = "#171223";
const TINT = "#F1ECFD";
const LINE = "#DDD6EE";

const LEFT = 57;
const RIGHT = 555;
const WIDTH = RIGHT - LEFT;
const PAD = 4;
const BOTTOM = 735; // debajo va el pie
const FOOTER = "Global Invest Quest XR Inc. — Vancouver, BC, Canada";

const formatHours = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(date));
const longDate = (date: string) => formatDate(date, { month: "short", day: "numeric", year: "numeric" });
const dayName = (date: string) => `${formatDate(date, { weekday: "short" })} ${Number(date.slice(8))}`;

export const pdfName = ({ person, week }: WeeklyReport) =>
  `${person.fileName}-GIQ-XR_Weekly_Hours_Report_${week.year}-W${String(week.week).padStart(2, "0")}.pdf`;

interface Column {
  title: string;
  x: number;
  width: number;
  align?: "right";
}

export function renderPdf(report: WeeklyReport, notes: string, logo: Buffer | null): Promise<Buffer> {
  const { person, week, totalMinutes, projects, days } = report;
  const doc = new PDFDocument({
    size: "LETTER",
    margin: 0, // los saltos de página los decide esta función
    bufferPages: true,
    info: { Title: `Weekly Hours Report ${week.year}-W${week.week}`, Author: person.fullName },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolveDone, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolveDone(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const [name, file] of Object.entries(FONTS)) doc.registerFont(name, file);

  let y = 42;
  const ensure = (height: number) => {
    if (y + height <= BOTTOM) return;
    doc.addPage();
    y = 50;
  };
  const write = (font: keyof typeof FONTS, size: number, color: string, text: string, x: number, options = {}) =>
    doc.font(font).fontSize(size).fillColor(color).text(text, x, y, { lineGap: 2, ...options });

  if (logo) doc.image(logo, LEFT, y, { fit: [90, 23] });
  else write("title", 16, PRIMARY, "GIQ-XR", LEFT);
  y = 73;
  doc.rect(LEFT, y, WIDTH * 0.74, 1.6).fill(PRIMARY);
  doc.rect(LEFT + WIDTH * 0.74, y, WIDTH * 0.26, 1.6).fill(ACCENT);

  y = 86;
  write("title", 16.5, INK, "Weekly Hours Report", LEFT);
  y = 108;
  const subtitle = `${person.fullName} · Week ${week.week}: ${longDate(week.from)} – ${longDate(week.to)} · Vancouver time`;
  write("text", 8.5, INK, subtitle, LEFT);

  y = 126;
  doc.rect(LEFT, y, WIDTH, 42).fill(TINT);
  const indicators = [
    [formatHours(totalMinutes), "hours"],
    [String(days.length), "days with activity"],
    [String(projects.length), "projects"],
  ];
  indicators.forEach(([value, label], i) => {
    const x = LEFT + 7 + (WIDTH / 3) * i;
    y = 132;
    write("title", 15, DARK, value!, x);
    y = 152;
    write("text", 8, INK, label!, x);
  });
  y = 182;

  const heading = (text: string) => {
    ensure(60); // no dejar un título solo al final de la página
    write("title", 10, DARK, text, LEFT);
    y += 17;
  };

  const table = (columns: Column[], rows: string[][], total: string[]) => {
    const cell = (column: Column, font: keyof typeof FONTS, size: number, color: string, text: string) =>
      write(font, size, color, text, column.x + PAD, { width: column.width - 2 * PAD, align: column.align });
    const drawHeader = () => {
      columns.forEach((column) => cell(column, "bold", 6.5, DARK, column.title));
      y += 12;
      doc.rect(LEFT, y, WIDTH, 1).fill(DARK);
      y += 1;
    };
    drawHeader();
    [...rows, total].forEach((row, i) => {
      const isTotal = i === rows.length;
      const font = isTotal ? "bold" : "text";
      doc.font(font).fontSize(8);
      const heights = row.map((text, c) => doc.heightOfString(text, { width: columns[c]!.width - 2 * PAD, lineGap: 2 }));
      const height = Math.max(...heights) + 5;
      const page = doc.bufferedPageRange().count;
      ensure(height);
      if (doc.bufferedPageRange().count > page) drawHeader();
      if (isTotal) doc.rect(LEFT, y, WIDTH, height).fill(TINT);
      else doc.rect(LEFT, y + height - 0.5, WIDTH, 0.5).fill(LINE);
      y += 3.5;
      row.forEach((text, c) => cell(columns[c]!, font, 8, INK, text));
      y += height - 3.5;
    });
    y += 14;
  };

  const HOURS = 70;
  heading("Summary by project");
  table(
    [
      { title: "Project", x: LEFT, width: WIDTH - HOURS },
      { title: "Hours", x: RIGHT - HOURS, width: HOURS, align: "right" },
    ],
    projects.map(({ name, minutes }) => [name, formatHours(minutes)]),
    ["Total", formatHours(totalMinutes)],
  );

  const DATE = 60;
  heading("Daily detail");
  table(
    [
      { title: "Date", x: LEFT, width: DATE },
      { title: "Projects worked", x: LEFT + DATE - 12, width: WIDTH - DATE - HOURS + 12 },
      { title: "Day total", x: RIGHT - HOURS, width: HOURS, align: "right" },
    ],
    days.map((day) => [dayName(day.date), day.projects.join(" · "), formatHours(day.minutes)]),
    ["Week total", "", formatHours(totalMinutes)],
  );

  heading("Weekly additional information:");
  for (const line of (notes || "None").split("\n")) {
    doc.font("text").fontSize(8);
    const height = doc.heightOfString(line || " ", { width: WIDTH, lineGap: 2 });
    ensure(height);
    write("text", 8, INK, line || " ", LEFT, { width: WIDTH });
    y += height;
  }

  ensure(50);
  y += 30;
  const signature = (x: number, text: string) => {
    doc.rect(x, y, 222, 0.8).fill(INK);
    doc.font("text").fontSize(8).fillColor(INK).text(text, x, y + 5, { width: 222 });
  };
  signature(LEFT + PAD, `Prepared by: ${person.fullName}`);
  signature(LEFT + 253, "Reviewed by:");

  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page++) {
    doc.switchToPage(page);
    y = 758;
    write("text", 7.5, INK, FOOTER, LEFT);
    write("text", 7.5, INK, `${page + 1} / ${count}`, RIGHT - 60, { width: 60, align: "right" });
  }
  doc.end();
  return done;
}
