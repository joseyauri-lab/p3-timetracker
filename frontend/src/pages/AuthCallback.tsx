import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../lib/api";

// Trello redirige aquí después de que el usuario autoriza la app, con el
// token en el FRAGMENTO de la URL (después del #), no en query params —
// por eso se lee con window.location.hash y no con useSearchParams.
// Ejemplo real: http://localhost:5173/auth/callback#token=abc123...
export function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash; // "#token=abc123..."
    const match = hash.match(/token=([^&]+)/);
    const token = match?.[1];

    if (!token) {
      setError("Trello no devolvió un token. Intenta conectar de nuevo.");
      return;
    }

    // Verifica el "state" contra el que guardamos antes de salir a Trello
    // (ver Login.tsx y el comentario en auth.routes.ts) — si no coincide, no
    // seguimos con este token aunque Trello lo haya entregado igual.
    const expectedState = sessionStorage.getItem("trelloOAuthState");
    sessionStorage.removeItem("trelloOAuthState"); // de un solo uso, se borre o no coincida
    const returnedState = new URLSearchParams(window.location.search).get("state");
    if (!expectedState || returnedState !== expectedState) {
      setError("No se pudo verificar el origen de la conexión con Trello. Intenta conectar de nuevo.");
      return;
    }

    // Quita el token de la barra de direcciones y del historial.
    window.history.replaceState(null, "", window.location.pathname);

    apiFetch("/api/auth/trello/session", { method: "POST", body: JSON.stringify({ token }) })
      // Comprueba que el navegador guardó la cookie: si no, la siguiente pantalla
      // volvería al inicio sin explicar por qué.
      .then(() =>
        apiFetch("/api/auth/session").catch(() => {
          throw new Error("Tu navegador no guardó la sesión. Revisa que permita cookies e intenta de nuevo.");
        }),
      )
      .then(() => navigate("/boards", { replace: true }))
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo completar el login");
      });
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      {error ? (
        <>
          <p className="max-w-sm text-center text-red-600">{error}</p>
          <a href="/" className="text-primary underline hover:text-primary-dark">
            Volver al inicio
          </a>
        </>
      ) : (
        <p className="text-ink-soft">Conectando con Trello...</p>
      )}
    </div>
  );
}
