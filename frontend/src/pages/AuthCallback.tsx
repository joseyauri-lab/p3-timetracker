import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Header } from "../components/Header";
import { clearPickedLanguage, pickedLanguage, useI18n } from "../i18n";
import {
  accountLabel,
  accountOf,
  apiFetch,
  errorText,
  fetchSession,
  TOOL_NAMES,
  type Account,
  type Provider,
} from "../lib/api";

type Problem = "noToken" | "badState" | "noCookie" | { error: unknown };

// El proveedor redirige aquí después de que la persona autoriza la app. Trello trae el token
// en el FRAGMENTO de la URL (/auth/callback#token=abc123...), y Atlassian un código de un
// solo uso en los query params (/auth/jira/callback?code=abc123...).
// Al terminar dice con qué cuenta quedó conectada la persona, y espera a que continúe: el
// proveedor usa la que esté abierta en el navegador, que puede no ser la que espera (ver
// ADR-0012).
export function AuthCallback({ provider }: { provider: Provider }) {
  const { t, setLanguage } = useI18n();
  const navigate = useNavigate();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const tool = TOOL_NAMES[provider];

  // El token sirve una vez. En desarrollo, StrictMode repite el efecto y la segunda vuelta ya
  // no lo encontraría.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.search);
    const token =
      provider === "trello" ? window.location.hash.match(/token=([^&]+)/)?.[1] : params.get("code");
    if (!token) return setProblem("noToken");

    // Verifica el "state" contra el que guardamos antes de salir
    // (ver Connect.tsx y el comentario en auth.routes.ts) — si no coincide, no
    // seguimos aunque el proveedor lo haya entregado igual.
    const expectedState = sessionStorage.getItem("oauthState");
    sessionStorage.removeItem("oauthState"); // de un solo uso, se borre o no coincida
    if (!expectedState || params.get("state") !== expectedState) return setProblem("badState");

    // Quita el token o el código de la barra de direcciones y del historial.
    window.history.replaceState(null, "", window.location.pathname);

    // El idioma va solo si la persona lo eligió aquí: si no, vale el de su perfil.
    const body = JSON.stringify({ token, language: pickedLanguage() ?? undefined });
    apiFetch(`/api/auth/${provider}/session`, { method: "POST", body })
      // Comprueba que el navegador guardó la cookie: si no, la siguiente pantalla
      // volvería al inicio sin explicar por qué.
      .then(fetchSession)
      .then((saved) => {
        if (!saved) return setProblem("noCookie");
        clearPickedLanguage();
        setLanguage(saved.language);
        setAccount(accountOf(saved));
      })
      .catch((error) => setProblem({ error }));
  }, [provider, setLanguage]);

  async function chooseOther() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      navigate("/", { replace: true, state: { signedOut: provider } });
    } catch (error) {
      setAccount(null);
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
              {typeof problem === "string"
                ? t.callback[problem](tool)
                : errorText(t, problem.error)}
            </p>
            <Link to="/" className="link text-primary-dark">
              {t.callback.back}
            </Link>
          </>
        ) : account ? (
          <>
            <p className="text-ink-soft">{t.callback.connectedAs(tool)}</p>
            <h1 className="page-title max-w-full break-words">{account.displayName}</h1>
            <p className="text-lg break-all">{accountLabel(account)}</p>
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
          <p className="text-ink-soft">{t.callback.connecting(tool)}</p>
        )}
      </main>
    </div>
  );
}
