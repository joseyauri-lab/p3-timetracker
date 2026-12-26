import type { Messages } from "./en";

export const es: Messages = {
  loading: "Cargando…",
  header: {
    reports: "Reportes",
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
    slow: "El servidor se está despertando. Puede tardar cerca de un minuto.",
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
  privacy: {
    title: "Privacidad",
    intro: "P3-TimeTracker guarda solo lo necesario para registrar tu tiempo:",
    items: {
      trello: "Trello: el identificador de tu cuenta, tu nombre y tu usuario.",
      jira: "Jira: solo el identificador de tu cuenta. Tu nombre y tu correo se le piden a Jira cada vez que se muestran.",
      access: "El acceso que Trello o Atlassian le dan a la aplicación, cifrado.",
      time: "Los nombres de los tableros y las tareas que abres, tus cronómetros, tus correcciones y sus motivos.",
      report:
        "Si tu compañía usa los reportes semanales: el nombre que aparece en el tuyo y el nombre oficial de cada proyecto. Los reportes se guardan en el Google Drive de la compañía.",
      session: "Tu idioma y tus sesiones abiertas.",
    },
    use: "La aplicación usa estos datos solo para mostrar tus tableros y registrar tu tiempo en Trello o Jira. No se venden y no hay publicidad. Se guardan en Supabase y la aplicación funciona en Render.",
    seen: "Quien puede abrir una tarea también ve su tiempo total. Los registros enviados a Trello o Jira siguen los permisos de allá.",
    remove:
      "Puedes quitarle el acceso a la aplicación cuando quieras desde tu cuenta de Trello o de Atlassian. Para que se borren tus datos, pídeselo a quien te dio acceso a la aplicación.",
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
    date: "Día en que trabajaste",
    dateHint: "Los reportes semanales cuentan el cambio en este día.",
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
  reports: {
    title: "Reporte semanal",
    intro: "Horas reales, de lunes a domingo, hora de Vancouver.",
    settings: "Personas y proyectos",
    notEnabled:
      "Tu cuenta todavía no está habilitada para los reportes. Pídeselo a quien los administra.",
    code: (code) => `Código de tu cuenta: ${code}`,
    noPeople: "Todavía no hay personas. Agrega la primera en «Personas y proyectos».",
    noWeeks: "Todavía no hay semanas para generar.",
    person: "Persona",
    week: "Semana",
    weekName: (week) => `Semana ${week}`,
    hours: "horas",
    activeDays: "días con actividad",
    projects: "proyectos",
    byProject: "Resumen por proyecto",
    byDay: "Detalle por día",
    empty: "No hay tiempo registrado esta semana.",
    openTimers: "Estos cronómetros siguen en marcha y no se incluyen:",
    unassigned:
      "Estos tableros tienen tiempo pero no nombre oficial. Lo asigna quien administra los reportes:",
    negative: "Estos días quedan por debajo de cero. Arregla las correcciones que lo causan:",
    notes: "Información adicional de la semana",
    notesHint: "Sale en el PDF, que va en inglés. Si queda vacío, dice «None».",
    download: "Descargar PDF",
    publish: "Generar y actualizar",
    confirm: (name) =>
      `Se actualiza la hoja de horas de ${name} y se guarda el PDF en Google Drive. Si la semana ya estaba, se reemplaza.`,
    confirmYes: "Sí, generar",
    working: "Generando…",
    notReady: "Google Drive todavía no está conectado. Puedes descargar el PDF.",
    done: "La hoja está al día y el PDF quedó guardado.",
    partial:
      "La hoja está al día, pero no se pudo guardar el PDF. Genera de nuevo para completarlo.",
    openSheet: "Abrir la hoja",
    openPdf: "Abrir el PDF",
  },
  reportSettings: {
    back: "Reporte semanal",
    people: "Personas",
    peopleHint:
      "Sus archivos empiezan con el nombre corto. Si lo cambias, cambia también el nombre de sus archivos en Drive.",
    fileName: "Nombre corto para los archivos",
    fullName: "Nombre completo en el reporte",
    add: "Agregar persona",
    save: "Guardar",
    saved: "Guardado",
    accounts: "Cuentas",
    accountsHint:
      "Elige de quién son las horas de cada cuenta. Quien usa Trello y Jira tiene dos cuentas: asígnale las dos.",
    nobody: "Fuera de los reportes",
    projects: "Proyectos",
    projectsHint:
      "Tableros y épicas de Jira con tiempo registrado. Escribe el nombre oficial igual que en la hoja de horas.",
    noProjects: "Las personas de arriba todavía no tienen tiempo registrado.",
    noEpic: "Tareas sin épica",
    officialName: "Nombre oficial",
    include: "En los reportes",
    pending: "Sin asignar",
  },
  errors: {
    network: () => "No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.",
    bad_request: () => "Algo salió mal. Recarga la página e intenta de nuevo.",
    session_ended: () => "Tu sesión terminó. Vuelve a conectarte.",
    reconnect: (tool) => `Tu conexión con ${tool} venció o la quitaste. Vuelve a conectarte.`,
    not_connected: (tool) => `Tu cuenta de ${tool} no está conectada.`,
    not_configured: (tool) => `La conexión con ${tool} todavía no está lista. Intenta más tarde.`,
    not_opened: (tool) => `No pudimos abrir ${tool}. Revisa tu conexión e intenta de nuevo.`,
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
    invalid_work_date: () => "Elige el día en que trabajaste, hasta hoy.",
    report_not_enabled: () => "No puedes generar el reporte de esta persona.",
    report_admin_only: () => "Solo quien administra los reportes puede cambiar esto.",
    report_week_unavailable: () => "Esta semana no se puede generar desde la aplicación.",
    report_blocked: () => "Antes hay algo que resolver. Revisa los avisos de arriba.",
    report_running: () => "Este reporte ya se está generando. Espera un momento.",
    report_name_taken: () => "Alguien ya usa ese nombre corto.",
    report_name_invalid: () =>
      "Escribe un nombre. El corto solo admite letras, números, espacios, puntos y guiones bajos.",
    report_billed: (project) =>
      `«${project}» ya está marcado como facturado y sus horas cambiarían. No se escribió nada en la hoja.`,
    report_sheet_unexpected: (place) =>
      `La hoja de horas no tiene la forma esperada (${place}). No se escribió nada.`,
    report_check_failed: () =>
      "La hoja se actualizó, pero sus totales no coinciden con el reporte. Revísala antes de usarla.",
    report_google_denied: () =>
      "Google Drive no lo permitió. Revisa que la carpeta y el logo estén compartidos con la cuenta de los reportes.",
    internal: () => "Algo falló de nuestro lado. Intenta de nuevo en unos minutos.",
  },
};
