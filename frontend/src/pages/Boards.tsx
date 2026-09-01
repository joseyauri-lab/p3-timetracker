import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { getTrelloToken, clearSession } from "../lib/session";

interface TrelloBoard {
  id: string;
  name: string;
  closed: boolean;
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

  return (
    <div className="mx-auto max-w-2xl p-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Tus tableros</h1>
        <button onClick={handleLogout} className="text-sm text-gray-500 underline">
          Cerrar sesión
        </button>
      </div>

      {loading && <p className="text-gray-600">Cargando tableros...</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!loading && !error && boards.length === 0 && (
        <p className="text-gray-600">No se encontraron tableros abiertos en tu cuenta de Trello.</p>
      )}

      <ul className="flex flex-col gap-3">
        {boards.map((board) => (
          <li key={board.id}>
            <Link
              to={`/boards/${board.id}`}
              className="block rounded border p-4 hover:bg-gray-50"
            >
              {board.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
