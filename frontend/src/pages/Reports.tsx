import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import { apiDownload, apiFetch, errorText } from "../lib/api";
import { formatHours, formatSignedMinutes } from "../lib/format";

interface Week {
  year: number;
  week: number;
  from: string;
  to: string;
}

interface Person {
  id: number;
  fileName: string;
  fullName: string;
}

interface Options {
  admin: boolean;
  accounts: string[]; // códigos de la propia cuenta
  myPersonId: number | null;
  people: Person[]; // de quiénes puede generar el reporte
  weeks: Week[]; // de la actual a la primera
  canPublish: boolean;
}

interface Preview {
  totalMinutes: number;
  projects: { name: string; minutes: number }[];
  days: { date: string; projects: string[]; minutes: number }[];
  openTimers: { task: string; board: string; startedAt: string }[];
  unassigned: { board: string; epic: string | null; minutes: number }[];
  negative: {
    date: string;
    project: string;
    minutes: number;
    entries: { task: string; minutes: number; reason: string | null }[];
  }[];
  blocked: boolean;
}

interface Published {
  sheetUrl: string;
  pdfUrl: string | null;
}

const fieldStyle = "min-h-12 rounded-lg border border-field bg-surface px-3 text-ink";
const weekKey = ({ year, week }: Week) => `${year}-${week}`;

