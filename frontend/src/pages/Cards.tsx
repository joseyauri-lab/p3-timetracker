import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { getTrelloToken } from "../lib/session";

interface TrelloCardWithTime {
  id: string;
  name: string;
  closed: boolean;
  accumulatedMinutes: number;
}

export function Cards() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const [cards, setCards] = useState<TrelloCardWithTime[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trelloToken = getTrelloToken();
    if (!trelloToken) {
      navigate("/", { replace: true });
      return;
    }

    apiFetch<TrelloCardWithTime[]>(`/api/boards/${boardId}/cards`, { trelloToken })
      .then(setCards)
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudieron cargar las tarjetas");
      })
      .finally(() => setLoading(false));
  }, [boardId, navigate]);

  return (
    <div className="mx-auto max-w-2xl p-8">
      <Link to="/boards" className="mb-4 inline-block text-sm text-gray-500 underline">
        ← Volver a tableros
      </Link>
      <h1 className="mb-6 text-2xl font-semibold">Tarjetas abiertas</h1>

      {loading && <p className="text-gray-600">Cargando tarjetas...</p>}
      {error && <p className="text-red-600">{error}</p>}
      {!loading && !error && cards.length === 0 && (
        <p className="text-gray-600">Este tablero no tiene tarjetas abiertas.</p>
      )}

      <ul className="flex flex-col gap-3">
        {cards.map((card) => (
          <li key={card.id}>
            <Link
              to={`/boards/${boardId}/cards/${card.id}`}
              className="flex items-center justify-between rounded border p-4 hover:bg-gray-50"
            >
              <span>{card.name}</span>
              <span className="text-sm text-gray-500">{card.accumulatedMinutes} min</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
