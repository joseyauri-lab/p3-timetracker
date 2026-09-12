import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { getTrelloToken } from "../lib/session";
import { formatMinutes } from "../lib/format";

interface TrelloList {
  id: string;
  name: string;
}

interface ActiveTimerInfo {
  entryId: number;
  startedAt: string;
}

interface TrelloCardWithTime {
  id: string;
  name: string;
  idList: string;
  closed: boolean;
  accumulatedMinutes: number;
  activeTimer: ActiveTimerInfo | null;
}

interface CardsResponse {
  lists: TrelloList[];
  cards: TrelloCardWithTime[];
}

const SIN_COLUMNA = "Sin columna";
const collator = new Intl.Collator("es", { sensitivity: "base" });

// Agrupa las tarjetas por columna (lista) del tablero, respetando el orden
// real de columnas de Trello (izquierda a derecha), y ordena alfabéticamente
// las tarjetas dentro de cada columna.
function groupByList(lists: TrelloList[], cards: TrelloCardWithTime[]): [string, TrelloCardWithTime[]][] {
  const nameById = new Map(lists.map((list) => [list.id, list.name]));
  const groups = new Map<string, TrelloCardWithTime[]>();

  // Primero las columnas reales, en su orden — así una columna vacía también
  // se ve en la pantalla, no solo las que tienen tarjetas.
  for (const list of lists) {
    groups.set(list.name, []);
  }

  for (const card of cards) {
    const key = nameById.get(card.idList) ?? SIN_COLUMNA;
    const list = groups.get(key) ?? [];
    list.push(card);
    groups.set(key, list);
  }

  for (const list of groups.values()) {
    list.sort((a, b) => collator.compare(a.name, b.name));
  }

  return [...groups.entries()];
}

export function Cards() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const [lists, setLists] = useState<TrelloList[]>([]);
  const [cards, setCards] = useState<TrelloCardWithTime[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trelloToken = getTrelloToken();
    if (!trelloToken) {
      navigate("/", { replace: true });
      return;
    }

    apiFetch<CardsResponse>(`/api/boards/${boardId}/cards`, { trelloToken })
      .then((data) => {
        setLists(data.lists);
        setCards(data.cards);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudieron cargar las tarjetas");
      })
      .finally(() => setLoading(false));
  }, [boardId, navigate]);

  const groups = groupByList(lists, cards);

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-8">
      <Link to="/boards" className="mb-4 inline-block text-sm text-ink-soft underline hover:text-ink">
        ← Volver a tableros
      </Link>
      <h1 className="mb-6 font-heading text-2xl font-semibold">Tarjetas abiertas</h1>

      {loading && <p className="text-ink-soft">Cargando tarjetas...</p>}
      {error && <p className="text-red-600">{error}</p>}
      {!loading && !error && cards.length === 0 && (
        <p className="text-ink-soft">Este tablero no tiene tarjetas abiertas.</p>
      )}

      <div className="flex flex-col gap-8">
        {groups.map(([listName, listCards]) =>
          listCards.length === 0 ? null : (
            <section key={listName}>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                {listName}
              </h2>
              <ul className="flex flex-col gap-3">
                {listCards.map((card) => (
                  <li key={card.id}>
                    <Link
                      to={`/boards/${boardId}/cards/${card.id}`}
                      className={`flex flex-col gap-1 rounded-lg border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
                        card.activeTimer
                          ? "border-warm bg-warm-tint/50 hover:border-warm-dark"
                          : "border-border bg-surface hover:border-primary hover:bg-primary-tint"
                      }`}
                    >
                      <span className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-1">
                        {card.activeTimer && (
                          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-warm-tint px-2 py-0.5 text-xs font-semibold text-warm-dark">
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            En curso
                          </span>
                        )}
                        <span className="break-words">{card.name}</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap font-mono text-sm text-ink-soft">
                        {formatMinutes(card.accumulatedMinutes)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ),
        )}
      </div>
    </div>
  );
}
