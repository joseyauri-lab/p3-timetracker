import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useI18n, type Language } from "../i18n";
import {
  accountLabel,
  accountOf,
  apiFetch,
  errorText,
  fetchSession,
  TOOL_NAMES,
  type Account,
  type ActiveTimer,
} from "../lib/api";
import { formatMinutes } from "../lib/format";
import { WorkspaceContext, type Notice } from "../lib/workspace";
import { Header } from "./Header";
import { TimerStrip } from "./TimerStrip";

const taskPath = (timer: ActiveTimer) => `/boards/${timer.boardId}/cards/${timer.cardId}`;

// Marco de todas las pantallas con sesión: encabezado, barra de cronómetros en curso y
// avisos.
export function SignedIn() {
  const { t, setLanguage } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [timers, setTimers] = useState<ActiveTimer[] | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [sessionError, setSessionError] = useState<unknown>(null);
  const [stoppingId, setStoppingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<(Notice & { path: string }) | null>(null);

  // Cada carga lleva un número: si mientras viajaba se inició o detuvo un cronómetro, su
  // respuesta ya es vieja y se descarta.
  const version = useRef(0);
  const refreshTimers = useCallback(async () => {
    const mine = ++version.current;
    const next = await apiFetch<ActiveTimer[]>("/api/timer/active");
    if (mine === version.current) setTimers(next);
  }, []);

  // Al cambiar de pantalla y al volver a la pestaña: el cronómetro pudo iniciarse o
  // detenerse en otra.
  useEffect(() => {
    // Sin la lista no se sabe si la tarea abierta tiene un cronómetro. Si la primera carga
    // falla se sigue sin ella, y la propia pantalla muestra el error del servidor.
    const load = () => void refreshTimers().catch(() => setTimers((current) => current ?? []));
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [pathname, refreshTimers]);

  // El idioma del perfil manda sobre el que recuerde este navegador, salvo que la persona
  // elija otro mientras llega la respuesta.
  const picked = useRef(false);
  useEffect(() => {
    let shown: number | undefined;
    const load = () =>
      fetchSession()
        .then((session) => {
          if (!session) return; // la carga de cronómetros ya lleva al inicio
          // En otra pestaña se entró con otra cuenta: esta mostraría los datos de la
          // anterior, pero registraría el tiempo a nombre de la nueva.
          if (shown && shown !== session.userId) return window.location.assign("/boards");
          shown = session.userId;
          setAccount(accountOf(session));
          setSessionError(null);
          if (!picked.current) setLanguage(session.language);
        })
        .catch(setSessionError);
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [setLanguage]);

  function notify(next: Notice, path = pathname) {
    setNotice({ ...next, path });
  }

  function saveLanguage(language: Language) {
    picked.current = true;
    apiFetch("/api/auth/language", { method: "PUT", body: JSON.stringify({ language }) }).catch(
      (error) => notify({ kind: "error", error }),
    );
  }

  async function startTimer(cardId: number) {
    await apiFetch("/api/timer/start", { method: "POST", body: JSON.stringify({ cardId }) });
    setNotice(null);
    await refreshTimers();
  }

  async function stopTimer(timer: ActiveTimer) {
    setStoppingId(timer.entryId);
    try {
      const { durationMinutes, expired } = await apiFetch<{
        durationMinutes: number;
        expired: boolean;
      }>("/api/timer/stop", { method: "POST", body: JSON.stringify({ entryId: timer.entryId }) });
      version.current++;
      setTimers((current) => current?.filter(({ entryId }) => entryId !== timer.entryId) ?? null);
      notify(
        expired ? { kind: "expired" } : { kind: "saved", minutes: durationMinutes },
        taskPath(timer),
      );
      navigate(taskPath(timer));
    } catch (error) {
      // El cronómetro sigue abierto en el servidor y se puede volver a intentar.
      notify({ kind: "error", error });
    } finally {
      setStoppingId(null);
    }
  }

  async function signOut() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      navigate("/", { replace: true, state: { signedOut: account?.provider } });
    } catch {
      // Ir al inicio daría a entender que la sesión se cerró, y sigue abierta.
      window.scrollTo(0, 0);
      setNotice({ kind: "error", error: "signOut", path: pathname });
    }
  }

  const timing = timers?.some((timer) => taskPath(timer) === pathname) ?? false;
  const shown = notice?.path === pathname ? notice : null;
  const linkStyle = "flex min-h-11 items-center gap-2 px-1 text-sm";

  return (
    <div className={`flex min-h-screen flex-col ${timing ? "bg-ink text-white" : ""}`}>
      <Header
        dark={timing}
        onLanguage={saveLanguage}
        tool={
          <Link to="/" className={linkStyle}>
            {account && (
              <>
                <strong className="font-semibold">{TOOL_NAMES[account.provider]}</strong>
                <span className="break-all">{accountLabel(account)}</span>
              </>
            )}
            <span className="link">{t.header.change}</span>
          </Link>
        }
      >
        <Link to="/reports" className={`${linkStyle} link`}>
          {t.header.reports}
        </Link>
        <button type="button" onClick={signOut} className={`${linkStyle} link`}>
          {t.header.signOut}
        </button>
      </Header>

      {!timing && timers && (
        <TimerStrip timers={timers} pathOf={taskPath} onStop={stopTimer} stoppingId={stoppingId} />
      )}
      {shown && <NoticeBar notice={shown} />}

      {timers && account ? (
        <WorkspaceContext
          value={{ provider: account.provider, timers, startTimer, stopTimer, stoppingId, notify }}
        >
          <Outlet />
        </WorkspaceContext>
      ) : !account && sessionError ? (
        <p role="alert" className="px-gutter py-8 text-danger">
          {errorText(t, sessionError)}
        </p>
      ) : (
        <p className="px-gutter py-8 text-ink-soft">{t.loading}</p>
      )}
    </div>
  );
}

function NoticeBar({ notice }: { notice: Notice }) {
  const { t } = useI18n();
  const style = "px-gutter py-3 font-medium";
  switch (notice.kind) {
    case "saved":
      return (
        <p role="status" className={`${style} bg-secondary-tint text-secondary-deep`}>
          {t.timer.saved(formatMinutes(notice.minutes))}
        </p>
      );
    case "corrected":
      return (
        <p role="status" className={`${style} bg-secondary-tint text-secondary-deep`}>
          {t.timer.corrected(formatMinutes(notice.minutes))}
        </p>
      );
    case "expired":
      return (
        <p role="status" className={`${style} bg-warm-tint text-warm-deep`}>
          {t.timer.expired}
        </p>
      );
    case "error":
      return (
        <p role="alert" className={`${style} bg-danger-tint text-danger`}>
          {notice.error === "signOut" ? t.header.signOutFailed : errorText(t, notice.error)}
        </p>
      );
  }
}
