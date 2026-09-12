import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { getTrelloToken, clearSession } from "../lib/session";

interface TrelloBoard {
  id: string;
  name: string;
  closed: boolean;
  organizationName: string | null;
  hasActiveTimer: boolean;
}

const SIN_WORKSPACE = "Tableros personales";

// Agrupa por workspace y ordena alfabéticamente — tanto los grupos como los
// tableros dentro de cada uno — para que sea fácil ubicar un tablero puntual
// cuando la cuenta tiene varios (ver conversación de ajustes de L&F).
function groupByWorkspace(boards: TrelloBoard[]): [string, TrelloBoard[]][] {
  const groups = new Map<string, TrelloBoard[]>();
  for (const board of boards) {
    const key = board.organizationName ?? SIN_WORKSPACE;
    const list = groups.get(key) ?? [];
    list.push(board);
    groups.set(key, list);
  }

  const collator = new Intl.Collator("es", { sensitivity: "base" });
  for (const list of groups.values()) {
    list.sort((a, b) => collator.compare(a.name, b.name));
  }

  return [...groups.entries()].sort(([a], [b]) => collator.compare(a, b));
}

export function Boards() {
  const navigate = useNavigate();
  const [boards, setBoards] = useState<TrelloBoard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trelloToken = getTrelloToken();
    if (!trelloToken) {
      navigate("/", { replace: true });
      return;
    }

    apiFetch<TrelloBoard[]>("/api/boards", { trelloToken })
      .then(setBoards)
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudieron cargar los tableros");
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  function handleLogout() {
    clearSession();
    navigate("/", { replace: true });
  }

  const groups = groupByWorkspace(boards);

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-heading text-2xl font-semibold">Tus tableros</h1>
        <button onClick={handleLogout} className="text-sm text-ink-soft underline hover:text-ink">
          Cerrar sesión
        </button>
      </div>

      {loading && <p className="text-ink-soft">Cargando tableros...</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!loading && !error && boards.length === 0 && (
        <p className="text-ink-soft">No se encontraron tableros abiertos en tu cuenta de Trello.</p>
      )}

      <div className="flex flex-col gap-8">
        {groups.map(([workspaceName, workspaceBoards]) => (
          <section key={workspaceName}>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-soft">
              {workspaceName}
            </h2>
            <ul className="flex flex-col gap-3">
              {workspaceBoards.map((board) => (
                <li key={board.id}>
                  <Link
                    to={`/boards/${board.id}`}
                    className={`flex items-center gap-2 rounded-lg border p-4 transition-colors ${
                      board.hasActiveTimer
                        ? "border-warm bg-warm-tint/50 hover:border-warm-dark"
                        : "border-border bg-surface hover:border-primary hover:bg-primary-tint"
                    }`}
                  >
                    {board.hasActiveTimer && (
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-warm-tint px-2 py-0.5 text-xs font-semibold text-warm-dark">
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        En curso
                      </span>
                    )}
                    <span className="break-words">{board.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
