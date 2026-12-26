import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import { apiFetch, errorText, TOOL_NAMES } from "../lib/api";
import { useWorkspace } from "../lib/workspace";

interface Board {
  id: number;
  name: string;
  key: string | null; // clave del proyecto, solo en Jira
  groupName: string | null;
}

// Agrupa por workspace de Trello o sitio de Jira y ordena alfabéticamente, según el idioma — tanto los grupos como
// los tableros dentro de cada uno — para que sea fácil ubicar un tablero puntual cuando la
// cuenta tiene varios.
function groupByWorkspace(
  boards: Board[],
  personal: string,
  language: string,
): [string, Board[]][] {
  const { compare } = new Intl.Collator(language, { sensitivity: "base" });
  const groups = new Map<string, Board[]>();
  for (const board of boards) {
    const key = board.groupName ?? personal;
    groups.set(key, [...(groups.get(key) ?? []), board]);
  }
  return [...groups]
    .map(([name, list]): [string, Board[]] => [name, list.sort((a, b) => compare(a.name, b.name))])
    .sort(([a], [b]) => compare(a, b));
}

export function Boards() {
  const { t, language } = useI18n();
  const { timers, provider } = useWorkspace();
  const tool = TOOL_NAMES[provider];
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    apiFetch<Board[]>("/api/boards").then(setBoards, setError);
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-9 px-gutter pt-8 pb-16">
      <div className="flex flex-col gap-1.5">
        <h1 className="page-title">{t.boards.title}</h1>
        <p className="text-ink-soft">{t.boards.intro(tool)}</p>
      </div>

      {error !== null ? (
        <p role="alert" className="text-danger">
          {errorText(t, error)}
        </p>
      ) : !boards ? (
        <p className="text-ink-soft">{t.loading}</p>
      ) : boards.length === 0 ? (
        <p className="text-ink-soft">{t.boards.empty(tool)}</p>
      ) : (
        groupByWorkspace(boards, t.boards.personal, language).map(([name, list]) => (
          <section key={name} className="flex flex-col gap-3.5">
            <h2 className="text-lg font-medium text-ink-soft">{name}</h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-3.5">
              {list.map((board) => {
                const timing = timers.some((timer) => timer.boardId === board.id);
                return (
                  <li key={board.id}>
                    <Link
                      to={`/boards/${board.id}`}
                      className={`flex h-full flex-col gap-1.5 rounded-xl border px-5.5 py-5 ${timing ? "card-timing" : "card"}`}
                    >
                      <span className="text-lg font-semibold break-words">{board.name}</span>
                      {timing ? (
                        <span className="text-sm text-warm-deep">{t.boards.timerOn}</span>
                      ) : (
                        board.key && <span className="text-sm text-ink-soft">{board.key}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </main>
  );
}
