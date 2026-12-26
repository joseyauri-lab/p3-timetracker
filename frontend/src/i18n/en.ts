// Textos de la app. El inglés es el idioma por defecto y define qué textos existen: si a
// fr.ts o es.ts les falta uno, `npm run build` falla.
export const en = {
  loading: "Loading…",
  header: {
    reports: "Reports",
    language: "Language",
    change: "Change",
    signOut: "Sign out",
    signOutFailed: "We could not sign you out. Try again.",
  },
  connect: {
    title: "Where do you keep your tasks?",
    intro: "Connect Trello or Jira and track time on the boards you already use.",
    trelloNote: "Time is added to the card as a comment",
    signedOut: (tool: string) =>
      `You are signed out. ${tool} may still be open in this browser: to use a different account, open ${tool}, switch accounts from the menu on your picture, and come back here.`,
    open: (tool: string) => `Open ${tool}`,
    opening: (tool: string) => `Opening ${tool}…`,
    jiraNote: "Time is added to the task’s work log",
    slow: "The server is waking up. This can take about a minute.",
    signInNote:
      "You sign in on Trello’s or Atlassian’s own page, with the account that is open there. To use a different one, switch accounts there first. You only see the boards your account can open.",
  },
  callback: {
    connecting: (tool: string) => `Connecting to ${tool}…`,
    connectedAs: (tool: string) => `${tool} connected this account:`,
    continue: "Go to my boards",
    otherAccount: "Use another account",
    noToken: (tool: string) => `${tool} did not complete the connection. Try connecting again.`,
    badState: (tool: string) =>
      `We could not verify that this connection came from ${tool}. Try connecting again.`,
    noCookie: () =>
      "Your browser did not save the session. Check that it allows cookies and try again.",
    back: "Back to the start",
  },
  privacy: {
    title: "Privacy",
    intro: "P3-TimeTracker stores only what it needs to track your time:",
    items: {
      trello: "Trello: your account id, name and username.",
      jira: "Jira: only your account id. Your name and email are requested from Jira each time they are shown.",
      access: "The access Trello or Atlassian gives the app, encrypted.",
      time: "The names of the boards and tasks you open, your timers, your corrections and their reasons.",
      report:
        "If your company uses the weekly reports: the name that appears on yours, and the official name of each project. The reports are saved in the company’s Google Drive.",
      session: "Your language and your open sessions.",
    },
    use: "The app uses this data only to show your boards and record your time in Trello or Jira. It is not sold and there is no advertising. It is stored with Supabase and the app runs on Render.",
    seen: "People who can open a task also see its total time. Records sent to Trello or Jira follow the permissions there.",
    remove:
      "You can remove the app’s access at any time from your Trello or Atlassian account. To have your data deleted, ask the person who gave you access to the app.",
  },
  boards: {
    title: "Your boards",
    intro: (tool: string) => `Everything your ${tool} account can open.`,
    personal: "Personal boards",
    empty: (tool: string) => `We found no open boards in your ${tool} account.`,
    timerOn: "Timer running",
  },
  board: {
    back: "All boards",
    show: "Show",
    all: "All tasks",
    mine: "Assigned to me",
    none: "No tasks here",
    noColumn: "No column",
  },
  task: {
    backTo: (board: string) => `Back to ${board}`,
    you: "You",
    unassigned: "Unassigned",
    othersTiming: (count: number) =>
      count === 1
        ? "Someone else is timing this task"
        : `${count} other people are timing this task`,
    yourTime: "Your time on this task",
    everyone: (time: string) => `Everyone: ${time}`,
    start: "Start timer",
    correct: "Correct my time",
    savedWhere: {
      trello: "Saved time also appears as a comment on the Trello card.",
      jira: "Saved time also appears in the Jira work log.",
    },
  },
  correction: {
    newTotal: "Your correct total",
    hours: "hours",
    minutes: "minutes",
    replaces:
      "This replaces your total. It is not added to it, and other people’s time does not change.",
    date: "Day you worked",
    dateHint: "Weekly reports count the change on this day.",
    reason: "Reason (required)",
    save: "Save correction",
    cancel: "Cancel",
  },
  history: {
    title: "Your time history",
    empty: "You have not tracked time here yet.",
    timer: "Timer",
    correction: "Correction",
    expired: "Closed after 12 hours, no time added",
    notSynced: {
      trello: "The comment did not reach Trello",
      jira: "Waiting for Jira. We will send it again when you open this task.",
    },
  },
  timer: {
    stop: "Stop and save",
    stopping: "Saving…",
    keep: "Go back and keep the timer running",
    closeTab:
      "You can close this tab. The timer keeps going for up to 12 hours; after that it closes without adding time.",
    saved: (time: string) => `${time} saved`,
    corrected: (time: string) => `Your total is now ${time}`,
    expired:
      "The timer had been running for more than 12 hours, so it was closed without adding time. If you worked that time, add it with “Correct my time”.",
  },
  reports: {
    title: "Weekly report",
    intro: "Real hours, Monday to Sunday, Vancouver time.",
    settings: "People and projects",
    notEnabled: "Your account is not enabled for reports yet. Ask the person who manages them.",
    code: (code: string) => `Your account code: ${code}`,
    noPeople: "There is nobody to report on yet. Add the first person in “People and projects”.",
    noWeeks: "No week can be generated yet.",
    person: "Person",
    week: "Week",
    weekName: (week: string) => `Week ${week}`,
    hours: "hours",
    activeDays: "days with activity",
    projects: "projects",
    byProject: "Summary by project",
    byDay: "Daily detail",
    empty: "There is no time recorded this week.",
    openTimers: "These timers are still running and are not included:",
    unassigned:
      "These boards have time but no official name. The person who manages reports has to assign it:",
    negative: "These days end up below zero. Fix the corrections that cause it:",
    notes: "Weekly additional information",
    notesHint: "Appears in the PDF, in English like the rest of it. If empty, it says “None”.",
    download: "Download PDF",
    publish: "Generate and update",
    confirm: (name: string) =>
      `This updates the hours sheet of ${name} and saves the PDF in Google Drive. If the week was already there, it is replaced.`,
    confirmYes: "Yes, generate",
    working: "Generating…",
    notReady: "Google Drive is not connected yet. You can download the PDF.",
    done: "The sheet is up to date and the PDF is saved.",
    partial:
      "The sheet is up to date, but the PDF could not be saved. Generate again to complete it.",
    openSheet: "Open the sheet",
    openPdf: "Open the PDF",
  },
  reportSettings: {
    back: "Weekly report",
    people: "People",
    peopleHint:
      "The short name starts the name of their files. If you change it, also rename their files in Drive.",
    fileName: "Short name for files",
    fullName: "Full name in the report",
    add: "Add person",
    save: "Save",
    saved: "Saved",
    accounts: "Accounts",
    accountsHint:
      "Choose whose hours each account records. Someone with Trello and Jira has two accounts: assign both to them.",
    nobody: "Not in reports",
    projects: "Projects",
    projectsHint:
      "Boards and Jira epics with recorded time. Write the official name exactly as it appears in the hours sheet.",
    noProjects: "There is no recorded time from the people above yet.",
    noEpic: "Tasks without an epic",
    officialName: "Official name",
    include: "In reports",
    pending: "Not assigned",
  },
  errors: {
    network: () => "We could not reach the server. Check your connection and try again.",
    bad_request: () => "Something went wrong. Reload the page and try again.",
    session_ended: () => "Your session ended. Connect again.",
    reconnect: (tool: string) => `Your ${tool} connection expired or was removed. Connect again.`,
    not_connected: (tool: string) => `Your ${tool} account is not connected.`,
    not_configured: (tool: string) => `The ${tool} connection is not ready yet. Try again later.`,
    not_opened: (tool: string) => `We could not open ${tool}. Check your connection and try again.`,
    no_site: () =>
      "Your Atlassian account has no Jira site. Connect with the account you use for Jira.",
    access_denied: (tool: string) => `${tool} does not let you open this board or card.`,
    provider_down: (tool: string) =>
      `${tool} is not available right now. Try again in a few minutes.`,
    too_many_requests: () => "Too many requests. Try again in a few minutes.",
    too_many_sign_ins: () => "Too many attempts to connect. Try again in a few minutes.",
    board_not_found: () => "We could not find this board. Open it again from your boards.",
    task_not_found: () => "We could not find this task. Open it again from your boards.",
    not_a_member: () => "You are not a member of this board.",
    not_your_timer: () => "Only the person who started a timer can stop it.",
    invalid_time: () => "Enter hours and minutes as whole numbers, 0 or more.",
    reason_required: () => "Write a reason to save the correction.",
    invalid_work_date: () => "Choose the day you worked, up to today.",
    report_not_enabled: () => "You cannot generate this person’s report.",
    report_admin_only: () => "Only the person who manages reports can change this.",
    report_week_unavailable: () => "This week cannot be generated from the app.",
    report_blocked: () => "The report has something to fix first. Check the notices above.",
    report_running: () => "This report is already being generated. Wait a moment.",
    report_name_taken: () => "Someone already uses that short name.",
    report_name_invalid: () =>
      "Write a name. The short one can only have letters, numbers, spaces, periods and underscores.",
    report_billed: (project: string) =>
      `“${project}” is already marked as billed and its hours would change. Nothing was written to the sheet.`,
    report_sheet_unexpected: (place: string) =>
      `The hours sheet is not as expected (${place}). Nothing was written.`,
    report_check_failed: () =>
      "The sheet was updated, but its totals do not match the report. Review it before using it.",
    report_google_denied: () =>
      "Google Drive did not allow it. Check that the folder and the logo are shared with the reports account.",
    internal: () => "Something went wrong on our side. Try again in a few minutes.",
  },
};

export type Messages = typeof en;
