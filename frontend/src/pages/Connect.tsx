import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Header } from "../components/Header";
import { useI18n } from "../i18n";
import { ApiError, apiFetch, errorText, TOOL_NAMES, type Provider } from "../lib/api";

// Donde la persona ve y cambia la cuenta que tiene abierta.
const ACCOUNT_PAGES: Record<Provider, string> = {
  trello: "https://trello.com",
  jira: "https://id.atlassian.com/manage-profile",
};

// El servidor gratuito se duerme si nadie lo usa, y despertarlo puede tardar cerca de un minuto.
const SLOW_MS = 5_000;
const GIVE_UP_MS = 90_000;
const LEAVE_MS = 20_000; // para que se abra la página del proveedor

// Primera pantalla: con qué aplicación conectarse. Pasa siempre por la página de Trello o de
// Atlassian, aunque haya una sesión abierta en este navegador, para que la persona elija con
// qué cuenta entrar (ver ADR-0012). El flujo es (ver docs/arquitectura-y-requisitos.md §7.1):
// 1) pedimos al backend la URL de autorización
// 2) redirigimos el navegador completo a esa URL (del proveedor, no nuestra app)
// 3) el proveedor nos devuelve a la ruta de vuelta, que procesa AuthCallback.tsx
export function Connect() {
  const { t } = useI18n();
  const signedOut: Provider | undefined = useLocation().state?.signedOut;
  const [opening, setOpening] = useState<Provider | null>(null);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<unknown>(null);

  // Al volver con "Atrás", el navegador puede mostrar esta página tal como quedó al salir: con
  // el botón bloqueado en "Abriendo…".
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setOpening(null);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  useEffect(() => {
    if (!opening) return;
    const timer = setTimeout(setSlow, SLOW_MS, true);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [opening]);

  async function open(provider: Provider) {
    setOpening(provider);
    setError(null);
    try {
      // Valor aleatorio de un solo uso para protegerse de "login CSRF" — ver
      // el comentario en backend/src/routes/auth.routes.ts y ADR-0007.
      // AuthCallback.tsx lo compara contra este mismo valor al volver.
      const state = crypto.randomUUID();
      sessionStorage.setItem("oauthState", state);

      const { url } = await apiFetch<{ url: string }>(
        `/api/auth/${provider}/authorize-url?state=${encodeURIComponent(state)}`,
        { signal: AbortSignal.timeout(GIVE_UP_MS) },
      );
      window.location.href = url;
      // Si la página cambia, esto no llega a ejecutarse.
      await new Promise((resolve) => setTimeout(resolve, LEAVE_MS));
      throw new ApiError("not_opened", TOOL_NAMES[provider]);
    } catch (err) {
      setError(err);
      setOpening(null);
    }
  }

  const tools: [Provider, string][] = [
    ["trello", t.connect.trelloNote],
    ["jira", t.connect.jiraNote],
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-wrap content-center items-center gap-x-18 gap-y-10 px-gutter pt-8 pb-16">
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-4.5">
          <h1 className="text-[clamp(34px,5vw,54px)] leading-[1.08] font-semibold tracking-[-0.02em] text-balance">
            {t.connect.title}
          </h1>
          <p className="max-w-[30em] text-lg text-pretty text-ink-soft">{t.connect.intro}</p>
        </div>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
          {signedOut && (
            <p
              role="status"
              className="rounded-xl bg-primary-tint px-5 py-4 text-pretty text-primary-dark"
            >
              {t.connect.signedOut(TOOL_NAMES[signedOut])}{" "}
              <a
                href={ACCOUNT_PAGES[signedOut]}
                target="_blank"
                rel="noreferrer"
                className="link font-semibold"
              >
                {t.connect.open(TOOL_NAMES[signedOut])}
              </a>
            </p>
          )}
          {tools.map(([provider, note]) => (
            <button
              key={provider}
              type="button"
              onClick={() => open(provider)}
              disabled={opening !== null}
              className="flex w-full items-center justify-between gap-5 rounded-[14px] border border-line-strong bg-surface px-7 py-6.5 text-left hover:border-primary hover:bg-primary-tint"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <span className="font-heading text-[28px] leading-tight font-semibold">
                  {TOOL_NAMES[provider]}
                </span>
                <span className="text-ink-soft">
                  {opening === provider ? t.connect.opening(TOOL_NAMES[provider]) : note}
                </span>
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-7 shrink-0 fill-none stroke-primary stroke-2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          ))}
          {slow && (
            <p role="status" className="text-ink-soft">
              {t.connect.slow}
            </p>
          )}
          {error !== null && (
            <p role="alert" className="text-danger">
              {errorText(t, error)}
            </p>
          )}
          <p className="mt-1 text-sm text-pretty text-ink-soft">{t.connect.signInNote}</p>
          <Link to="/privacy" className="link self-start text-sm text-ink-soft">
            {t.privacy.title}
          </Link>
        </div>
      </main>
    </div>
  );
}
