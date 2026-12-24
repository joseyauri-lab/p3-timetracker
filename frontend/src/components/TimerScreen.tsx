import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import type { ActiveTimer } from "../lib/api";
import { formatClock } from "../lib/format";
import { useNow, useWorkspace } from "../lib/workspace";

// Pantalla completa del cronómetro. Se puede salir sin detenerlo: corre en el servidor, y
// es válido contabilizar varias tareas en paralelo.
export function TimerScreen({ timer }: { timer: ActiveTimer }) {
  const { t } = useI18n();
  const { stopTimer, stoppingId } = useWorkspace();
  const now = useNow(true);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-gutter pt-6 pb-18 text-center">
      <h1 className="max-w-[22em] text-[28px] leading-tight font-medium text-balance break-words">
        {timer.cardName}
      </h1>
      <p className="font-mono text-[clamp(56px,15vw,176px)] leading-none font-medium tracking-[-0.05em] tabular-nums">
        {formatClock(timer.startedAt, now)}
      </p>
      <button
        type="button"
        onClick={() => stopTimer(timer)}
        disabled={stoppingId !== null}
        className="min-h-15 rounded-xl bg-warm-light px-10 text-lg font-semibold text-ink disabled:opacity-60"
      >
        {stoppingId === timer.entryId ? t.timer.stopping : t.timer.stop}
      </button>
      <Link to={`/boards/${timer.boardId}`} className="link flex min-h-11 items-center">
        {t.timer.keep}
      </Link>
      <p className="max-w-[32em] text-[15px] text-pretty text-[#c3d0d6]">{t.timer.closeTab}</p>
    </main>
  );
}
