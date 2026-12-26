import type { Messages } from "./en";

export const es: Messages = {
  loading: "Cargando…",
  header: {
    language: "Idioma",
    change: "Cambiar",
    signOut: "Cerrar sesión",
    signOutFailed: "No se pudo cerrar la sesión. Intenta de nuevo.",
  },
  connect: {
    title: "¿Dónde llevas tus tareas?",
    intro: "Conecta Trello o Jira y registra tu tiempo en los tableros que ya usas.",
    trelloNote: "El tiempo se agrega como comentario en la tarjeta",
    signedOut: (tool) =>
      `Cerraste la sesión. ${tool} puede seguir abierto en este navegador: para usar otra cuenta, abre ${tool}, cambia de cuenta desde el menú de tu foto y vuelve aquí.`,
    open: (tool) => `Abrir ${tool}`,
    opening: (tool) => `Abriendo ${tool}…`,
    jiraNote: "El tiempo se agrega al registro de trabajo de la tarea",
    signInNote:
      "Inicias sesión en la página de Trello o de Atlassian, con la cuenta que esté abierta ahí. Para usar otra, cambia primero de cuenta en esa página. Solo ves los tableros que tu cuenta puede abrir.",
  },
  callback: {
    connecting: (tool) => `Conectando con ${tool}…`,
    connectedAs: (tool) => `${tool} conectó esta cuenta:`,
    continue: "Ir a mis tableros",
    otherAccount: "Usar otra cuenta",
    noToken: (tool) => `${tool} no completó la conexión. Intenta conectarte de nuevo.`,
    badState: (tool) =>
      `No pudimos comprobar que esta conexión viene de ${tool}. Intenta conectarte de nuevo.`,
    noCookie: () =>
      "Tu navegador no guardó la sesión. Revisa que permita cookies e intenta de nuevo.",
    back: "Volver al inicio",
  },
  boards: {
    title: "Tus tableros",
    intro: (tool) => `Todo lo que tu cuenta de ${tool} puede abrir.`,
    personal: "Tableros personales",
    empty: (tool) => `No encontramos tableros abiertos en tu cuenta de ${tool}.`,
    timerOn: "Cronómetro en curso",
  },
  board: {
    back: "Todos los tableros",
    show: "Mostrar",
    all: "Todas las tareas",
    mine: "Asignadas a mí",
    none: "No hay tareas aquí",
    noColumn: "Sin columna",
  },
  task: {
    backTo: (board) => `Volver a ${board}`,
    you: "Tú",
    unassigned: "Sin asignar",
    othersTiming: (count) =>
      count === 1
        ? "Otra persona tiene el cronómetro en esta tarea"
        : `Otras ${count} personas tienen el cronómetro en esta tarea`,
    yourTime: "Tu tiempo en esta tarea",
    everyone: (time) => `Todo el equipo: ${time}`,
    start: "Iniciar cronómetro",
    correct: "Corregir mi tiempo",
    savedWhere: {
      trello: "El tiempo guardado también aparece como comentario en la tarjeta de Trello.",
      jira: "El tiempo guardado también aparece en el registro de trabajo de Jira.",
    },
  },
  correction: {
    newTotal: "Tu total correcto",
    hours: "horas",
    minutes: "minutos",
    replaces: "Este total reemplaza al tuyo. No se suma, y no cambia el tiempo de otras personas.",
    reason: "Motivo (obligatorio)",
    save: "Guardar corrección",
    cancel: "Cancelar",
  },
  history: {
    title: "Tu historial de tiempo",
    empty: "Todavía no has registrado tiempo aquí.",
    timer: "Cronómetro",
    correction: "Corrección",
    expired: "Cerrado a las 12 horas, sin sumar tiempo",
    notSynced: {
      trello: "El comentario no llegó a Trello",
      jira: "Pendiente de Jira. Lo enviaremos de nuevo cuando abras esta tarea.",
    },
  },
  timer: {
    stop: "Detener y guardar",
    stopping: "Guardando…",
    keep: "Volver y dejar el cronómetro en marcha",
    closeTab:
      "Puedes cerrar esta pestaña. El cronómetro sigue en marcha hasta 12 horas; después se cierra sin sumar tiempo.",
    saved: (time) => `${time} guardados`,
    corrected: (time) => `Tu total ahora es ${time}`,
    expired:
      "El cronómetro llevaba más de 12 horas en marcha y se cerró sin sumar tiempo. Si trabajaste ese tiempo, agrégalo con «Corregir mi tiempo».",
  },
  errors: {
    network: () => "No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.",
    bad_request: () => "Algo salió mal. Recarga la página e intenta de nuevo.",
    session_ended: () => "Tu sesión terminó. Vuelve a conectarte.",
    reconnect: (tool) => `Tu conexión con ${tool} venció o la quitaste. Vuelve a conectarte.`,
    not_connected: (tool) => `Tu cuenta de ${tool} no está conectada.`,
    not_configured: (tool) => `La conexión con ${tool} todavía no está lista. Intenta más tarde.`,
    no_site: () =>
      "Tu cuenta de Atlassian no tiene ningún sitio de Jira. Conéctate con la cuenta que usas en Jira.",
    access_denied: (tool) => `${tool} no te permite abrir este tablero o tarjeta.`,
    provider_down: (tool) =>
      `${tool} no está disponible en este momento. Intenta de nuevo en unos minutos.`,
    too_many_requests: () => "Demasiadas solicitudes. Intenta de nuevo en unos minutos.",
    too_many_sign_ins: () => "Demasiados intentos de conexión. Intenta de nuevo en unos minutos.",
    board_not_found: () => "No encontramos este tablero. Ábrelo de nuevo desde tus tableros.",
    task_not_found: () => "No encontramos esta tarea. Ábrela de nuevo desde tus tableros.",
    not_a_member: () => "No eres miembro de este tablero.",
    not_your_timer: () => "Solo quien inició un cronómetro puede detenerlo.",
    invalid_time: () => "Escribe las horas y los minutos en números enteros, desde 0.",
    reason_required: () => "Escribe un motivo para guardar la corrección.",
    internal: () => "Algo falló de nuestro lado. Intenta de nuevo en unos minutos.",
  },
};
