import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CorrectionForm } from "../components/CorrectionForm";
import { TimerScreen } from "../components/TimerScreen";
import { useI18n } from "../i18n";
import { apiFetch, errorText, type Person } from "../lib/api";
import { formatMinutes, formatPeople, formatSignedMinutes } from "../lib/format";
import { useWorkspace } from "../lib/workspace";

interface Entry {
  id: number;
  kind: "timer" | "correction" | "expired";
  date: string;
  minutes: number;
  reason: string | null;
  synced: boolean;
}

interface TaskData {
  id: number;
  name: string;
  key: string | null; // clave de la actividad, solo en Jira
  board: { id: number; name: string };
  columnName: string | null;
  assignees: Person[];
  myMinutes: number;
  totalMinutes: number; // entre todas las personas
  timers: { others: number };
  entries: Entry[]; // solo las propias
}

// Con el cronómetro en curso se ve la pantalla de conteo, también al volver después de
// cerrar la pestaña. Al detenerlo aparece el detalle, que se carga de nuevo con los
// totales al día.
export function Task() {
  const { cardId } = useParams();
  const { timers } = useWorkspace();
  const timer = timers.find((active) => String(active.cardId) === cardId);
  return timer ? <TimerScreen timer={timer} /> : <TaskDetail key={cardId} />;
}

function TaskDetail() {
  const { boardId, cardId } = useParams();
  const { t } = useI18n();
  const { provider, startTimer, notify } = useWorkspace();
  const [task, setTask] = useState<TaskData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [starting, setStarting] = useState(false);
  const [correcting, setCorrecting] = useState(false);

  const load = useCallback(
    () => apiFetch<TaskData>(`/api/boards/${boardId}/cards/${cardId}`).then(setTask),
    [boardId, cardId],
  );
  useEffect(() => {
    load().catch(setError);
  }, [load]);

  async function handleStart(id: number) {
    setStarting(true); // evita que un doble clic mande dos órdenes
    setError(null);
    try {
      await startTimer(id);
    } catch (err) {
      setError(err);
    } finally {
      setStarting(false);
    }
  }

  async function handleCorrection(
    id: number,
    myMinutes: number,
    justificacion: string,
    workDate: string,
  ) {
    await apiFetch("/api/time/manual", {
      method: "POST",
      body: JSON.stringify({ cardId: id, myMinutes, justificacion, workDate }),
    });
    // La corrección ya quedó guardada: si falla la recarga, el aviso es de la recarga.
    setCorrecting(false);
    notify({ kind: "corrected", minutes: myMinutes });
    await load().catch(setError);
  }

  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-7 px-gutter pt-5 pb-16">
      <div className="flex flex-col items-start gap-1.5">
        <Link to={task ? `/boards/${task.board.id}` : "/boards"} className="back-link">
          {task ? t.task.backTo(task.board.name) : t.board.back}
        </Link>
        {task && (
          <>
            <h1 className="page-title max-w-full text-balance break-words">{task.name}</h1>
            <p className="text-ink-soft">
              {[task.key, task.columnName, formatPeople(t, task.assignees)]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </>
        )}
      </div>

      {error !== null ? (
        <p role="alert" className="text-danger">
          {errorText(t, error)}
        </p>
      ) : (
        !task && <p className="text-ink-soft">{t.loading}</p>
      )}

      {task && (
        <div className="flex flex-wrap items-start gap-x-14 gap-y-10">
          <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-6 rounded-2xl border border-border bg-surface p-[clamp(20px,3vw,32px)]">
            <div className="flex flex-col gap-0.5">
              <span className="text-ink-soft">{t.task.yourTime}</span>
              <span className="font-mono text-5xl leading-[1.15] font-semibold tracking-[-0.03em]">
                {formatMinutes(task.myMinutes)}
              </span>
              <span className="text-ink-soft">
                {t.task.everyone(formatMinutes(task.totalMinutes))}
              </span>
              {task.timers.others > 0 && (
                <span className="text-sm text-warm-deep">
                  {t.task.othersTiming(task.timers.others)}
                </span>
              )}
            </div>
            {correcting ? (
              <CorrectionForm
                currentMinutes={Math.max(0, task.myMinutes)}
                onSubmit={(minutes, reason, workDate) =>
                  handleCorrection(task.id, minutes, reason, workDate)
                }
                onCancel={() => setCorrecting(false)}
              />
            ) : (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleStart(task.id)}
                  disabled={starting}
                  className="min-h-13 flex-[1_1_170px] rounded-[10px] bg-primary px-5 font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
                >
                  {t.task.start}
                </button>
                <button
                  type="button"
                  onClick={() => setCorrecting(true)}
                  disabled={starting}
                  className="min-h-13 flex-[1_1_150px] rounded-[10px] border border-secondary bg-secondary-tint px-5 font-semibold text-secondary-deep hover:border-secondary-dark disabled:opacity-60"
                >
                  {t.task.correct}
                </button>
              </div>
            )}
            <p className="text-sm text-pretty text-ink-soft">{t.task.savedWhere[provider]}</p>
          </div>
          <History entries={task.entries} />
        </div>
      )}
    </main>
  );
}

function History({ entries }: { entries: Entry[] }) {
  const { t, language } = useI18n();
  const { provider } = useWorkspace();
  const day = new Intl.DateTimeFormat(language, { day: "numeric", month: "short" });

  return (
    <section className="flex min-w-0 flex-[1_1_380px] flex-col gap-2">
      <h2 className="text-[22px] font-semibold">{t.history.title}</h2>
      {entries.length === 0 && <p className="text-ink-soft">{t.history.empty}</p>}
      <ul>
        {entries.map((entry) => (
          <li key={entry.id} className="flex justify-between gap-4 border-b border-line py-3.5">
            <span className="flex min-w-0 flex-col">
              <span className="font-medium">{t.history[entry.kind]}</span>
              <span className="text-sm break-words text-ink-soft">
                {[day.format(new Date(entry.date)), entry.reason].filter(Boolean).join(" · ")}
              </span>
              {!entry.synced && (
                <span className="text-sm font-medium text-warm-deep">
                  {t.history.notSynced[provider]}
                </span>
              )}
            </span>
            <span className="shrink-0 font-mono font-medium">
              {entry.kind === "correction"
                ? formatSignedMinutes(entry.minutes)
                : formatMinutes(entry.minutes)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
