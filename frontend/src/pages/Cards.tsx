import { Link, useParams } from "react-router-dom";

// TODO (siguiente iteración): reemplazar por GET /api/boards/:boardId/cards.
const PLACEHOLDER_CARDS = [
  { id: "demo-card-1", name: "Tarjeta de ejemplo" },
];

export function Cards() {
  const { boardId } = useParams();

  return (
    <div className="mx-auto max-w-2xl p-8">
      <h1 className="mb-6 text-2xl font-semibold">Tarjetas abiertas</h1>
      <ul className="flex flex-col gap-3">
        {PLACEHOLDER_CARDS.map((card) => (
          <li key={card.id}>
            <Link
              to={`/boards/${boardId}/cards/${card.id}`}
              className="block rounded border p-4 hover:bg-gray-50"
            >
              {card.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