export function Reports() {
  const { t, language } = useI18n();
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [personId, setPersonId] = useState<number | null>(null);
  const [week, setWeek] = useState<Week | null>(null);

  useEffect(() => {
    apiFetch<Options>("/api/reports").then((loaded) => {
      const { people, myPersonId, weeks } = loaded;
      setOptions(loaded);
      setPersonId((people.find(({ id }) => id === myPersonId) ?? people[0])?.id ?? null);
      setWeek(weeks[0] ?? null);
    }, setError);
  }, []);

  const day = new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const person = options?.people.find(({ id }) => id === personId);

  return (
    <main className="mx-auto flex w-full max-w-[860px] flex-1 flex-col gap-7 px-gutter pt-8 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex flex-col gap-1.5">
          <h1 className="page-title">{t.reports.title}</h1>
          <p className="text-ink-soft">{t.reports.intro}</p>
        </div>
        {options?.admin && (
          <Link to="/reports/settings" className="back-link">
            {t.reports.settings}
          </Link>
        )}
      </div>

      {error !== null ? (
        <p role="alert" className="text-danger">
          {errorText(t, error)}
        </p>
      ) : !options ? (
        <p className="text-ink-soft">{t.loading}</p>
      ) : !person ? (
        <div className="flex flex-col gap-2">
          <p>{options.admin ? t.reports.noPeople : t.reports.notEnabled}</p>
          {!options.admin && (
            <p className="text-sm break-all text-ink-soft">
              {t.reports.code(options.accounts.join(", "))}
            </p>
          )}
        </div>
      ) : !week ? (
        <p>{t.reports.noWeeks}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-4">
            {options.admin && (
              <label className="flex flex-col gap-2">
                <span className="font-semibold">{t.reports.person}</span>
                <select
                  value={person.id}
                  onChange={(e) => setPersonId(Number(e.target.value))}
                  className={fieldStyle}
                >
                  {options.people.map(({ id, fullName, fileName }) => (
                    <option key={id} value={id}>
                      {`${fullName} (${fileName})`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="flex min-w-0 flex-col gap-2">
              <span className="font-semibold">{t.reports.week}</span>
              <select
                value={weekKey(week)}
                onChange={(e) => setWeek(options.weeks.find((w) => weekKey(w) === e.target.value)!)}
                className={fieldStyle}
              >
                {options.weeks.map((w) => (
                  <option key={weekKey(w)} value={weekKey(w)}>
                    {`${t.reports.weekName(String(w.week))} · ${day.formatRange(new Date(w.from), new Date(w.to))}`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Report
            key={`${person.id} ${weekKey(week)}`}
            person={person}
            week={week}
            canPublish={options.canPublish}
          />
        </>
      )}
    </main>
  );
}

interface ReportProps {
  person: Person;
  week: Week;
  canPublish: boolean;
}

function Report({ person, week: { year, week }, canPublish }: ReportProps) {
  const { t, language } = useI18n();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [notes, setNotes] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [working, setWorking] = useState(false); // bloquea los botones mientras se genera
  const [published, setPublished] = useState<Published | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const query = new URLSearchParams({
      person: String(person.id),
      year: String(year),
      week: String(week),
    });
    let current = true;
    apiFetch<Preview>(`/api/reports/weekly?${query}`).then(
      (loaded) => current && setPreview(loaded),
      (err) => current && setError(err),
    );
    return () => {
      current = false;
    };
  }, [person.id, year, week]);

  const day = new Intl.DateTimeFormat(language, {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const target = { person: person.id, year, week, notes };

  async function run(action: () => Promise<void>) {
    setWorking(true);
    setConfirming(false);
    setPublished(null);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err);
    } finally {
      setWorking(false);
    }
  }

  const publish = () =>
    run(async () => {
      const body = JSON.stringify(target);
      setPublished(
        await apiFetch<Published>("/api/reports/weekly/publish", { method: "POST", body }),
      );
    });

  const download = () =>
    run(async () => {
      const url = URL.createObjectURL(await apiDownload("/api/reports/weekly/pdf", target));
      const link = document.createElement("a");
      link.href = url;
      const weekNumber = String(week).padStart(2, "0");
      link.download = `${person.fileName}-GIQ-XR_Weekly_Hours_Report_${year}-W${weekNumber}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });

  const failure = error !== null && (
    <p role="alert" className="text-danger">
      {errorText(t, error)}
    </p>
  );
  if (!preview) return failure || <p className="text-ink-soft">{t.loading}</p>;

  const indicators = [
    [formatHours(preview.totalMinutes), t.reports.hours],
    [preview.days.length, t.reports.activeDays],
    [preview.projects.length, t.reports.projects],
  ] as const;

  return (
    <>
      {preview.unassigned.length > 0 && (
        <Warning text={t.reports.unassigned} blocking>
          {preview.unassigned.map(({ board, epic, minutes }) => (
            <li key={`${board} ${epic}`}>
              {[board, epic, formatHours(minutes)].filter(Boolean).join(" · ")}
            </li>
          ))}
        </Warning>
      )}
      {preview.negative.length > 0 && (
        <Warning text={t.reports.negative} blocking>
          {preview.negative.map(({ date, project, minutes, entries }) => (
            <li key={`${date} ${project}`}>
              {[day.format(new Date(date)), project, formatHours(minutes)].join(" · ")}
              <ul className="list-disc pl-5 text-sm">
                {entries.map(({ task, minutes: change, reason }, i) => (
                  <li key={i}>
                    {[task, formatSignedMinutes(change), reason].filter(Boolean).join(" · ")}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </Warning>
      )}
      {preview.openTimers.length > 0 && (
        <Warning text={t.reports.openTimers}>
          {preview.openTimers.map(({ task, board, startedAt }) => (
            <li key={startedAt}>{`${task} · ${board}`}</li>
          ))}
        </Warning>
      )}

      <dl className="grid grid-cols-3 gap-4 rounded-2xl border border-border bg-surface p-5">
        {indicators.map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="font-mono text-3xl font-semibold tracking-tight">{value}</dd>
          </div>
        ))}
      </dl>

      {preview.days.length === 0 ? (
        <p className="text-ink-soft">{t.reports.empty}</p>
      ) : (
        <>
          <Table
            title={t.reports.byProject}
            rows={preview.projects.map(({ name, minutes }) => ({ key: name, text: name, minutes }))}
          />
          <Table
            title={t.reports.byDay}
            rows={preview.days.map(({ date, projects, minutes }) => ({
              key: date,
              label: day.format(new Date(date)),
              text: projects.join(" · "),
              minutes,
            }))}
          />
        </>
      )}

      <label className="flex flex-col gap-2">
        <span className="font-semibold">{t.reports.notes}</span>
        <textarea
          rows={3}
          maxLength={3000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full resize-y rounded-lg border border-field bg-surface px-3 py-2.5 text-ink"
        />
        <span className="text-sm text-ink-soft">{t.reports.notesHint}</span>
      </label>

      <div className="flex flex-col items-start gap-4">
        {confirming ? (
          <div className="flex flex-col gap-3 rounded-xl border border-primary bg-primary-tint p-5">
            <p>{t.reports.confirm(person.fullName)}</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={publish} className="button-primary">
                {t.reports.confirmYes}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="link min-h-12 px-3"
              >
                {t.correction.cancel}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            {canPublish && (
              <button
                type="button"
                disabled={working || preview.blocked}
                onClick={() => setConfirming(true)}
                className="button-primary"
              >
                {working ? t.reports.working : t.reports.publish}
              </button>
            )}
            <button
              type="button"
              disabled={working || preview.blocked}
              onClick={download}
              className="min-h-12 rounded-[10px] border border-primary bg-surface px-5.5 font-semibold text-primary-dark hover:bg-primary-tint disabled:opacity-60"
            >
              {t.reports.download}
            </button>
          </div>
        )}
        {!canPublish && <p className="text-sm text-ink-soft">{t.reports.notReady}</p>}
        {failure}
        {published && (
          <div role="status" className="flex flex-col gap-1">
            <p className={published.pdfUrl ? "text-secondary-deep" : "text-warm-deep"}>
              {published.pdfUrl ? t.reports.done : t.reports.partial}
            </p>
            <p className="flex flex-wrap gap-x-5">
              <a href={published.sheetUrl} target="_blank" rel="noreferrer" className="back-link">
                {t.reports.openSheet}
              </a>
              {published.pdfUrl && (
                <a href={published.pdfUrl} target="_blank" rel="noreferrer" className="back-link">
                  {t.reports.openPdf}
                </a>
              )}
            </p>
          </div>
        )}
      </div>
    </>
  );
}

interface WarningProps {
  text: string;
  blocking?: boolean; // impide generar el reporte
  children: ReactNode;
}

function Warning({ text, blocking = false, children }: WarningProps) {
  const color = blocking ? "bg-danger-tint text-danger" : "bg-warm-tint text-warm-deep";
  return (
    <div className={`flex flex-col gap-2 rounded-xl px-5 py-4 ${color}`}>
      <p className="font-medium">{text}</p>
      <ul className="flex list-disc flex-col gap-1 pl-5 break-words">{children}</ul>
    </div>
  );
}

interface TableProps {
  title: string;
  rows: { key: string; label?: string; text: string; minutes: number }[];
}

function Table({ title, rows }: TableProps) {
  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-[22px] font-semibold">{title}</h2>
      <table className="w-full">
        <tbody>
          {rows.map(({ key, label, text, minutes }) => (
            <tr key={key} className="border-b border-line align-top">
              {label && <th className="py-3 pr-4 text-left font-medium text-nowrap">{label}</th>}
              <td className="w-full py-3 pr-4 break-words">{text}</td>
              <td className="py-3 text-right font-mono font-medium">{formatHours(minutes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
