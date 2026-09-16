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
      setError(err instanceof Error ? err.message : "No se pudo iniciar la conexión con Trello");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center gap-10 p-6 sm:p-8 md:flex-row md:gap-16">
      <div className="flex max-w-md flex-col gap-6">
        <span className="font-mono text-xs uppercase tracking-[0.15em] text-primary">
          TimeTracker · Trello
        </span>
        <h1 className="text-balance font-heading text-3xl font-semibold leading-tight text-ink sm:text-4xl">
          Registra el tiempo de tus tarjetas sin salir de tu flujo de trabajo
        </h1>
        <p className="text-ink-soft">
          Conecta tu cuenta de Trello para ver tus tableros y empezar a registrar tiempo — cada
          sesión queda guardada y auditada directamente en la tarjeta.
        </p>

        <ul className="flex flex-col gap-3 text-sm text-ink">
          <li className="flex items-center gap-3">
            <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
            Cronómetro en vivo, con la pantalla bloqueada mientras corre
          </li>
          <li className="flex items-center gap-3">
            <span className="h-2 w-2 shrink-0 rounded-full bg-secondary" />
            Ajustes manuales con justificación obligatoria
          </li>
          <li className="flex items-center gap-3">
            <span className="h-2 w-2 shrink-0 rounded-full bg-primary-dark" />
            Todo queda registrado como comentario auditable en Trello
          </li>
        </ul>

        <div className="flex flex-col items-start gap-2">
          <button
            onClick={handleConnect}
            disabled={loading}
            className="rounded-lg bg-primary px-6 py-3 font-medium text-white transition-colors hover:bg-primary-dark disabled:opacity-60"
          >
            {loading ? "Redirigiendo a Trello..." : "Conectar con Trello"}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      </div>

      <div className="hidden w-full max-w-xs flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-sm md:flex">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
          Tarjetas abiertas
        </span>

        {/* Mismas clases que las filas reales de Cards.tsx — incluida la
            etiqueta "En curso" tal cual se ve cuando una tarjeta tiene el
            cronómetro corriendo. */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
            <span className="truncate text-sm text-ink">Migrar diseño de la base de datos</span>
            <span className="shrink-0 whitespace-nowrap font-mono text-xs text-ink-soft">02h 15m</span>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-warm bg-warm-tint/50 p-3">
            <span className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-warm-tint px-2 py-0.5 text-xs font-semibold text-warm-dark">
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                En curso
              </span>
              <span className="truncate text-sm text-ink">Documentar API de reportes</span>
            </span>
            <span className="shrink-0 whitespace-nowrap font-mono text-xs text-ink-soft">00h 40m</span>
          </div>
        </div>

        {/* Mismos botones y colores que la pantalla de detalle (CardDetail.tsx)
            en su estado inicial — Contabilizar y Actualizar sí aparecen juntos
            en la app real. */}
        <div className="flex gap-2">
          <span className="flex-1 rounded-lg bg-primary px-3 py-2 text-center text-xs font-medium text-white">
            Contabilizar
          </span>
          <span className="flex-1 rounded-lg border border-secondary bg-secondary-tint px-3 py-2 text-center text-xs font-medium text-secondary-dark">
            Actualizar
          </span>
        </div>
      </div>
    </div>
  );
}
