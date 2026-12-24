import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Header } from "../components/Header";
import { clearPickedLanguage, pickedLanguage, useI18n } from "../i18n";
import { apiFetch, errorText, fetchSession, trelloUsername, type Session } from "../lib/api";

type Problem = "noToken" | "badState" | "noCookie" | { error: unknown };

// Trello redirige aquí después de que el usuario autoriza la app, con el
// token en el FRAGMENTO de la URL (después del #), no en query params —
// por eso se lee con window.location.hash y no con useSearchParams.
// Al terminar dice con qué cuenta quedó conectada la persona, y espera a que continúe: Trello
// usa la que esté abierta en el navegador, que puede no ser la que espera (ver ADR-0012).
// Ejemplo real: http://localhost:5173/auth/callback#token=abc123...
export function AuthCallback() {
  const { t, setLanguage } = useI18n();
  const navigate = useNavigate();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [session, setSession] = useState<Session | null>(null);

  // El token sirve una vez. En desarrollo, StrictMode repite el efecto y la segunda vuelta ya
  // no lo encontraría.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;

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
      .then(fetchSession)
      .then((saved) => {
        if (!saved) return setProblem("noCookie");
        clearPickedLanguage();
        setLanguage(saved.language);
        setSession(saved);
      })
      .catch((error) => setProblem({ error }));
  }, [setLanguage]);

  async function chooseOther() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      navigate("/", { replace: true, state: "signedOut" });
    } catch (error) {
      setSession(null);
      setProblem({ error });
    }
  }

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
        ) : session ? (
          <>
            <p className="text-ink-soft">{t.callback.connectedAs}</p>
            <h1 className="page-title max-w-full break-words">{session.displayName}</h1>
            <p className="text-lg break-all">@{trelloUsername(session)}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <Link
                to="/boards"
                replace
                className="flex min-h-13 items-center rounded-[10px] bg-primary px-6 font-semibold text-white hover:bg-primary-dark"
              >
                {t.callback.continue}
              </Link>
              <button type="button" onClick={chooseOther} className="link min-h-13 px-3">
                {t.callback.otherAccount}
              </button>
            </div>
          </>
        ) : (
          <p className="text-ink-soft">{t.callback.connecting}</p>
        )}
      </main>
    </div>
  );
}
