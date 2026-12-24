import type { Language } from "../i18n";
import type { Messages } from "../i18n/en";

export type ErrorCode = keyof Messages["errors"];

// El servidor manda un código, no una frase: la pantalla lo traduce con errorText().
export class ApiError extends Error {
  code: string;
  tool: string;

  constructor(code: string, tool = "Trello") {
    super(code);
    this.code = code;
    this.tool = tool;
  }
}

export function errorText(t: Messages, err: unknown): string {
  if (!(err instanceof ApiError)) return t.errors.internal();
  const text = Object.hasOwn(t.errors, err.code)
    ? t.errors[err.code as ErrorCode]
    : t.errors.internal;
  return text(err.tool);
}

// Envoltorio mínimo sobre fetch. La API está en el mismo dominio que la página (ver
// vite.config.ts y docs/despliegue.md §4), así que el navegador manda solo la cookie de
// sesión.
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  }).catch(() => {
    throw new ApiError("network");
  });

  // La sesión terminó: no hay nada que reintentar, se vuelve al inicio para entrar de
  // nuevo. Las rutas de /api/auth muestran su propio error.
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    window.location.assign("/");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.code ?? "internal", body.tool);
  }

  return res.json() as Promise<T>;
}

export interface Session {
  displayName: string;
  language: Language;
  accounts: { provider: string; username: string }[];
}

// La sesión abierta en este navegador, o null si no hay ninguna.
export function fetchSession(): Promise<Session | null> {
  return apiFetch<Session>("/api/auth/session").catch((err) => {
    if (err instanceof ApiError && err.code === "session_ended") return null;
    throw err;
  });
}

export const trelloUsername = (session: Session) =>
  session.accounts.find(({ provider }) => provider === "trello")?.username;

export interface Person {
  name: string;
  isMe: boolean;
}

export interface ActiveTimer {
  entryId: number;
  startedAt: string;
  cardId: number;
  cardName: string;
  boardId: number;
}
