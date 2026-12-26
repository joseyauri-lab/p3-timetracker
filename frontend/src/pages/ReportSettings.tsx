import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import { apiFetch, errorText, TOOL_NAMES, type Provider } from "../lib/api";

interface Person {
  id: number;
  fileName: string;
  fullName: string;
}

interface Project {
  boardId: number;
  epicId: string;
  board: string;
  epic: string | null;
  provider: Provider;
  status: "pending" | "excluded" | "included";
  reportName: string;
}

interface Settings {
  people: Person[];
  accounts: { userId: number; provider: Provider; name: string; personId: number | null }[];
  projects: Project[];
}

type Save = (method: "POST" | "PUT", path: string, body: object) => Promise<void>;

const fieldStyle = "min-h-12 w-full rounded-lg border border-field bg-surface px-3 text-ink";

// Solo para quien administra los reportes: el servidor rechaza a los demás.
export function ReportSettings() {
  const { t } = useI18n();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => apiFetch<Settings>("/api/reports/settings").then(setSettings), []);
  useEffect(() => {
    load().catch(setError);
  }, [load]);

  const save: Save = async (method, path, body) => {
    await apiFetch(`/api/reports/settings/${path}`, { method, body: JSON.stringify(body) });
    await load();
  };

  return (
    <main className="mx-auto flex w-full max-w-[860px] flex-1 flex-col gap-9 px-gutter pt-5 pb-16">
      <div>
        <Link to="/reports" className="back-link">
          {t.reportSettings.back}
        </Link>
        <h1 className="page-title">{t.reports.settings}</h1>
      </div>

      {error !== null ? (
        <p role="alert" className="text-danger">
          {errorText(t, error)}
        </p>
      ) : !settings ? (
        <p className="text-ink-soft">{t.loading}</p>
      ) : (
        <>
          <Section title={t.reportSettings.people} hint={t.reportSettings.peopleHint}>
            {settings.people.map((person) => (
              <PersonForm key={person.id} person={person} save={save} />
            ))}
            {/* La clave la vacía después de agregar a alguien. */}
            <PersonForm key={`new-${settings.people.length}`} save={save} />
          </Section>

          <Section title={t.reportSettings.accounts} hint={t.reportSettings.accountsHint}>
            {settings.accounts.map((account) => (
              <AccountRow
                key={account.userId}
                account={account}
                people={settings.people}
                save={save}
              />
            ))}
          </Section>

          <Section title={t.reportSettings.projects} hint={t.reportSettings.projectsHint}>
            {settings.projects.length === 0 && <p>{t.reportSettings.noProjects}</p>}
            <datalist id="official-names">
              {[...new Set(settings.projects.map(({ reportName }) => reportName))]
                .filter(Boolean)
                .map((name) => (
                  <option key={name} value={name} />
                ))}
            </datalist>
            {settings.projects.map((project) => (
              <ProjectForm
                key={`${project.boardId}:${project.epicId}`}
                project={project}
                save={save}
              />
            ))}
          </Section>
        </>
      )}
    </main>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-[22px] font-semibold">{title}</h2>
        <p className="text-sm text-pretty text-ink-soft">{hint}</p>
      </div>
      {children}
    </section>
  );
}

// Guarda y muestra cómo salió, junto a lo que se cambió.
function useSaving() {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<unknown>(null);

  async function run(action: () => Promise<void>) {
    setState("saving");
    setError(null);
    try {
      await action();
      setState("saved");
    } catch (err) {
      setError(err);
      setState("idle");
    }
  }

  const status =
    error !== null ? (
      <p role="alert" className="w-full text-sm text-danger">
        {errorText(t, error)}
      </p>
    ) : (
      state === "saved" && (
        <p role="status" className="w-full text-sm text-secondary-deep">
          {t.reportSettings.saved}
        </p>
      )
    );
  return { saving: state === "saving", run, status };
}

const rowStyle = "flex flex-wrap items-end gap-3 border-b border-line pb-4";

function PersonForm({ person, save }: { person?: Person; save: Save }) {
  const { t } = useI18n();
  const [fileName, setFileName] = useState(person?.fileName ?? "");
  const [fullName, setFullName] = useState(person?.fullName ?? "");
  const { saving, run, status } = useSaving();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const names = { fileName, fullName };
    void run(() =>
      person ? save("PUT", `people/${person.id}`, names) : save("POST", "people", names),
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={rowStyle}>
      <label className="flex flex-[1_1_180px] flex-col gap-1.5">
        <span className="text-sm font-medium">{t.reportSettings.fileName}</span>
        <input
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
          className={fieldStyle}
        />
      </label>
      <label className="flex flex-[2_1_240px] flex-col gap-1.5">
        <span className="text-sm font-medium">{t.reportSettings.fullName}</span>
        <input
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className={fieldStyle}
        />
      </label>
      <button type="submit" disabled={saving} className="button-primary">
        {person ? t.reportSettings.save : t.reportSettings.add}
      </button>
      {status}
    </form>
  );
}

interface AccountRowProps {
  account: Settings["accounts"][number];
  people: Person[];
  save: Save;
}

function AccountRow({ account, people, save }: AccountRowProps) {
  const { t } = useI18n();
  const { saving, run, status } = useSaving();
  return (
    <div className={rowStyle}>
      <label className="flex flex-[1_1_100%] flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <span className="break-all">
          <strong className="font-semibold">{TOOL_NAMES[account.provider]}</strong> {account.name}
        </span>
        <select
          disabled={saving}
          value={account.personId ?? ""}
          onChange={(e) => {
            const personId = e.target.value ? Number(e.target.value) : null;
            void run(() => save("PUT", `accounts/${account.userId}`, { personId }));
          }}
          className={`${fieldStyle} max-w-[320px]`}
        >
          <option value="">{t.reportSettings.nobody}</option>
          {people.map(({ id, fileName, fullName }) => (
            <option key={id} value={id}>
              {`${fullName} (${fileName})`}
            </option>
          ))}
        </select>
      </label>
      {status}
    </div>
  );
}

function ProjectForm({ project, save }: { project: Project; save: Save }) {
  const { t } = useI18n();
  const { boardId, epicId, board, epic, provider, status: assigned } = project;
  const [reportName, setReportName] = useState(project.reportName);
  const [included, setIncluded] = useState(assigned !== "excluded");
  const { saving, run, status } = useSaving();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void run(() => save("PUT", "projects", { boardId, epicId, included, reportName }));
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={rowStyle}>
      <p className="w-full break-words">
        <strong className="font-semibold">{board}</strong>
        {provider === "jira" && ` · ${epic ?? t.reportSettings.noEpic}`}
        {assigned === "pending" && (
          <span className="ml-3 text-sm font-medium text-warm-deep">
            {t.reportSettings.pending}
          </span>
        )}
      </p>
      <label className="flex min-h-12 items-center gap-2">
        <input
          type="checkbox"
          checked={included}
          onChange={(e) => setIncluded(e.target.checked)}
          className="size-5"
        />
        {t.reportSettings.include}
      </label>
      <label className="flex flex-[1_1_260px] flex-col gap-1.5">
        <span className="text-sm font-medium">{t.reportSettings.officialName}</span>
        <input
          list="official-names"
          disabled={!included}
          value={reportName}
          onChange={(e) => setReportName(e.target.value)}
          className={`${fieldStyle} disabled:opacity-60`}
        />
      </label>
      <button type="submit" disabled={saving} className="button-primary">
        {t.reportSettings.save}
      </button>
      {status}
    </form>
  );
}
