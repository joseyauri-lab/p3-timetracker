import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useI18n } from "../i18n";
import { apiFetch, errorText, type Person } from "../lib/api";
import { formatClock, formatMinutes, formatPeople } from "../lib/format";
import { useNow, useWorkspace } from "../lib/workspace";

interface Column {
  id: string;
  name: string;
}

interface Card {
  id: number;
  name: string;
  key: string | null; // clave de la actividad, solo en Jira
  columnId: string;
  assignees: Person[];
  totalMinutes: number; // entre todas las personas
  timers: { others: number };
}

interface BoardData {
  name: string;
  columns: Column[];
  cards: Card[];
}

export function Board() {
  const { boardId } = useParams();
  const { t, language } = useI18n();
  const { timers } = useWorkspace();
  const now = useNow(timers.length > 0);
  const [board, setBoard] = useState<BoardData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [onlyMine, setOnlyMine] = useState(false);

  useEffect(() => {
    apiFetch<BoardData>(`/api/boards/${boardId}/cards`).then(setBoard, setError);
  }, [boardId]);

  const { compare } = new Intl.Collator(language, { sensitivity: "base" });
  const cards = (board?.cards ?? [])
    .filter((card) => !onlyMine || card.assignees.some(({ isMe }) => isMe))
    .sort((a, b) => compare(a.name, b.name));
  // En el orden que manda el servidor, también las vacías. Al final, las tarjetas cuya lista está
  // archivada, si las hay.
  const known = new Set(board?.columns.map(({ id }) => id));
  const columns = (board?.columns ?? []).map(({ id, name }) => ({
    id,
    name,
    cards: cards.filter((card) => card.columnId === id),
  }));
  const orphans = cards.filter((card) => !known.has(card.columnId));
  if (orphans.length > 0) columns.push({ id: "", name: t.board.noColumn, cards: orphans });

  return (
    <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-6 px-gutter pt-5 pb-16">
      <div className="flex flex-col items-start gap-1">
        <Link to="/boards" className="back-link">
          {t.board.back}
        </Link>
        {board && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 self-stretch">
            <h1 className="page-title min-w-0 break-words">{board.name}</h1>
            <div
              role="group"
              aria-label={t.board.show}
              className="flex rounded-[10px] bg-[#dfe8eb] p-[3px]"
            >
              {[false, true].map((mine) => (
                <button
                  key={String(mine)}
                  type="button"
                  aria-pressed={onlyMine === mine}
                  onClick={() => setOnlyMine(mine)}
                  className={`min-h-11 rounded-lg px-4 text-[15px] font-medium ${onlyMine === mine ? "bg-surface" : ""}`}
                >
                  {mine ? t.board.mine : t.board.all}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {error !== null ? (
        <p role="alert" className="text-danger">
          {errorText(t, error)}
        </p>
      ) : (
        !board && <p className="text-ink-soft">{t.loading}</p>
      )}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] items-start gap-x-4 gap-y-6">
        {columns.map((column) => (
          <section key={column.id} className="flex min-w-0 flex-col gap-2.5">
            <h2 className="font-body text-[15px] font-semibold break-words">{column.name}</h2>
            {column.cards.length === 0 && <p className="text-sm text-ink-soft">{t.board.none}</p>}
            {column.cards.map((card) => {
              const timer = timers.find(({ cardId }) => cardId === card.id);
              return (
                <Link
                  key={card.id}
                  to={`/boards/${boardId}/cards/${card.id}`}
                  className={`flex flex-col gap-3 rounded-xl border p-4 ${timer ? "card-timing" : "card"}`}
                >
                  <span className="leading-snug font-medium text-pretty break-words">
                    {card.name}
                  </span>
                  <span className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm text-ink-soft">
                    <span className="min-w-0 break-words">
                      {[card.key, formatPeople(t, card.assignees)].filter(Boolean).join(" · ")}
                    </span>
                    <span
                      className={`font-mono font-medium tabular-nums ${timer ? "text-warm-deep" : "text-ink"}`}
                    >
                      {timer ? formatClock(timer.startedAt, now) : formatMinutes(card.totalMinutes)}
                    </span>
                  </span>
                  {card.timers.others > 0 && (
                    <span className="text-sm text-warm-deep">
                      {t.task.othersTiming(card.timers.others)}
                    </span>
                  )}
                </Link>
              );
            })}
          </section>
        ))}
      </div>
    </main>
  );
}
