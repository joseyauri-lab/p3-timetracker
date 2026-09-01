import { useState } from "react";
import { apiFetch } from "../lib/api";

// Flujo de login simple de Trello (ver docs/arquitectura-y-requisitos.md §7.1):
// 1) pedimos al backend la URL de autorización de Trello
// 2) redirigimos el navegador completo a esa URL (Trello, no nuestra app)
// 3) Trello nos devuelve al frontend en /auth/callback con el token en el
//    fragmento de la URL (#token=...) — eso lo procesa AuthCallback.tsx
export function Login() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConnect() {
    setLoading(true);
    setError(null);
    try {
      const { url } = await apiFetch<{ url: string }>("/api/auth/trello/authorize-url");
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar la conexión con Trello");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6">
      <h1 className="text-3xl font-semibold">TimeTracker + Trello</h1>
      <p className="max-w-sm text-center text-gray-600">
        Conecta tu cuenta de Trello para ver los tableros y empezar a registrar tiempo.
      </p>
      <button
        onClick={handleConnect}
        disabled={loading}
        className="rounded bg-blue-600 px-6 py-3 text-white hover:bg-blue-500 disabled:opacity-60"
      >
        {loading ? "Redirigiendo a Trello..." : "Conectar con Trello"}
      </button>
      {error && <p className="max-w-sm text-center text-sm text-red-600">{error}</p>}
    </div>
  );
}
