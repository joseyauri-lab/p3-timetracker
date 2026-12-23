import { clearSession } from "./session";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

// Envoltorio mínimo sobre fetch — TODO (siguiente iteración): reemplazar el
// header x-trello-token por una sesión real una vez que exista login persistente.
export async function apiFetch<T>(
  path: string,
  options: RequestInit & { trelloToken?: string } = {},
): Promise<T> {
  const { trelloToken, headers, ...rest } = options;

  const res = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...(trelloToken ? { "x-trello-token": trelloToken } : {}),
      ...headers,
    },
  });

  // El backend no reconoce el token (venció o se revocó): no hay nada que
  // reintentar, se vuelve al inicio para conectar con Trello de nuevo.
  if (res.status === 401 && trelloToken) {
    clearSession();
    window.location.assign("/");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error ?? `Error ${res.status}`);
  }

  return res.json() as Promise<T>;
}
