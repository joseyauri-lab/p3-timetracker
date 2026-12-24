import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Header } from "../components/Header";
import { clearPickedLanguage, pickedLanguage, useI18n } from "../i18n";
import { ApiError, apiFetch, errorText } from "../lib/api";

const cardStyle =
  "flex w-full items-center justify-between gap-5 rounded-[14px] border border-line-strong px-7 py-6.5 text-left";

// Primera pantalla: con qué aplicación conectarse. Quien ya tiene una sesión abierta entra
// directo a sus tableros. Si no, el flujo de Trello es (ver
// docs/arquitectura-y-requisitos.md §7.1):
// 1) pedimos al backend la URL de autorización de Trello
// 2) redirigimos el navegador completo a esa URL (Trello, no nuestra app)
// 3) Trello nos devuelve a /auth/callback con el token en el fragmento de la URL
//    (#token=...) — eso lo procesa AuthCallback.tsx
export function Connect() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function openTrello() {
    setOpening(true);
    setError(null);
    try {
      const signedIn = await apiFetch("/api/auth/session").then(
        () => true,
        (err) => {
          if (err instanceof ApiError && err.code === "session_ended") return false;
          throw err;
        },
      );
      if (signedIn) {
        const language = pickedLanguage();
        if (language) {
          await apiFetch("/api/auth/language", {
            method: "PUT",
            body: JSON.stringify({ language }),
          });
          clearPickedLanguage();
        }
        return void navigate("/boards");
      }

      // Valor aleatorio de un solo uso para protegerse de "login CSRF" — ver
      // el comentario en backend/src/routes/auth.routes.ts y ADR-0007.
      // AuthCallback.tsx lo compara contra este mismo valor al volver de Trello.
      const state = crypto.randomUUID();
      sessionStorage.setItem("trelloOAuthState", state);

      const { url } = await apiFetch<{ url: string }>(
        `/api/auth/trello/authorize-url?state=${encodeURIComponent(state)}`,
      );
      window.location.href = url;
    } catch (err) {
      setError(err);
      setOpening(false);
    }
  }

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
          <button
            type="button"
            onClick={openTrello}
            disabled={opening}
            className={`${cardStyle} bg-surface hover:border-primary hover:bg-primary-tint`}
          >
            <span className="flex min-w-0 flex-col gap-1">
              <span className="font-heading text-[28px] leading-tight font-semibold">Trello</span>
              <span className="text-ink-soft">
                {opening ? t.connect.trelloOpening : t.connect.trelloNote}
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
          <button type="button" disabled className={`${cardStyle} border-dashed`}>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="font-heading text-[28px] leading-tight font-semibold text-ink-soft">
                Jira
              </span>
              <span className="text-ink-soft">{t.connect.jiraNote}</span>
            </span>
            <span className="shrink-0 rounded-full bg-primary-tint px-3 py-1 text-sm font-medium text-primary-dark">
              {t.connect.comingSoon}
            </span>
          </button>
          {error !== null && (
            <p role="alert" className="text-danger">
              {errorText(t, error)}
            </p>
          )}
          <p className="mt-1 text-sm text-pretty text-ink-soft">{t.connect.signInNote}</p>
        </div>
      </main>
    </div>
  );
}
