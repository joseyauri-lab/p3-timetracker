// Almacenamiento mínimo de la sesión en el navegador (localStorage).
// TODO (siguiente iteración): esto guarda el token de Trello en texto plano en
// el navegador del usuario — aceptable para este scaffold de un solo usuario,
// pero ver docs/arquitectura-y-requisitos.md §8 para el plan de mejora.
const TOKEN_KEY = "p3tt_trello_token";
const USERNAME_KEY = "p3tt_trello_username";
const USER_ID_KEY = "p3tt_user_id";

export function getTrelloToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUserId(): number | null {
  const raw = localStorage.getItem(USER_ID_KEY);
  return raw ? Number(raw) : null;
}

export function setSession(token: string, username: string, userId: number): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USERNAME_KEY, username);
  localStorage.setItem(USER_ID_KEY, String(userId));
}

export function getUsername(): string | null {
  return localStorage.getItem(USERNAME_KEY);
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USERNAME_KEY);
  localStorage.removeItem(USER_ID_KEY);
}
