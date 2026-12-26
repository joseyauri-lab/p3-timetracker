// Textos de la app. El inglés es el idioma por defecto y define qué textos existen: si a
// fr.ts o es.ts les falta uno, `npm run build` falla.
export const en = {
  loading: "Loading…",
  header: {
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
    internal: () => "Something went wrong on our side. Try again in a few minutes.",
  },
};

export type Messages = typeof en;
