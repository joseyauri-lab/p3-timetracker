import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Header } from "../components/Header";
import { clearPickedLanguage, pickedLanguage, useI18n } from "../i18n";
import { apiFetch, errorText } from "../lib/api";

type Problem = "noToken" | "badState" | "noCookie" | { error: unknown };

// Trello redirige aquí después de que el usuario autoriza la app, con el
// token en el FRAGMENTO de la URL (después del #), no en query params —
// por eso se lee con window.location.hash y no con useSearchParams.
// Ejemplo real: http://localhost:5173/auth/callback#token=abc123...
export function AuthCallback() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    const token = window.location.hash.match(/token=([^&]+)/)?.[1]; // "#token=abc123..."
    if (!token) return setProblem("noToken");

    // Verifica el "state" contra el que guardamos antes de salir a Trello
    // (ver Connect.tsx y el comentario en auth.routes.ts) — si no coincide, no
    // seguimos con este token aunque Trello lo haya entregado igual.
    const expectedState = sessionStorage.getItem("trelloOAuthState");
    sessionStorage.removeItem("trelloOAuthState"); // de un solo uso, se borre o no coincida
    const returnedState = new URLSearchParams(window.location.search).get("state");
    if (!expectedState || returnedState !== expectedState) return setProblem("badState");

    // Quita el token de la barra de direcciones y del historial.
    window.history.replaceState(null, "", window.location.pathname);

    // El idioma va solo si la persona lo eligió aquí: si no, vale el de su perfil.
    const body = JSON.stringify({ token, language: pickedLanguage() ?? undefined });
    apiFetch("/api/auth/trello/session", { method: "POST", body })
      // Comprueba que el navegador guardó la cookie: si no, la siguiente pantalla
      // volvería al inicio sin explicar por qué.
      .then(() =>
        apiFetch("/api/auth/session").then(
          () => {
            clearPickedLanguage();
            navigate("/boards", { replace: true });
          },
          () => setProblem("noCookie"),
        ),
      )
      .catch((error) => setProblem({ error }));
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-gutter pb-16 text-center">
        {problem ? (
          <>
            <p role="alert" className="max-w-sm text-danger">
              {typeof problem === "string" ? t.callback[problem] : errorText(t, problem.error)}
            </p>
            <Link to="/" className="link text-primary-dark">
              {t.callback.back}
            </Link>
          </>
        ) : (
          <p className="text-ink-soft">{t.callback.connecting}</p>
        )}
      </main>
    </div>
  );
}
