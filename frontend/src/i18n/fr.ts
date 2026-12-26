import type { Messages } from "./en";

export const fr: Messages = {
  loading: "Chargement…",
  header: {
    reports: "Rapports",
    language: "Langue",
    change: "Changer",
    signOut: "Se déconnecter",
    signOutFailed: "La déconnexion a échoué. Réessayez.",
  },
  connect: {
    title: "Où gérez-vous vos tâches ?",
    intro:
      "Connectez Trello ou Jira et suivez votre temps sur les tableaux que vous utilisez déjà.",
    trelloNote: "Le temps est ajouté en commentaire sur la carte",
    signedOut: (tool) =>
      `La session est fermée. ${tool} est peut-être encore ouvert dans ce navigateur : pour utiliser un autre compte, ouvrez ${tool}, changez de compte depuis le menu de votre photo, puis revenez ici.`,
    open: (tool) => `Ouvrir ${tool}`,
    opening: (tool) => `Ouverture de ${tool}…`,
    jiraNote: "Le temps est ajouté au journal de travail de la tâche",
    slow: "Le serveur se réveille. Cela peut prendre environ une minute.",
    signInNote:
      "La connexion se fait sur la page de Trello ou d’Atlassian, avec le compte qui y est ouvert. Pour en utiliser un autre, changez d’abord de compte sur cette page. Vous ne voyez que les tableaux accessibles avec votre compte.",
  },
  callback: {
    connecting: (tool) => `Connexion à ${tool}…`,
    connectedAs: (tool) => `${tool} a connecté ce compte :`,
    continue: "Voir mes tableaux",
    otherAccount: "Utiliser un autre compte",
    noToken: (tool) => `${tool} n’a pas terminé la connexion. Essayez de vous reconnecter.`,
    badState: (tool) =>
      `Impossible de vérifier que cette connexion vient de ${tool}. Essayez de vous reconnecter.`,
    noCookie: () =>
      "Votre navigateur n’a pas enregistré la session. Vérifiez qu’il accepte les cookies et réessayez.",
    back: "Retour à l’accueil",
  },
  privacy: {
    title: "Confidentialité",
    intro: "P3-TimeTracker conserve uniquement ce qui sert à suivre votre temps :",
    items: {
      trello: "Trello : l’identifiant de votre compte, votre nom et votre nom d’utilisateur.",
      jira: "Jira : uniquement l’identifiant de votre compte. Votre nom et votre adresse e-mail sont demandés à Jira à chaque affichage.",
      access: "L’accès que Trello ou Atlassian donne à l’application, chiffré.",
      time: "Les noms des tableaux et des tâches que vous ouvrez, vos chronomètres, vos corrections et leurs motifs.",
      report:
        "Si votre entreprise utilise les rapports hebdomadaires : le nom qui figure sur le vôtre et le nom officiel de chaque projet. Les rapports sont enregistrés dans le Google Drive de l’entreprise.",
      session: "Votre langue et vos sessions ouvertes.",
    },
    use: "L’application utilise ces données uniquement pour afficher vos tableaux et enregistrer votre temps dans Trello ou Jira. Elles ne sont pas vendues et il n’y a pas de publicité. Elles sont conservées chez Supabase et l’application fonctionne sur Render.",
    seen: "Les personnes qui peuvent ouvrir une tâche voient aussi son temps total. Ce qui est envoyé à Trello ou Jira suit les autorisations de ces outils.",
    remove:
      "Vous pouvez retirer l’accès de l’application à tout moment depuis votre compte Trello ou Atlassian. Pour faire supprimer vos données, adressez-vous à la personne qui vous a donné accès à l’application.",
  },
  boards: {
    title: "Vos tableaux",
    intro: (tool) => `Tout ce que votre compte ${tool} peut ouvrir.`,
    personal: "Tableaux personnels",
    empty: (tool) => `Aucun tableau ouvert dans votre compte ${tool}.`,
    timerOn: "Chronomètre en cours",
  },
  board: {
    back: "Tous les tableaux",
    show: "Afficher",
    all: "Toutes les tâches",
    mine: "Mes tâches",
    none: "Aucune tâche ici",
    noColumn: "Sans colonne",
  },
  task: {
    backTo: (board) => `Retour à ${board}`,
    you: "Vous",
    unassigned: "Non attribuée",
    othersTiming: (count) =>
      count === 1
        ? "Une autre personne chronomètre cette tâche"
        : `${count} autres personnes chronomètrent cette tâche`,
    yourTime: "Votre temps sur cette tâche",
    everyone: (time) => `Toute l’équipe : ${time}`,
    start: "Démarrer",
    correct: "Corriger mon temps",
    savedWhere: {
      trello: "Le temps enregistré apparaît aussi en commentaire sur la carte Trello.",
      jira: "Le temps enregistré apparaît aussi dans le journal de travail Jira.",
    },
  },
  correction: {
    newTotal: "Votre total exact",
    hours: "heures",
    minutes: "minutes",
    replaces:
      "Ce total remplace le vôtre. Il ne s’y ajoute pas, et le temps des autres ne change pas.",
    date: "Jour travaillé",
    dateHint: "Les rapports hebdomadaires comptent le changement ce jour-là.",
    reason: "Motif (obligatoire)",
    save: "Enregistrer",
    cancel: "Annuler",
  },
  history: {
    title: "Votre historique",
    empty: "Vous n’avez pas encore enregistré de temps ici.",
    timer: "Chronomètre",
    correction: "Correction",
    expired: "Fermé après 12 heures, aucun temps ajouté",
    notSynced: {
      trello: "Le commentaire n’est pas arrivé dans Trello",
      jira: "En attente de Jira. Nous l’enverrons à nouveau quand vous ouvrirez cette tâche.",
    },
  },
  timer: {
    stop: "Arrêter et enregistrer",
    stopping: "Enregistrement…",
    keep: "Revenir et laisser tourner le chronomètre",
    closeTab:
      "Vous pouvez fermer cet onglet. Le chronomètre continue jusqu’à 12 heures ; ensuite, il se ferme sans ajouter de temps.",
    saved: (time) => `${time} enregistré`,
    corrected: (time) => `Votre total est maintenant de ${time}`,
    expired:
      "Le chronomètre tournait depuis plus de 12 heures : il a été fermé sans ajouter de temps. Si vous avez travaillé ce temps, ajoutez-le avec « Corriger mon temps ».",
  },
  reports: {
    title: "Rapport hebdomadaire",
    intro: "Heures réelles, du lundi au dimanche, heure de Vancouver.",
    settings: "Personnes et projets",
    notEnabled:
      "Votre compte n’est pas encore activé pour les rapports. Adressez-vous à la personne qui les gère.",
    code: (code) => `Code de votre compte : ${code}`,
    noPeople:
      "Il n’y a encore personne. Ajoutez la première personne dans « Personnes et projets ».",
    noWeeks: "Aucune semaine ne peut encore être générée.",
    person: "Personne",
    week: "Semaine",
    weekName: (week) => `Semaine ${week}`,
    hours: "heures",
    activeDays: "jours avec activité",
    projects: "projets",
    byProject: "Résumé par projet",
    byDay: "Détail par jour",
    empty: "Aucun temps enregistré cette semaine.",
    openTimers: "Ces chronomètres sont encore en marche et ne sont pas inclus :",
    unassigned:
      "Ces tableaux ont du temps mais pas de nom officiel. La personne qui gère les rapports doit l’attribuer :",
    negative: "Ces jours passent sous zéro. Modifiez les corrections en cause :",
    notes: "Informations complémentaires de la semaine",
    notesHint: "Figure dans le PDF, en anglais comme le reste. Si c’est vide, il indique « None ».",
    download: "Télécharger le PDF",
    publish: "Générer et mettre à jour",
    confirm: (name) =>
      `La feuille d’heures de ${name} sera mise à jour et le PDF enregistré dans Google Drive. Si la semaine y était déjà, elle sera remplacée.`,
    confirmYes: "Oui, générer",
    working: "Génération…",
    notReady: "Google Drive n’est pas encore connecté. Vous pouvez télécharger le PDF.",
    done: "La feuille est à jour et le PDF est enregistré.",
    partial:
      "La feuille est à jour, mais le PDF n’a pas pu être enregistré. Générez à nouveau pour terminer.",
    openSheet: "Ouvrir la feuille",
    openPdf: "Ouvrir le PDF",
  },
  reportSettings: {
    back: "Rapport hebdomadaire",
    people: "Personnes",
    peopleHint:
      "Le nom court commence le nom de ses fichiers. Si vous le changez, renommez aussi ses fichiers dans Drive.",
    fileName: "Nom court pour les fichiers",
    fullName: "Nom complet dans le rapport",
    add: "Ajouter une personne",
    save: "Enregistrer",
    saved: "Enregistré",
    accounts: "Comptes",
    accountsHint:
      "Choisissez à qui sont les heures de chaque compte. Une personne avec Trello et Jira a deux comptes : attribuez-lui les deux.",
    nobody: "Hors rapports",
    projects: "Projets",
    projectsHint:
      "Tableaux et epics Jira avec du temps enregistré. Écrivez le nom officiel exactement comme dans la feuille d’heures.",
    noProjects: "Les personnes ci-dessus n’ont pas encore de temps enregistré.",
    noEpic: "Tâches sans epic",
    officialName: "Nom officiel",
    include: "Dans les rapports",
    pending: "Non attribué",
  },
  errors: {
    network: () => "Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.",
    bad_request: () => "Un problème est survenu. Rechargez la page et réessayez.",
    session_ended: () => "Votre session est terminée. Reconnectez-vous.",
    reconnect: (tool) => `Votre connexion à ${tool} a expiré ou a été retirée. Reconnectez-vous.`,
    not_connected: (tool) => `Votre compte ${tool} n’est pas connecté.`,
    not_configured: (tool) => `La connexion à ${tool} n’est pas encore prête. Réessayez plus tard.`,
    not_opened: (tool) => `Impossible d’ouvrir ${tool}. Vérifiez votre connexion et réessayez.`,
    no_site: () =>
      "Votre compte Atlassian n’a aucun site Jira. Connectez-vous avec le compte que vous utilisez dans Jira.",
    access_denied: (tool) => `${tool} ne vous permet pas d’ouvrir ce tableau ou cette carte.`,
    provider_down: (tool) =>
      `${tool} n’est pas disponible pour le moment. Réessayez dans quelques minutes.`,
    too_many_requests: () => "Trop de requêtes. Réessayez dans quelques minutes.",
    too_many_sign_ins: () => "Trop de tentatives de connexion. Réessayez dans quelques minutes.",
    board_not_found: () => "Ce tableau est introuvable. Ouvrez-le de nouveau depuis vos tableaux.",
    task_not_found: () => "Cette tâche est introuvable. Ouvrez-la de nouveau depuis vos tableaux.",
    not_a_member: () => "Vous n’êtes pas membre de ce tableau.",
    not_your_timer: () => "Seule la personne qui a démarré un chronomètre peut l’arrêter.",
    invalid_time: () => "Indiquez les heures et les minutes en nombres entiers, à partir de 0.",
    reason_required: () => "Indiquez un motif pour enregistrer la correction.",
    invalid_work_date: () => "Choisissez le jour travaillé, jusqu’à aujourd’hui.",
    report_not_enabled: () => "Vous ne pouvez pas générer le rapport de cette personne.",
    report_admin_only: () => "Seule la personne qui gère les rapports peut modifier ceci.",
    report_week_unavailable: () => "Cette semaine ne peut pas être générée depuis l’application.",
    report_blocked: () => "Il y a d’abord quelque chose à régler. Consultez les avis ci-dessus.",
    report_running: () => "Ce rapport est déjà en cours de génération. Patientez un instant.",
    report_name_taken: () => "Quelqu’un utilise déjà ce nom court.",
    report_name_invalid: () =>
      "Écrivez un nom. Le nom court n’accepte que des lettres, des chiffres, des espaces, des points et des traits de soulignement.",
    report_billed: (project) =>
      `« ${project} » est déjà marqué comme facturé et ses heures changeraient. Rien n’a été écrit dans la feuille.`,
    report_sheet_unexpected: (place) =>
      `La feuille d’heures n’est pas comme prévu (${place}). Rien n’a été écrit.`,
    report_check_failed: () =>
      "La feuille a été mise à jour, mais ses totaux ne correspondent pas au rapport. Vérifiez-la avant de l’utiliser.",
    report_google_denied: () =>
      "Google Drive a refusé. Vérifiez que le dossier et le logo sont partagés avec le compte des rapports.",
    internal: () => "Un problème est survenu de notre côté. Réessayez dans quelques minutes.",
  },
};
