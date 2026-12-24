import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import type { ActiveTimer } from "../lib/api";
import { formatClock } from "../lib/format";
import { useNow } from "../lib/workspace";

interface TimerStripProps {
  timers: ActiveTimer[];
  pathOf: (timer: ActiveTimer) => string;
  onStop: (timer: ActiveTimer) => void;
  stoppingId: number | null;
}

// Una barra por cada cronómetro en curso, visible en todas las pantallas.
export function TimerStrip({ timers, pathOf, onStop, stoppingId }: TimerStripProps) {
  const { t } = useI18n();
  const now = useNow(timers.length > 0);

  return timers.map((timer) => (
    <div
      key={timer.entryId}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-b border-white/20 bg-warm-dark px-gutter py-2 text-white"
    >
      <Link
        to={pathOf(timer)}
        className="flex min-h-11 min-w-0 flex-[1_1_240px] flex-wrap items-center gap-x-3.5"
      >
        <span className="font-mono text-xl font-semibold tabular-nums">
          {formatClock(timer.startedAt, now)}
        </span>
        <span className="link min-w-0 break-words">{timer.cardName}</span>
      </Link>
      <button
        type="button"
        onClick={() => onStop(timer)}
        disabled={stoppingId !== null}
        className="min-h-11 rounded-lg bg-white px-4.5 font-semibold text-warm-deep disabled:opacity-60"
      >
        {stoppingId === timer.entryId ? t.timer.stopping : t.timer.stop}
      </button>
    </div>
  ));
}
