import { createContext, useContext, useEffect, useState } from "react";
import type { ActiveTimer, Provider } from "./api";

// Lo que comparten las pantallas con sesión: los cronómetros en curso de la persona y el
// aviso que queda después de guardar.
export interface Workspace {
  provider: Provider; // aplicación conectada
  timers: ActiveTimer[];
  startTimer: (cardId: number) => Promise<void>;
  stopTimer: (timer: ActiveTimer) => Promise<void>;
  stoppingId: number | null;
  notify: (notice: Notice) => void;
}

export type Notice =
  | { kind: "saved"; minutes: number }
  | { kind: "corrected"; minutes: number }
  | { kind: "expired" }
  | { kind: "error"; error: unknown };

export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace solo se usa dentro de SignedIn");
  return workspace;
}

// La hora actual, actualizada cada segundo mientras haga falta.
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}
