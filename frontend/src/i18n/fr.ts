import type { Messages } from "./en";

export const fr: Messages = {
  loading: "Chargement…",
  header: {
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
    signedOut:
      "La session est fermée. Trello est peut-être encore ouvert dans ce navigateur : pour utiliser un autre compte, ouvrez Trello, changez de compte depuis le menu de votre photo, puis revenez ici.",
    openTrello: "Ouvrir Trello",
    trelloOpening: "Ouverture de Trello…",
    jiraNote: "Le temps est ajouté au journal de travail de la tâche",
    comingSoon: "Bientôt disponible",
    signInNote:
      "La connexion se fait sur la page de Trello, avec le compte qui y est ouvert. Pour en utiliser un autre, changez d’abord de compte dans Trello. Vous ne voyez que les tableaux accessibles avec votre compte.",
  },
  callback: {
    connecting: "Connexion à Trello…",
    connectedAs: "Trello a connecté ce compte :",
    continue: "Voir mes tableaux",
    otherAccount: "Utiliser un autre compte",
    noToken: "Trello n’a pas terminé la connexion. Essayez de vous reconnecter.",
    badState:
      "Impossible de vérifier que cette connexion vient de Trello. Essayez de vous reconnecter.",
    noCookie:
      "Votre navigateur n’a pas enregistré la session. Vérifiez qu’il accepte les cookies et réessayez.",
    back: "Retour à l’accueil",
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
    savedWhere: (tool) => `Le temps enregistré apparaît aussi en commentaire sur la carte ${tool}.`,
  },
  correction: {
    newTotal: "Votre total exact",
    hours: "heures",
    minutes: "minutes",
    replaces:
      "Ce total remplace le vôtre. Il ne s’y ajoute pas, et le temps des autres ne change pas.",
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
    notSynced: (tool) => `Le commentaire n’est pas arrivé dans ${tool}`,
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
  errors: {
    network: () => "Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.",
    bad_request: () => "Un problème est survenu. Rechargez la page et réessayez.",
    session_ended: () => "Votre session est terminée. Reconnectez-vous.",
    reconnect: (tool) => `Votre connexion à ${tool} a expiré ou a été retirée. Reconnectez-vous.`,
    not_connected: (tool) => `Votre compte ${tool} n’est pas connecté.`,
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
    internal: () => "Un problème est survenu de notre côté. Réessayez dans quelques minutes.",
  },
};
