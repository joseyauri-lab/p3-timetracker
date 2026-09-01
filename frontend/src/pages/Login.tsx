// TODO (siguiente iteración): al montar, llamar a GET /api/auth/trello/authorize-url
// y redirigir ahí; capturar el token del fragmento #token=... al volver y mandarlo
// a POST /api/auth/trello/session (ver docs/arquitectura-y-requisitos.md §7.1).
export function Login() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6">
      <h1 className="text-3xl font-semibold">TimeTracker + Trello</h1>
      <p className="max-w-sm text-center text-gray-600">
        Conecta tu cuenta de Trello para ver los tableros y empezar a registrar tiempo.
      </p>
      <button className="rounded bg-blue-600 px-6 py-3 text-white hover:bg-blue-500">
        Conectar con Trello
      </button>
    </div>
  );
}
