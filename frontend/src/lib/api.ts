// Envoltorio mínimo sobre fetch. La API está en el mismo dominio que la página (ver
// vite.config.ts y docs/despliegue.md §4), así que el navegador manda solo la cookie de
// sesión.
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });

  // La sesión terminó: no hay nada que reintentar, se vuelve al inicio para entrar de
  // nuevo. Las rutas de /api/auth muestran su propio error.
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    window.location.assign("/");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error ?? `Error ${res.status}`);
  }

  return res.json() as Promise<T>;
}
