import { Link } from "react-router-dom";

// TODO (siguiente iteración): reemplazar por GET /api/boards (ver src/lib/api.ts)
// una vez que exista una sesión de Trello real.
const PLACEHOLDER_BOARDS = [
  { id: "demo-1", name: "Tablero de ejemplo" },
];

export function Boards() {
  return (
    <div className="mx-auto max-w-2xl p-8">
      <h1 className="mb-6 text-2xl font-semibold">Tus tableros</h1>
      <ul className="flex flex-col gap-3">
        {PLACEHOLDER_BOARDS.map((board) => (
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
