/** Textes français. Toute chaîne visible par un utilisateur doit être ici. */
export const fr = {
  app: {
    name: "Pipette",
    tagline: "Faites tester votre produit, cinq minutes à la fois.",
  },
  bot: {
    ready: "Bot connecté en tant que {tag}",
    commands: {
      // Discord impose un nom en minuscules, sans espace (32 caractères max)
      // et une description de 100 caractères max.
      aide: {
        name: "aide",
        description: "Découvrir ce que fait ce bot et les commandes disponibles",
      },
      pause: {
        name: "pause",
        description:
          "Faire une pause : je ne t'envoie plus de micro-test jusqu'à ce que tu reprennes",
      },
      reprendre: {
        name: "reprendre",
        description: "Reprendre après une pause : je recommence à t'envoyer les micro-tests",
      },
      stop: {
        name: "stop",
        description: "Quitter une campagne : je ne t'enverrai plus rien pour elle",
      },
      question: {
        name: "question",
        description: "Poser une question au porteur du projet : je t'enverrai sa réponse ici",
      },
      suivant: {
        name: "suivant",
        description: "Recevoir tout de suite le micro-test suivant, sans attendre le délai prévu",
      },
      // Pour les porteurs (#29) : le seul nom de commande avec un tiret.
      annonce: {
        name: "annonce-campagne",
        description:
          "Porteurs : publier dans ce salon l'annonce de ta campagne, avec le bouton « Participer »",
      },
    },
    help: {
      body:
        "Salut ! Je suis le bot **{appName}**. Je t'envoie les micro-tests des projets auxquels tu participes.\n\n" +
        "• Un micro-test prend environ 5 minutes : quelques questions, auxquelles tu réponds avec des boutons ou un court texte.\n" +
        "• Je ne t'envoie aucun micro-test avant que tu aies accepté de participer à une campagne.\n\n" +
        "**Commandes**\n" +
        "• `/aide` : afficher ce message, avec les boutons de ta campagne\n" +
        "• `/question` : poser une question au porteur du projet\n" +
        "• `/suivant` : recevoir tout de suite le micro-test suivant, sans attendre\n" +
        "• `/pause` et `/reprendre` : faire une pause, puis reprendre\n" +
        "• `/stop` : quitter une campagne\n" +
        "• `/annonce-campagne` : pour les porteurs, publier l'annonce de ta campagne dans un salon de ton serveur",
    },
    // Message privé d'accueil, envoyé une seule fois par campagne (tâche send-welcome).
    welcome: {
      intro:
        "Salut ! Je suis le bot **{appName}**. **{ownerName}** t'invite à tester **{campaignName}**.",
      durationOne: "Le test tient en **1 micro-test** d'environ {minutes} minutes.",
      durationMany:
        "Le test se fait en **{count} micro-tests** d'environ {minutes} minutes chacun, que je t'envoie un par un.",
      product: "Le produit à tester : {url}",
      privacy: "Ce qu'on fait de tes réponses : {url}",
      callToAction:
        "Si tu es partant, clique sur le bouton ci-dessous. Je ne t'envoie rien avant ton accord, et tu pourras arrêter quand tu veux.",
      // Libellé d'un bouton Discord : 80 caractères max.
      button: "J'accepte de participer",
    },
    // Réponses au clic sur « J'accepte de participer ».
    consent: {
      accepted:
        "✅ C'est noté, merci ! Ton premier micro-test arrive très vite.\n" +
        "Les boutons ci-dessous te permettent de suivre ta progression, de faire une pause ou d'arrêter quand tu veux.",
      alreadyAccepted: "C'est déjà noté : tu participes à cette campagne.",
      optedOut: "Tu as quitté cette campagne : je ne t'enverrai plus rien.",
      notYou: "Cette invitation ne t'est pas destinée.",
      unknownTester: "Cette invitation n'existe plus.",
    },
    // Message privé d'un micro-test : intro et première question (tâche send-microtest).
    microtest: {
      title: "📝 **Nouveau micro-test : {title}**",
      // Sous le titre : la campagne et le rang du micro-test (#100). Sans rang : micro-test archivé.
      campaignStep: "**{campaignName}** · micro-test {number} sur {total}",
      campaignOnly: "**{campaignName}**",
      durationOne: "Environ {minutes} minutes · 1 question",
      durationMany: "Environ {minutes} minutes · {count} questions",
      // Le bot ne lit pas les messages écrits en privé (intent Guilds seul) : on le dit.
      buttonsOnly:
        "Réponds avec les boutons sous chaque question : je ne lis pas les messages écrits.",
      questionHeader: "**Question {number}/{count}**",
      optional: "(facultative)",
      hint: {
        TEXT: "Clique sur « Répondre » pour écrire ta réponse.",
        RATING: "Choisis une note de 1 à 5 avec les boutons ci-dessous.",
        YESNO: "Réponds avec les boutons ci-dessous.",
        SINGLE: "Choisis une seule réponse ci-dessous :",
        MULTI: "Choisis une ou plusieurs réponses dans le menu ci-dessous :",
      },
      webHint:
        "Tu préfères répondre sur le web, ou joindre une capture d'écran ? Utilise le bouton ci-dessous.",
      // Libellé d'un bouton Discord : 80 caractères max.
      webButton: "Répondre sur le web",
      // Documents du micro-test (#84), dans le message d'intro, avant la première question.
      documents: {
        title: "📎 **Documents pour ce micro-test**",
        filesOne: "Le fichier est joint à ce message.",
        filesMany: "Les fichiers sont joints à ce message.",
        linksOne: "Ouvre le lien avec le bouton ci-dessous.",
        linksMany: "Ouvre les liens avec les boutons ci-dessous.",
        // Sans page web configurée (en dev) : un document trop lourd ou un lien trop long.
        unavailable: "À voir sur la page web : {labels}.",
        keep: "Garde ce message sous la main : la première question arrive juste après.",
      },
    },
    // Réponses aux questions d'un micro-test (boutons, menus et fenêtre de saisie).
    answer: {
      // Libellés de boutons : 80 caractères max.
      yes: "Oui",
      no: "Non",
      skip: "Passer",
      write: "✏️ Répondre",
      // Texte d'un menu de sélection avant le choix : 150 caractères max.
      pickOne: "Choisis une réponse",
      pickMany: "Choisis une ou plusieurs réponses",
      // Fenêtre de saisie : titre et libellé du champ, 45 caractères max.
      modalTitle: "Ta réponse",
      modalLabel: "Écris ta réponse",
      recorded: "✅ Ta réponse : {value}",
      rating: "{rating}/5",
      skipped: "⏭️ Question passée.",
      stale: "⚠️ Cette question a changé entre-temps : cette version n'est plus valable.",
      completed: "🎉 Micro-test terminé, merci !",
      // Progression dans la campagne, après le merci (#100) : les chiffres de « Où j'en suis ? ».
      progressOne: "📊 **{campaignName}** : {completed} micro-test terminé sur {total}.",
      progressMany: "📊 **{campaignName}** : {completed} micro-tests terminés sur {total}.",
      nextIn: "Le prochain arrive dans environ {delay}.",
      nextSoon: "Le prochain arrive dans quelques instants.",
      // Après `nextIn` (#105) : le délai n'est pas une obligation. Nomme le bouton
      // `bot.tester.button.next`, sans son emoji.
      skipWait:
        "Pas envie d'attendre ? Clique sur « Micro-test suivant » (ou tape `/suivant`) pour le recevoir tout de suite.",
      last: "C'était le dernier micro-test de cette campagne. Merci beaucoup pour ton aide !",
      paused: "Tu es en pause : le prochain partira quand tu reprendras.",
      delay: {
        hour: "1 heure",
        hours: "{count} heures",
        day: "1 jour",
        days: "{count} jours",
      },
      // Réponses éphémères, quand le clic n'enregistre rien.
      alreadyAnswered: "Tu as déjà répondu à cette question, merci !",
      alreadyCompleted: "Ce micro-test est déjà terminé, merci !",
      optedOut: "Tu as quitté cette campagne : ta réponse n'a pas été enregistrée.",
      notYou: "Ce micro-test ne t'est pas destiné.",
      unknown: "Ce micro-test n'existe plus.",
      invalid: "Cette réponse n'est pas valable. Réessaie avec les boutons de la question.",
    },
    // Boutons de base de chaque campagne (« panneau ») et commandes /pause, /reprendre, /stop.
    tester: {
      // Libellés de boutons : 80 caractères max.
      button: {
        info: "ℹ️ Qui es-tu ?",
        until: "⏰ Jusqu'à quand ?",
        where: "📊 Où j'en suis ?",
        pause: "⏸️ Pause",
        resume: "▶️ Reprendre",
        stop: "🛑 Stop",
        stopConfirm: "Oui, quitter la campagne",
        question: "❓ Poser une question",
        // Sous le message de fin d'un micro-test seulement (#105).
        next: "⏭️ Micro-test suivant",
      },
      // Menu de choix de la campagne : texte du menu (150 caractères max) et question au-dessus.
      pickCampaign: "Choisis la campagne",
      pick: {
        panel: "Tu participes à plusieurs campagnes. Laquelle veux-tu voir ?",
        pause: "Tu participes à plusieurs campagnes. Laquelle veux-tu mettre en pause ?",
        resume: "Tu participes à plusieurs campagnes. Laquelle veux-tu reprendre ?",
        stop: "Tu participes à plusieurs campagnes. Laquelle veux-tu quitter ?",
        question: "Tu participes à plusieurs campagnes. À quel projet veux-tu poser ta question ?",
        next: "Tu participes à plusieurs campagnes. Pour laquelle veux-tu le micro-test suivant ?",
      },
      // Statut du testeur sous chaque campagne du menu : 100 caractères max.
      status: {
        INVITED: "En attente de ton accord",
        ACTIVE: "En cours",
        PAUSED: "En pause",
        INACTIVE: "En attente de tes réponses",
        UNREACHABLE: "Envois arrêtés",
        OPTED_OUT: "Quittée",
      },
      panelHeader: "Ta campagne : **{campaignName}**, un projet de **{ownerName}**.",
      noCampaign:
        "Tu ne participes à aucune campagne en cours. Quand un porteur de projet t'invitera, je t'écrirai ici.",
      // ℹ️ Qui es-tu ? Suivi de la description du produit, puis des liens de `bot.welcome`.
      info: "Je suis le bot **{appName}**. Je t'envoie les micro-tests de **{campaignName}**, un projet de **{ownerName}**, et je lui transmets tes réponses.",
      // ⏰ Jusqu'à quand ? Les dates sont des horodatages Discord, affichés dans le fuseau du testeur.
      until: {
        deadline: "⏰ La campagne **{campaignName}** se termine le {date} ({relative}).",
        noDeadline: "⏰ La campagne **{campaignName}** n'a pas de date limite.",
        remainingOne: "Il te reste **1 micro-test**, d'environ {minutes} minutes.",
        remainingMany: "Il te reste **{count} micro-tests**, d'environ {minutes} minutes chacun.",
        allDone: "Tu as terminé tous tes micro-tests, merci !",
        cadence: "Je t'en envoie un environ {delay} après la fin du précédent.",
      },
      // 📊 Où j'en suis ?
      where: {
        completed: "📊 **{campaignName}** : {completed}/{total} micro-tests terminés.",
        current: "En cours : « {title} », question {number}/{count}.",
        next: "Prochain micro-test : {relative}.",
        nextNow: "Prochain micro-test : dans quelques instants.",
        noNext: "Aucun autre micro-test n'est prévu pour l'instant.",
        allDone: "🎉 Tu as terminé tous les micro-tests, merci beaucoup !",
        campaignPaused: "⏸️ {ownerName} a mis la campagne en pause : rien ne part pour l'instant.",
        campaignDone: "🏁 La campagne est terminée. Merci pour ta participation !",
      },
      // Pourquoi rien ne part, selon le statut. Aussi la réponse à une pause ou une reprise refusée.
      state: {
        INVITED:
          "Tu n'as pas encore accepté de participer à **{campaignName}** : je ne t'envoie rien pour l'instant.",
        PAUSED:
          "⏸️ Tu es en pause pour **{campaignName}** : je ne t'envoie rien jusqu'à ce que tu reprennes (bouton « Reprendre » ou `/reprendre`).",
        INACTIVE:
          "Tu n'as pas répondu à tes derniers micro-tests de **{campaignName}**, alors je ne t'envoie plus rien pour l'instant. Pour continuer, réponds à la question en cours ou reprends (bouton « Reprendre » ou `/reprendre`).",
        UNREACHABLE:
          "Je n'arrivais plus à t'écrire en privé, alors j'ai arrêté les envois de **{campaignName}**. Vérifie que tes messages privés sont ouverts pour ce serveur (clic droit sur le serveur > Paramètres de confidentialité), puis reprends (bouton « Reprendre » ou `/reprendre`).",
      },
      paused:
        "⏸️ C'est noté : je ne t'envoie plus de micro-test pour **{campaignName}** jusqu'à ce que tu reprennes (bouton « Reprendre » ou `/reprendre`). Si un micro-test est en cours, tu peux quand même le finir.",
      resumed: "▶️ C'est reparti pour **{campaignName}** : je reprends les envois.",
      alreadyActive:
        "Tu n'es pas en pause pour **{campaignName}** : les micro-tests continuent d'arriver.",
      stopConfirm:
        "🛑 Tu veux vraiment quitter **{campaignName}** ? Je ne t'enverrai plus rien pour cette campagne, et tu ne pourras pas la rejoindre à nouveau.",
      stopped:
        "🛑 C'est fait : tu as quitté **{campaignName}**. Je ne t'enverrai plus rien pour cette campagne.",
      // RGPD : rappeler comment faire supprimer ses réponses.
      stoppedData:
        "Tes réponses déjà envoyées restent chez **{ownerName}**. Pour les faire supprimer, demande-le-lui.",
      optedOut: "Tu as quitté **{campaignName}** : je ne t'enverrai plus rien pour cette campagne.",
      notYou: "Ces boutons ne te sont pas destinés.",
      unknown: "Cette participation n'existe plus.",
      // `/suivant` (#105) : le micro-test suivant sans attendre le délai. Les refus liés au statut
      // du testeur ou de la campagne reprennent les phrases de 📊 « Où j'en suis ? ».
      next: {
        sent: "⏭️ C'est parti : le micro-test suivant de **{campaignName}** arrive dans quelques instants, en message privé.",
        inProgress:
          "Termine d'abord le micro-test en cours, « {title} » (question {number}/{count}) : tu pourras demander le suivant juste après.",
        inProgressUntitled:
          "Termine d'abord le micro-test en cours : tu pourras demander le suivant juste après.",
        notReady:
          "Aucun autre micro-test de **{campaignName}** n'est prêt pour l'instant. Je te l'enverrai dès qu'il le sera.",
      },
    },
    // Question au porteur (bouton ❓ et /question) et sa réponse, renvoyée par la tâche reply.
    question: {
      // Fenêtre de saisie : titre et libellé du champ, 45 caractères max ; description, 100 max.
      modalTitle: "Question au porteur",
      modalLabel: "Ta question",
      modalDescription: "Je la transmets au porteur du projet, et je t'enverrai sa réponse ici.",
      asked:
        "✅ C'est transmis à **{ownerName}** (**{campaignName}**). Je t'enverrai sa réponse ici.",
      empty: "Ta question est vide : rien n'a été transmis.",
      tooLong: "Ta question dépasse {max} caractères : rien n'a été transmis.",
      optedOut: "Tu as quitté **{campaignName}** : ta question n'a pas été transmise.",
      notConsented:
        "Tu n'as pas encore accepté de participer à **{campaignName}** : ta question n'a pas été transmise.",
      // Message privé envoyé quand le porteur répond, suivi de la question et de la réponse.
      reply: "💬 **{ownerName}** a répondu à ta question sur **{campaignName}** :",
    },
    // Relances d'un micro-test resté sans réponse (#26), suivies de la question en cours.
    reminder: {
      // {label} : le titre du micro-test, avec son rang s'il en a un (#100).
      label: "« {title} »",
      labelStep: "« {title} » ({number} sur {total})",
      first:
        "⏰ Petit rappel : le micro-test {label} de **{campaignName}** attend encore tes réponses. On reprend où tu en étais :",
      second:
        "⏰ Dernier rappel : le micro-test {label} de **{campaignName}** attend toujours tes réponses. Sans nouvelle de toi d'ici {delay}, j'arrêterai les envois (tu pourras reprendre quand tu veux, bouton « Reprendre » ou `/reprendre`).",
    },
    // Email de secours (#30), quand Discord refuse les messages privés. Texte brut, lignes
    // assemblées par le bot (paragraphes séparés par une ligne vide).
    fallbackEmail: {
      subject: "{campaignName} : je n'arrive plus à t'écrire sur Discord",
      greeting: "Salut {testerName},",
      intro:
        "C'est {appName}, le bot qui t'envoie les micro-tests de {campaignName}, un projet de {ownerName}.",
      problem:
        "Je n'arrive plus à t'écrire en message privé sur Discord : tes messages privés sont peut-être fermés, ou tu n'es plus sur le serveur {appName}. J'ai donc arrêté tes envois.",
      microTest:
        "Ton micro-test « {title} » t'attend. Tu peux y répondre ici, sans Discord (lien valable 7 jours) :",
      comeBack: "Pour recevoir la suite sur Discord :",
      stepOpen:
        "1. Vérifie que tu es toujours sur le serveur {appName} et que tes messages privés y sont ouverts (clic droit sur le serveur > Paramètres de confidentialité > Messages privés).",
      stepResume: "2. Tape /reprendre sur le serveur.",
      quit: "Tu ne veux plus participer ? Tape /stop sur le serveur, ou ignore ce message : sans nouvelle de toi, je ne t'enverrai rien d'autre.",
      privacy: "Ce qu'on fait de tes réponses : {url}",
      why: "Tu reçois cet email parce que tu participes à {campaignName} sur {appName}, et que ton adresse n'est utilisée qu'en secours.",
    },
    // Emails d'un testeur qui a choisi ce canal (#107), assemblés par `apps/bot/src/email`. Les
    // durées et les liens reprennent `bot.microtest`, `bot.reminder` et `bot.welcome`.
    email: {
      hello: "Salut,",
      helloName: "Salut {testerName},",
      answerButton: "Répondre au micro-test",
      // Mail de confirmation : l'adresse n'est pas encore vérifiée, donc pas de nom.
      confirmation: {
        subject: "Confirme ta participation à {campaignName}",
        intro:
          "C'est {appName}. Cette adresse vient d'être inscrite pour tester {campaignName}, un projet de {ownerName}.",
        durationOne: "Le test tient en 1 micro-test d'environ {minutes} minutes.",
        durationMany:
          "Le test se fait en {count} micro-tests d'environ {minutes} minutes chacun, que je t'envoie un par un, par email.",
        callToAction:
          "Si tu es partant, ouvre la page ci-dessous et clique sur « J'accepte de participer ». Je ne t'envoie rien avant ton accord, et tu pourras arrêter quand tu veux.",
        button: "Confirmer ma participation",
        notYou:
          "Ce n'est pas toi ? Ignore cet email : sans confirmation, aucun micro-test ne partira.",
        why: "Tu reçois cet email parce que ton adresse a été saisie sur la page d'invitation de {campaignName}, sur {appName}.",
      },
      microTest: {
        subject: "{campaignName} : {title}",
        subjectStep: "{campaignName}, micro-test {number} sur {total} : {title}",
        intro: "Voici un nouveau micro-test pour {campaignName} : « {title} ».",
        documentsOne: "1 document à consulter t'attend sur la page.",
        documentsMany: "{count} documents à consulter t'attendent sur la page.",
      },
      // {label} : `bot.reminder.label` ou `labelStep`.
      reminder: {
        subjectFirst: "Petit rappel : « {title} » attend tes réponses ({campaignName})",
        subjectSecond: "Dernier rappel : « {title} » attend tes réponses ({campaignName})",
        first: "Petit rappel : le micro-test {label} de {campaignName} attend encore tes réponses.",
        second:
          "Dernier rappel : le micro-test {label} de {campaignName} attend toujours tes réponses. Sans nouvelle de toi d'ici {delay}, j'arrêterai les envois. Tu pourras reprendre quand tu veux, avec le lien « Reprendre » ci-dessous.",
      },
      reply: {
        subject: "{ownerName} a répondu à ta question ({campaignName})",
        intro: "{ownerName} a répondu à ta question sur {campaignName} :",
        again: "Une autre question ? Utilise le lien « Poser une question » ci-dessous.",
      },
      // Sous chaque email : les mêmes options que les boutons Discord.
      options: {
        title: "Tes options pour cette campagne :",
        where: "Où j'en suis",
        pause: "Faire une pause",
        resume: "Reprendre",
        question: "Poser une question",
        stop: "Stop : quitter la campagne",
      },
      noReply: "Inutile de répondre à cet email, personne ne le lirait : utilise les liens.",
      why: "Tu reçois cet email parce que tu participes à {campaignName} sur {appName}.",
    },
    // Bot sur le serveur du porteur (#29) : /annonce-campagne et le bouton « Participer ».
    announce: {
      // Annonce publique, suivie des liens de `bot.welcome` (produit, confidentialité).
      title: "📣 **{ownerName}** cherche des testeurs pour **{campaignName}** !",
      durationOne:
        "Le test tient en **1 micro-test** d'environ {minutes} minutes, envoyé en message privé.",
      durationMany:
        "Le test se fait en **{count} micro-tests** d'environ {minutes} minutes chacun, envoyés un par un en message privé.",
      deadline: "La campagne se termine le {date}.",
      callToAction:
        "Envie d'aider ? Clique sur **Participer** : je t'écris en message privé pour tout t'expliquer. Je n'envoie rien sans ton accord, et tu pourras arrêter quand tu veux.",
      // Libellé d'un bouton Discord : 80 caractères max.
      button: "🙋 Participer",
      // Réponses éphémères au porteur qui tape /annonce-campagne.
      notInGuild: "Cette commande se tape dans un salon de ton serveur Discord.",
      botNotInGuild:
        "Je ne suis pas membre de ce serveur : je ne pourrais écrire à personne. Ajoute-moi avec le lien de l'onglet Réglages de ta campagne, sur le site, puis réessaie.",
      notAdmin: "Seuls les membres qui peuvent gérer ce serveur peuvent y publier une annonce.",
      noCampaign:
        "Aucune campagne lancée n'est rattachée à ton compte Discord. Connecte-toi au site avec ce compte, lance ta campagne, puis réessaie.",
      pick: "Tu as plusieurs campagnes lancées. Laquelle veux-tu annoncer dans ce salon ?",
      // Texte du menu : 150 caractères max.
      pickPlaceholder: "Choisis la campagne",
      published: "✅ Annonce publiée dans ce salon.",
      unavailable:
        "Cette campagne n'est plus lancée, ou elle n'est pas à toi : rien n'a été publié.",
      // Réponses éphémères au clic sur « Participer ».
      joined:
        "✅ C'est noté ! Je viens de t'écrire en message privé : clique sur « J'accepte de participer » pour recevoir ton premier micro-test.",
      alreadyInvited:
        "Je t'ai déjà écrit en message privé : clique sur « J'accepte de participer » dans notre conversation pour commencer.",
      noDm: "Rien reçu ? Autorise les messages privés des membres de ce serveur (clic droit sur le serveur > Paramètres de confidentialité), puis clique de nouveau sur Participer.",
      alreadyJoined: "Tu participes déjà à **{campaignName}**. Tape `/aide` pour voir où tu en es.",
      optedOut:
        "Tu as quitté **{campaignName}** : je ne t'y réinscris pas. Si c'est une erreur, contacte {ownerName}.",
      closed: {
        DRAFT:
          "**{campaignName}** n'a pas encore commencé. Réessaie quand {ownerName} l'aura lancée.",
        PAUSED: "**{campaignName}** est en pause : les inscriptions reprendront à sa reprise.",
        DONE: "**{campaignName}** est terminée : il n'est plus possible d'y participer. Merci de ton intérêt !",
      },
      full: "**{campaignName}** est complète : elle n'accepte plus de nouveaux testeurs. Merci de ton intérêt !",
      unknownCampaign: "Cette campagne n'existe plus.",
    },
    errors: {
      unknownCommand:
        "Cette commande n'existe plus. Tape `/aide` pour voir celles qui sont disponibles.",
      unknownButton: "Ce bouton n'est plus valable.",
      generic: "Oups, quelque chose s'est mal passé de mon côté. Réessaie dans quelques instants.",
    },
  },
  // Site porteur : vouvoiement (docs/design.md).
  web: {
    // Textes des composants de base (src/components/ui).
    ui: {
      close: "Fermer",
      // Annonces des listes réordonnables pour les lecteurs d'écran (@dnd-kit).
      dnd: {
        instructions:
          "Pour déplacer un élément, appuyez sur Espace ou Entrée. Utilisez les flèches haut et bas pour changer sa place, puis Espace ou Entrée pour la valider, ou Échap pour annuler.",
        start: "« {title} » saisi, à la place {position} sur {total}.",
        over: "« {title} » déplacé à la place {position} sur {total}.",
        end: "« {title} » posé à la place {position} sur {total}.",
        cancel: "Déplacement annulé. « {title} » est revenu à la place {position}.",
      },
    },
    // Types de question (enum QuestionType).
    questionTypes: {
      TEXT: "Texte libre",
      RATING: "Note de 1 à 5",
      SINGLE: "Choix unique",
      MULTI: "Choix multiple",
      YESNO: "Oui / Non",
    },
    // Page d'un micro-test : éditeur de questions.
    questions: {
      back: "Corpus",
      instructions: {
        title: "Ce que le testeur doit faire",
        empty:
          "Aucune consigne. Dites au testeur quoi faire avant de répondre : créer un compte, essayer une page, publier un premier contenu…",
        edit: "Modifier le micro-test",
      },
      title: "Questions",
      intro:
        "Les questions sont posées une par une, dans cet ordre. Visez 3 à 5 questions courtes : le testeur répond avec des boutons dans Discord, ou sur une page web.",
      summary: {
        none: "Aucune question pour l'instant.",
        one: "1 question",
        many: "{count} questions",
      },
      empty: "Ajoutez une question, ou insérez une question type depuis la banque.",
      add: "Ajouter une question",
      fromBank: "Insérer depuis la banque",
      sentNotice:
        "Ce micro-test a déjà été envoyé. Vos modifications ne s'appliquent qu'aux prochaines réponses : les réponses déjà reçues gardent la question telle qu'elle a été posée.",
      card: {
        position: "Q{position}",
        optional: "Facultative",
        answersOne: "1 réponse",
        answersMany: "{count} réponses",
        version: "Version {version}",
        move: "Déplacer « {title} »",
        edit: "Modifier",
        editLabel: "Modifier « {title} »",
        remove: "Supprimer",
        removeLabel: "Supprimer « {title} »",
      },
      form: {
        addTitle: "Nouvelle question",
        editTitle: "Modifier la question",
        description: "Choisissez le type de réponse attendu, puis rédigez la question.",
        fields: {
          type: { label: "Type de réponse" },
          prompt: {
            label: "Question",
            hint: "Courte et précise, une seule chose à la fois. {max} caractères au plus.",
          },
          options: {
            label: "Choix proposés",
            hint: "De {min} à {max} choix, {optionMax} caractères chacun au plus.",
            item: "Choix {position}",
            add: "Ajouter un choix",
            remove: "Retirer le choix {position}",
          },
          required: {
            label: "Réponse obligatoire",
            hint: "Sinon, le testeur peut passer la question.",
          },
        },
        typeLocked: "Cette question a déjà des réponses : son type ne peut plus changer.",
        submitAdd: "Ajouter la question",
        submitEdit: "Enregistrer",
        submitting: "Enregistrement…",
        cancel: "Annuler",
        errors: {
          invalidType: "Choisissez un type de réponse.",
          required: "Ce champ est obligatoire.",
          tooLong: "{max} caractères au plus.",
          tooFewOptions: "Proposez au moins {min} choix.",
          tooManyOptions: "{max} choix au plus.",
          optionTooLong: "Un choix fait plus de {optionMax} caractères.",
          duplicateOptions: "Deux choix sont identiques.",
          typeLocked: "Cette question a déjà des réponses : son type ne peut plus changer.",
        },
      },
      remove: {
        title: "Supprimer « {title} » ?",
        deleteBody: "Cette question n'a encore aucune réponse : elle sera supprimée.",
        archiveBody:
          "Cette question a déjà des réponses. Elle sera archivée : elle ne sera plus posée, mais ses réponses restent dans les résultats.",
        confirmDelete: "Supprimer",
        confirmArchive: "Archiver",
        cancel: "Annuler",
      },
      toasts: {
        added: "Question ajoutée.",
        saved: "Question enregistrée.",
        inserted: "Question type ajoutée. Vous pouvez la modifier.",
        deleted: "Question supprimée.",
        archived: "Question archivée.",
        reorderFailed:
          "L'ordre n'a pas pu être enregistré : les questions ont changé entre-temps. La page a été rechargée.",
        notFound: "Cette question n'existe plus. La page a été rechargée.",
      },
      archived: {
        title: "Questions archivées",
        hint: "Elles ne sont plus posées. Leurs réponses restent dans les résultats.",
      },
    },
    // Section « Documents » de la page d'un micro-test (#83).
    resources: {
      title: "Documents",
      intro:
        "Des liens (maquette, Google Doc, page à tester) ou des fichiers (PDF, image) que le testeur ouvre avec ce micro-test. {max} documents au plus.",
      empty: "Aucun document.",
      addLink: "Ajouter un lien",
      addFile: "Joindre un fichier",
      kinds: { LINK: "Lien", FILE: "Fichier" },
      types: {
        "application/pdf": "PDF",
        "image/png": "PNG",
        "image/jpeg": "JPEG",
        "image/webp": "WebP",
      },
      size: { kb: "{value} Ko", mb: "{value} Mo" },
      open: "Ouvrir",
      openLabel: "Ouvrir « {label} »",
      move: "Déplacer « {label} »",
      remove: "Retirer",
      removeLabel: "Retirer « {label} »",
      form: {
        linkTitle: "Ajouter un lien",
        linkDescription: "Le testeur l'ouvrira dans un nouvel onglet.",
        fileTitle: "Joindre un fichier",
        fileDescription: "PDF, PNG, JPEG ou WebP, {max} au plus. Le fichier est gardé sur Pipette.",
        url: { label: "Adresse", placeholder: "https://…" },
        file: { label: "Fichier" },
        label: {
          label: "Libellé (facultatif)",
          hint: "Ce que le testeur voit, ex. « Maquette de l'accueil ». Sinon : l'adresse ou le nom du fichier.",
        },
        submit: "Ajouter",
        submitting: "Envoi…",
        cancel: "Annuler",
      },
      errors: {
        labelTooLong: "Le libellé fait plus de {max} caractères.",
        urlRequired: "Indiquez l'adresse du lien.",
        urlInvalid: "Adresse invalide : elle doit commencer par https:// ou http://.",
        urlTooLong: "Adresse trop longue.",
        fileRequired: "Choisissez un fichier.",
        fileTooLarge: "Fichier trop lourd : {max} au plus.",
        fileType: "Ce type de fichier n'est pas accepté : PDF, PNG, JPEG ou WebP seulement.",
        tooMany: "Ce micro-test a déjà {max} documents. Retirez-en un pour en ajouter un autre.",
      },
      toasts: {
        added: "Document ajouté.",
        removed: "Document retiré.",
        notFound: "Ce micro-test ou ce document n'existe plus. La page a été rechargée.",
        reorderFailed:
          "L'ordre n'a pas pu être enregistré : les documents ont changé entre-temps. La page a été rechargée.",
      },
    },
    // Fenêtre « Insérer depuis la banque ».
    questionBank: {
      title: "Banque de questions types",
      description:
        "Une question insérée est ajoutée à la fin du micro-test. C'est une copie : vous pouvez la modifier.",
      insert: "Insérer",
      insertLabel: "Insérer « {prompt} »",
      categories: {
        ease: "Facilité",
        satisfaction: "Satisfaction",
        recommendation: "Recommandation",
        understanding: "Compréhension",
        feedback: "Retours libres",
        context: "Contexte",
      },
    },
    // Libellés des statuts (StatusBadge). Clés = valeurs des enums Prisma.
    status: {
      tester: {
        INVITED: "Invité",
        ACTIVE: "Actif",
        PAUSED: "En pause",
        INACTIVE: "Inactif",
        UNREACHABLE: "Injoignable",
        OPTED_OUT: "Désinscrit",
      },
      assignment: {
        SCHEDULED: "Planifié",
        SENT: "Envoyé",
        IN_PROGRESS: "En cours",
        COMPLETED: "Terminé",
        SKIPPED: "Ignoré",
      },
      // État calculé (pas un statut enregistré) : envoyé, pas fini, première relance due.
      late: "En retard",
      campaign: {
        DRAFT: "Brouillon",
        ACTIVE: "En cours",
        PAUSED: "En pause",
        DONE: "Terminée",
      },
    },
    // Interrupteur de thème (W19).
    theme: {
      dark: "Mode sombre",
      toLight: "Passer en mode clair",
      toDark: "Passer en mode sombre",
    },
    // Page d'accueil publique (W18).
    home: {
      cta: "Accéder à mon espace",
      nav: {
        signIn: "Se connecter",
        space: "Mon espace",
      },
      hero: {
        intro:
          "Décrivez votre produit : l'IA prépare un plan de test et le découpe en micro-tests de 5 minutes. Ils partent à vos testeurs sur Discord ou par email, au rythme que vous choisissez, et ceux qui oublient sont relancés. Toutes les réponses arrivent ici.",
        hint: "Gratuit pour commencer, sans carte bancaire.",
        devLogin: "Connexion de développement",
      },
      // Aperçu illustratif d'un micro-test reçu dans Discord (exemple fictif).
      preview: {
        label: "Exemple de micro-test reçu par un testeur dans Discord",
        bot: "Pipette",
        badge: "APP",
        time: "Aujourd'hui à 10:42",
        intro: "Micro-test 2 sur 4 · environ 5 minutes",
        question: "Sur 5, à quel point l'inscription a-t-elle été facile ?",
        answered: "✅ Ta réponse : 4",
        next: "Qu'est-ce qui t'a bloqué, s'il y a eu quelque chose ?",
        reply: "✏️ Répondre",
      },
      steps: {
        title: "Comment ça marche",
        describe: {
          title: "Décrivez votre produit",
          body: "Un nom, une description, un lien. L'IA en tire un plan de test, que vous relisez et modifiez librement.",
        },
        split: {
          title: "Découpez en micro-tests",
          body: "3 à 5 questions par micro-test, environ 5 minutes : notes, choix, oui ou non, texte libre.",
        },
        send: {
          title: "Les envois se font tout seuls",
          body: "Un micro-test à la fois, sur Discord ou par email, au rythme choisi. Les testeurs silencieux sont relancés.",
        },
        follow: {
          title: "Suivez les réponses",
          body: "Progression de chaque testeur, réponses regroupées par question, export CSV.",
        },
      },
      testers: {
        title: "Et vos testeurs ?",
        body: "Pas de compte à créer : ils rejoignent votre campagne avec leur compte Discord ou leur adresse email, et donnent leur accord avant de recevoir le premier micro-test. Ils répondent dans la conversation ou sur une page web, peuvent vous poser une question, faire une pause ou arrêter à tout moment.",
      },
      plans: {
        title: "Offres",
        freeHint: "Pour essayer avec quelques testeurs.",
        proHint: "Pour mener plusieurs campagnes en parallèle.",
      },
      footer: {
        privacy: "Confidentialité",
      },
    },
    // Page /design : vitrine des composants (outil interne de l'équipe).
    design: {
      title: "Design system",
      intro: "Tous les composants de base et leurs variantes. Référence : docs/design.md.",
      sections: {
        colors: "Couleurs",
        typography: "Typographie",
        buttons: "Boutons",
        fields: "Champs",
        cards: "Cartes",
        badges: "Badges",
        testerStatus: "Statuts testeur",
        assignmentStatus: "Statuts des micro-tests envoyés",
        dialog: "Fenêtre de dialogue",
        toast: "Notifications",
      },
      sample: {
        heading: "Lancer la campagne",
        body: "Le corps de texte fait 14 px, avec un interlignage de 1,5.",
        small: "Texte secondaire, 12 px.",
        code: "Code d'invitation : MB-7Q4K-2XZ",
        button: "Générer le corpus",
        secondary: "Annuler",
        outline: "Exporter en CSV",
        ghost: "Voir plus",
        destructive: "Supprimer le testeur",
        link: "Voir la campagne",
        disabled: "Indisponible",
        label: "Nom de la campagne",
        placeholder: "Appli de covoiturage",
        textareaLabel: "Description du produit",
        textareaPlaceholder: "Décrivez votre produit en quelques phrases…",
        invalidLabel: "Lien du produit",
        invalidHint: "Saisissez une adresse qui commence par https://",
        cardTitle: "Appli de covoiturage",
        cardDescription: "12 testeurs · 3 micro-tests",
        cardBody: "Taux de complétion : 68 %. Prochain envoi dans 2 jours.",
        badge: "Nouveau",
        dialogOpen: "Supprimer un testeur",
        dialogTitle: "Supprimer les données d'Alice ?",
        dialogBody:
          "Ses réponses et son historique seront supprimés définitivement. Cette action est irréversible.",
        dialogConfirm: "Supprimer",
        toastSuccess: "Afficher un succès",
        toastSuccessMessage: "Campagne lancée.",
        toastError: "Afficher une erreur",
        toastErrorMessage: "Le testeur a fermé ses MP. On lui a envoyé le lien par email.",
      },
    },
    signIn: {
      title: "Connexion",
      intro:
        "Connectez-vous avec votre compte Discord pour créer vos campagnes et suivre les réponses de vos testeurs.",
      button: "Se connecter avec Discord",
      // Codes d'erreur renvoyés par Auth.js dans ?error=
      errors: {
        AccessDenied: "Vous avez refusé l'accès à Discord. Réessayez pour vous connecter.",
        Configuration:
          "La connexion avec Discord est mal configurée. Réessayez plus tard ou contactez-nous.",
        generic: "La connexion a échoué. Réessayez.",
      },
      // Connexion de développement : affichée seulement en local (next dev), jamais en production.
      dev: {
        title: "Connexion de développement",
        intro:
          "Visible seulement en local. Connectez-vous sous l'identité d'un porteur de la base locale, sans Discord.",
        as: "Se connecter en tant que {name}",
        empty:
          "Aucun porteur dans la base locale. Lancez pnpm db:seed pour créer les données de démo.",
      },
    },
    header: {
      nav: "Navigation principale",
      campaigns: "Mes campagnes",
      inbox: "Boîte de réception",
      inboxCount: "{count} en attente",
      plan: "Mon offre",
      avatarAlt: "Avatar de {name}",
      signOut: "Se déconnecter",
    },
    campaigns: {
      title: "Mes campagnes",
      new: "Nouvelle campagne",
      empty: "Vous n'avez pas encore de campagne.",
      emptyHint:
        "Créez votre première campagne : décrivez votre produit, puis préparez les micro-tests à envoyer à vos testeurs.",
      columns: {
        name: "Campagne",
        status: "Statut",
        testers: "Testeurs",
        deadline: "Date limite",
        createdAt: "Créée le",
      },
      noDeadline: "Aucune",
    },
    // « Générer avec l'IA » (corpus vide).
    generation: {
      open: "Générer avec l'IA",
      title: "Générer le corpus avec l'IA",
      description:
        "L'IA prépare un plan de test à partir de la description de votre produit et de vos consignes : des micro-tests avec leurs questions. C'est un brouillon : vous pourrez tout relire et modifier.",
      source: "Description du produit utilisée",
      editHint: "Elle se modifie dans les réglages de la campagne.",
      // Réglages pour guider l'IA (W21).
      guidance: {
        notes: {
          label: "Consignes pour l'IA",
          placeholder:
            "Ex. : Concentrez-vous sur la réservation d'un trajet. Nos testeurs sont des étudiants qui découvrent l'appli. Pas de question sur le paiement.",
          hint: "Ce qu'il faut tester en priorité, le public, les scénarios, ce qu'il faut éviter…",
        },
        count: {
          label: "Nombre de micro-tests",
          auto: "Automatique ({min} à {max})",
        },
        minutes: {
          label: "Durée visée par micro-test (min)",
        },
        types: {
          label: "Types de question autorisés",
        },
        tone: {
          label: "Ton avec les testeurs",
          tu: "Tutoiement (comme le bot)",
          vous: "Vouvoiement",
        },
        errors: {
          tooLong: "{max} caractères au plus.",
          notANumber: "Saisissez un nombre entier.",
          outOfRange: "Entre {min} et {maxMinutes} minutes.",
          noType: "Cochez au moins un type de question.",
          invalid: "Valeur non reconnue.",
        },
      },
      duration: "La génération prend en général moins d'une minute.",
      submit: "Générer le corpus",
      pending: "Génération en cours… Vous pouvez rester sur cette page.",
      cancel: "Annuler",
      done: "Brouillon généré : {count} micro-tests. Relisez-les et modifiez-les avant de lancer la campagne.",
      // Régénérer un corpus existant (W25).
      regenerate: {
        open: "Régénérer avec l'IA",
        title: "Régénérer le corpus avec l'IA",
        warning:
          "Le corpus actuel ({count} micro-tests) sera remplacé par le nouveau brouillon. Les micro-tests jamais envoyés sont supprimés ; ceux déjà envoyés sont archivés, avec les réponses reçues. Rien ne change si la génération échoue.",
        confirm: "Je comprends, remplacer le corpus",
        submit: "Régénérer le corpus",
        done: "Corpus régénéré : {count} micro-tests. {archived} ancien(s) archivé(s) avec leurs réponses.",
      },
      errors: {
        invalidOutput:
          "L'IA n'a pas produit un corpus utilisable, même après un second essai. Réessayez, ou précisez la description du produit.",
        refused:
          "L'IA a refusé de traiter cette description. Reformulez-la, ou créez les micro-tests à la main.",
        unavailable:
          "Le service d'IA ne répond pas pour le moment. Réessayez dans quelques minutes.",
        notEmpty:
          "Ce corpus contient déjà des micro-tests : la génération ne fonctionne que sur un corpus vide.",
        notFound: "Cette campagne n'existe plus.",
      },
    },
    // Page de création d'un micro-test (W23).
    microTestNew: {
      title: "Nouveau micro-test",
      back: "Corpus",
      intro:
        "Construisez le micro-test en entier : ce que le testeur doit faire, puis ses questions. Elles lui sont posées une par une, dans cet ordre.",
      starters: {
        title: "Partir d'un modèle",
        hint: "Un modèle remplace les questions ci-dessous. Vous pourrez tout modifier.",
        applied: "Modèle « {name} » appliqué.",
        blank: { name: "Vide", description: "Je pars de zéro." },
        quick: { name: "Avis rapide", description: "Une note, un oui/non et un commentaire." },
        quiz: { name: "QCM", description: "Des questions à choix unique ou multiple." },
        ratings: { name: "Notes", description: "Trois notes de 1 à 5." },
        open: { name: "Questionnaire libre", description: "Des réponses en texte libre." },
      },
      // Générer le micro-test avec l'IA (W25).
      ai: {
        title: "Générer ce micro-test avec l'IA",
        hint: "Dites ce que ce micro-test doit couvrir : l'IA remplit le brouillon ci-dessous (il remplace ce qui y est), sans répéter vos autres micro-tests. Vous relisez avant de créer. Compte comme une opération IA.",
        placeholder:
          "Ex. : Le paiement d'une réservation, sur mobile. Une question sur la confiance.",
        submit: "Générer le brouillon",
        pending: "Génération en cours… Cela peut prendre une minute.",
        done: "Brouillon rempli par l'IA : relisez-le, puis créez le micro-test.",
      },
      task: "Le micro-test",
      questions: {
        title: "Questions",
        count: "{count} sur {max} au plus · 3 à 5 conseillées",
        empty:
          "Aucune question pour l'instant. Ajoutez-en avec les boutons ci-dessous, ou partez d'un modèle.",
        add: "Ajouter une question",
        fromBank: "Depuis la banque",
        bankTitle: "Banque de questions types",
        bankDescription: "La question est copiée dans le micro-test : vous pourrez la modifier.",
        number: "Question {position}",
        moveUp: "Monter la question {position}",
        moveDown: "Descendre la question {position}",
        remove: "Retirer la question {position}",
        tooMany: "{max} questions au plus.",
      },
      submit: "Créer le micro-test",
      submitting: "Création…",
      cancel: "Annuler",
      created: "Micro-test « {title} » créé.",
      errors: {
        invalid: "Certains champs sont à corriger : ils sont signalés ci-dessus.",
        notFound: "Cette campagne n'existe plus.",
      },
    },
    // Import d'un plan de test existant (W22).
    import: {
      open: "Importer un fichier",
      title: "Importer votre plan de test",
      description:
        "Vous avez déjà vos questions dans un tableur ou un document ? Déposez-le : l'IA reprend vos tâches et vos questions et les range en micro-tests. C'est un brouillon : vous pourrez tout relire et modifier.",
      file: {
        label: "Fichier",
        hint: "Excel (.xlsx), CSV, Word (.docx), PDF ou texte, {max} Mo au plus. Une ligne ou un paragraphe par question, c'est l'idéal.",
      },
      notesPlaceholder:
        "Ex. : La colonne B contient le type de question. Ignorez l'onglet « Archives ».",
      privacy: "Le fichier est lu puis oublié : il n'est pas conservé.",
      submit: "Importer",
      pending: "Lecture et rangement en cours… Cela peut prendre une minute.",
      done: "Plan importé : {count} micro-tests. Relisez-les et modifiez-les avant de lancer la campagne.",
      truncated:
        "Le document était très long : seul son début a été lu. Vérifiez qu'il ne manque rien, ou importez-le en plusieurs fois.",
      errors: {
        noFile: "Choisissez un fichier.",
        unsupported:
          "Ce format n'est pas pris en charge. Enregistrez votre fichier en .xlsx, .csv, .docx, .pdf ou .txt, puis réessayez.",
        tooLarge:
          "Le fichier dépasse {max} Mo. Retirez les images ou les onglets inutiles, ou découpez-le.",
        empty:
          "Aucun texte trouvé dans ce fichier. S'il s'agit d'un PDF scanné, exportez plutôt le document d'origine.",
        unreadable:
          "Ce fichier n'a pas pu être lu : il est peut-être protégé par un mot de passe ou abîmé. Enregistrez-le à nouveau, puis réessayez.",
        invalidOutput:
          "L'IA n'a pas réussi à ranger ce plan en micro-tests, même après un second essai. Réessayez, ou simplifiez le document.",
        refused:
          "L'IA a refusé de traiter ce document. Vérifiez son contenu, ou créez les micro-tests à la main.",
        unavailable:
          "Le service d'IA ne répond pas pour le moment. Réessayez dans quelques minutes.",
        notEmpty:
          "Ce corpus contient déjà des micro-tests : l'import ne fonctionne que sur un corpus vide.",
        notFound: "Cette campagne n'existe plus.",
        quotaReached: "Vous avez atteint votre quota d'opérations IA ce mois-ci.",
      },
    },
    // Découpage du corpus en micro-tests par l'IA (W6).
    split: {
      open: "Découper avec l'IA",
      title: "Découper le corpus en micro-tests",
      description:
        "L'IA range vos questions dans des micro-tests d'environ 5 minutes, de 3 à 5 questions chacun. Elle ne modifie pas vos questions, et rien ne change avant que vous appliquiez le découpage.",
      scope: "{count} questions à répartir, dans {microTests} micro-tests.",
      kept: "Les micro-tests déjà envoyés à des testeurs ne changent pas ({count}).",
      tooFew:
        "Il faut au moins 3 questions dans des micro-tests pas encore envoyés pour pouvoir découper.",
      duration: "Le découpage prend en général moins d'une minute.",
      submit: "Proposer un découpage",
      retry: "Proposer un autre découpage",
      pending: "Découpage en cours… Vous pouvez rester sur cette page.",
      before: "Avant",
      after: "Après",
      microTestMeta: "{count} questions · {minutes} min",
      microTestCount: "{count} questions",
      apply: "Appliquer le découpage",
      applying: "Application…",
      cancel: "Annuler",
      reviewHint:
        "Après application, vous pourrez renommer, réordonner et modifier chaque micro-test dans l'éditeur.",
      done: "Corpus découpé : {count} micro-tests. Relisez-les avant de lancer la campagne.",
      errors: {
        invalidOutput:
          "L'IA n'a pas produit un découpage utilisable, même après un second essai. Réessayez.",
        refused: "L'IA a refusé de traiter ce corpus. Découpez-le à la main dans l'éditeur.",
        unavailable:
          "Le service d'IA ne répond pas pour le moment. Réessayez dans quelques minutes.",
        tooFewQuestions:
          "Il faut au moins 3 questions dans des micro-tests pas encore envoyés pour pouvoir découper.",
        notFound: "Cette campagne n'existe plus.",
        invalid: "Ce découpage n'est pas valide. Demandez-en un nouveau.",
        changed:
          "Le corpus a changé depuis la proposition (question ajoutée ou supprimée, micro-test envoyé). Demandez un nouveau découpage.",
      },
    },
    // Page d'une campagne : en-tête et onglets.
    campaign: {
      back: "Mes campagnes",
      tabs: {
        label: "Sections de la campagne",
        dashboard: "Tableau de bord",
        results: "Réponses",
        corpus: "Corpus",
        settings: "Réglages",
      },
      // Lancer, mettre en pause, reprendre, terminer (W7).
      actions: {
        label: "Actions sur la campagne",
        launch: "Lancer la campagne",
        pause: "Mettre en pause",
        resume: "Reprendre",
        finish: "Terminer",
        cancel: "Annuler",
        confirm: {
          launch: {
            title: "Lancer la campagne ?",
            description:
              "Les testeurs qui ont donné leur accord recevront le premier micro-test, puis les suivants au rythme choisi. Vous pourrez encore modifier les micro-tests pas encore envoyés.",
            submit: "Lancer",
          },
          finish: {
            title: "Terminer la campagne ?",
            description:
              "Plus aucun micro-test ni relance ne partira, et c'est définitif. Les réponses déjà reçues restent consultables.",
            submit: "Terminer la campagne",
          },
        },
        done: {
          launch: "Campagne lancée.",
          pause: "Campagne en pause : aucun envoi ni relance jusqu'à la reprise.",
          resume: "Campagne reprise : les envois en attente vont partir.",
          finish: "Campagne terminée.",
        },
        cannotLaunch: "La campagne ne peut pas encore être lancée :",
        launchErrors: {
          noMicroTests: "Ajoutez au moins un micro-test dans le Corpus.",
          emptyMicroTest: "Le micro-test « {title} » n'a aucune question.",
          emptyQuestion: "Le micro-test « {title} » contient une question vide.",
          deadlinePassed:
            "La date limite est passée. Créez une nouvelle campagne avec une date à venir.",
        },
        notAllowed: "Cette action n'est plus possible : la page a été mise à jour.",
        notFound: "Cette campagne n'existe plus.",
      },
    },
    // Onglet « Tableau de bord » : progression par testeur (W9).
    dashboard: {
      title: "Progression des testeurs",
      completion: {
        label: "Taux de complétion",
        value: "{percent} %",
        detail:
          "{completed} micro-tests terminés sur {expected} attendus (testeurs désinscrits exclus).",
        none: "—",
        noneDetail: "Le taux apparaîtra quand la campagne aura des testeurs et des micro-tests.",
      },
      testers: {
        label: "Testeurs",
        total: "{count} au total",
      },
      late: {
        label: "En retard",
        none: "Aucun testeur en retard.",
        one: "1 testeur n'a pas répondu à temps : la relance est due.",
        many: "{count} testeurs n'ont pas répondu à temps : la relance est due.",
      },
      matrix: {
        caption: "Avancement de chaque testeur, micro-test par micro-test",
        tester: "Testeur",
        progress: "Terminés",
        progressValue: "{completed} / {total}",
        column: "N° {position}",
        notAssigned: "Pas encore attribué",
      },
      empty: "Aucun testeur pour l'instant. Partagez le lien d'invitation de l'onglet Réglages.",
      noMicroTests: "Ajoutez des micro-tests dans l'onglet Corpus pour suivre la progression.",
      refresh: {
        updated: "Mis à jour à {time}",
        auto: "Actualisé automatiquement toutes les 30 secondes.",
      },
      // Suppression RGPD des données d'un testeur (W17).
      deleteTester: {
        button: "Supprimer les données",
        label: "Supprimer les données de {name}",
        title: "Supprimer les données de {name} ?",
        body: "Ses réponses, ses questions et son historique d'envois seront supprimés définitivement, et il ne recevra plus rien. Cette action est irréversible.",
        confirm: "Supprimer définitivement",
        cancel: "Annuler",
        deleted: "Les données de {name} ont été supprimées.",
        notFound: "Ce testeur n'existe plus.",
      },
      // « Relancer maintenant » : la relance suivante part tout de suite (#26).
      remind: {
        button: "Relancer maintenant",
        label: "Relancer {name} maintenant",
        sent: "Relance envoyée à {name}.",
        // Mention sous le statut du testeur : relances reçues pour le micro-test en cours.
        countOne: "Relancé 1 fois",
        countMany: "Relancé {count} fois",
        // Refus : la page n'était plus à jour.
        notOpen: "{name} n'a plus de micro-test en cours.",
        testerUnavailable: "{name} ne peut pas être relancé dans son statut actuel.",
        campaignClosed: "La campagne n'est pas en cours : aucune relance ne part.",
        maxReached: "{name} a déjà reçu ses deux relances pour ce micro-test.",
        notFound: "Ce testeur n'existe plus.",
        error: "La relance n'a pas pu être envoyée. Réessayez dans quelques instants.",
      },
    },
    // Onglet « Réponses » : réponses par question (W10).
    results: {
      title: "Réponses par question",
      intro:
        "Les réponses sont regroupées question par question. Si vous avez modifié une question en cours de campagne, chaque version a ses propres résultats.",
      empty:
        "Aucune réponse pour l'instant. Elles apparaîtront ici dès que les testeurs auront répondu.",
      noQuestions: "Ce micro-test n'a pas de question.",
      microTestArchived: "Micro-test supprimé (réponses conservées)",
      questionArchived: "Question supprimée (réponses conservées)",
      noAnswer: "Pas encore de réponse.",
      answers: {
        one: "1 réponse",
        many: "{count} réponses",
      },
      skipped: {
        one: "1 passée",
        many: "{count} passées",
      },
      versions: {
        current: "Version actuelle",
        previous: "Version {version}",
        previousPrompt: "Posée ainsi : « {prompt} »",
        note: "Question modifiée en cours de campagne : les résultats de chaque version sont séparés.",
      },
      rating: {
        mean: "Moyenne",
        meanValue: "{mean} / 5",
        none: "—",
        scale: "Note {rating}",
      },
      valueLabel: "{count} ({percent} %)",
      multiHint: "Plusieurs choix possibles : chaque part est calculée sur {count} répondants.",
      yes: "Oui",
      no: "Non",
      table: {
        caption: "Répartition des réponses : {prompt}",
        answer: "Réponse",
        count: "Nombre",
        share: "Part",
      },
      export: {
        button: "Exporter en CSV",
        hint: "Une ligne par réponse, avec la question telle qu'elle a été posée. S'ouvre dans Excel ou LibreOffice.",
        headers: {
          tester: "Testeur",
          microTest: "Micro-test",
          question: "Question (telle que posée)",
          type: "Type",
          version: "Version",
          answer: "Réponse",
          skipped: "Passée",
          channel: "Canal",
          date: "Date (heure de Paris)",
        },
        skippedYes: "oui",
        channels: {
          DISCORD: "Discord",
          WEB: "Page web",
        },
      },
      text: {
        label: "Réponses libres",
        pageInfo: "Réponses {from} à {to} sur {total}",
        newer: "Plus récentes",
        older: "Plus anciennes",
      },
    },
    // Boîte de réception : questions des testeurs (W12).
    inbox: {
      title: "Boîte de réception",
      intro:
        "Les questions que vos testeurs vous posent arrivent ici. Votre réponse leur est envoyée là où ils reçoivent les micro-tests : en message privé sur Discord, ou par email.",
      filters: {
        label: "Filtrer les questions",
        campaign: "Campagne",
        allCampaigns: "Toutes les campagnes",
        state: "État",
        apply: "Filtrer",
      },
      states: {
        open: "En attente",
        answered: "Répondues",
        all: "Toutes",
      },
      empty: {
        open: "Aucune question en attente. Tout est à jour !",
        answered: "Aucune question répondue pour l'instant.",
        all: "Aucune question pour l'instant.",
      },
      from: "{tester} · {campaign}",
      askedAt: "Posée le {date}",
      repliedAt: "Répondu le {date}",
      yourReply: "Votre réponse",
      reply: {
        label: "Répondre à {tester}",
        hint: "Envoyée au testeur sur Discord ou par email. {max} caractères au plus.",
        submit: "Envoyer la réponse",
        submitting: "Envoi…",
        sent: "Réponse envoyée à {tester}.",
        errors: {
          required: "Écrivez une réponse.",
          tooLong: "{max} caractères au plus.",
          alreadyAnswered: "Cette question a déjà reçu une réponse (dans un autre onglet ?).",
          notFound: "Cette question n'existe plus.",
          failed: "La réponse n'a pas pu être envoyée. Réessayez dans un instant.",
        },
      },
      optedOut: "Ce testeur s'est désinscrit : la réponse ne lui sera pas envoyée.",
    },
    // Page web de secours du testeur /t/<jeton> (W13). Vouvoiement, comme le reste du site.
    testerPage: {
      title: "Répondre au micro-test",
      context: "{campaign} · micro-test {number} sur {count}",
      hello: "Bonjour {name} !",
      product: "Ouvrir le produit",
      instructions: "À faire avant de répondre",
      required: "obligatoire",
      optional: "facultative",
      alreadyAnswered: "Déjà répondue : {value}",
      skipped: "passée",
      yes: "Oui",
      no: "Non",
      ratingScale: "De 1 à 5",
      documents: "Documents",
      documentFile: "Fichier {type}, {size}",
      documentLink: "Lien",
      submit: "Envoyer mes réponses",
      submitting: "Envoi…",
      errorSummary: "Certaines réponses manquent ou ne conviennent pas : voir en rouge.",
      stale:
        "Le micro-test a été mis à jour pendant que vous répondiez. Vérifiez les questions, puis renvoyez.",
      errors: {
        required: "Cette question est obligatoire.",
        outOfRange: "Choisissez une des réponses proposées.",
        tooLong: "{max} caractères au plus.",
        wrongKind: "Cette réponse n'est pas valide.",
      },
      invalid: {
        title: "Lien invalide ou expiré",
        body: "Ce lien ne fonctionne plus. Reprenez le dernier message reçu, dans Discord ou par email : chaque micro-test et chaque relance contient un lien à jour.",
      },
      optedOut: {
        title: "Vous avez quitté cette campagne",
        body: "Vous ne recevez plus de micro-tests. Merci pour votre aide !",
      },
      notSent: {
        title: "Ce micro-test n'est pas encore ouvert",
        body: "Vous le recevrez au bon moment.",
      },
      completed: {
        title: "Merci !",
        body: "Vos réponses sont enregistrées.",
        next: "Le prochain micro-test arrivera dans Discord le {date}.",
        nextByEmail: "Le prochain micro-test arrivera par email le {date}.",
        last: "C'était le dernier micro-test de la campagne. Merci pour votre aide !",
        // Lien d'un micro-test terminé, rouvert alors que le suivant est déjà reçu.
        started: "Le micro-test suivant vous attend déjà.",
        // Il en reste un, mais son envoi tomberait après la date limite.
        tooLate:
          "Le micro-test suivant devait partir après la fin de la campagne : vous pouvez le faire maintenant.",
        // Testeur par email (#107) : sans attendre le délai, comme ⏭️ dans Discord.
        startNext: "Faire le suivant maintenant",
      },
      // Sous la page d'un testeur par email : les options des boutons Discord.
      participation: "Ma participation : pause, question, arrêt",
    },
    // Page « Ma participation » d'un testeur par email (#107).
    participation: {
      title: "Ma participation",
      heading: "Votre participation à « {campaign} »",
      by: "Proposé par {owner}",
      hello: "Bonjour {name} !",
      product: "Voir le produit",
      about: "À propos du projet",
      invalid: {
        title: "Lien invalide ou expiré",
        body: "Ce lien ne fonctionne plus. Reprenez le dernier email reçu : chacun contient un lien à jour. Si vos données ont été supprimées, il n'y a plus rien à faire ici.",
      },
      consent: {
        title: "Voulez-vous participer ?",
        durationOne: "Le test tient en 1 micro-test d'environ {minutes} min.",
        durationMany:
          "Le test se fait en {count} micro-tests d'environ {minutes} min chacun, envoyés un par un par email.",
        deadline: "Jusqu'au {date}.",
        data: "Nous enregistrons le nom et l'adresse que vous avez donnés, puis vos réponses et vos questions. Le porteur du projet voit votre nom, vos réponses et vos questions, jamais votre adresse.",
        privacy: "Lire la page de confidentialité",
        accept: "J'accepte de participer",
        refuse: "Je refuse",
      },
      over: "Cette campagne est terminée : plus aucun micro-test ne sera envoyé. Merci !",
      campaignPaused:
        "Le porteur a mis la campagne en pause : les envois reprendront quand il la relancera.",
      progress: {
        title: "Où vous en êtes",
        done: "Micro-tests terminés : {completed} sur {total}.",
        current: "En cours : « {title} ».",
        resume: "Répondre au micro-test",
        next: "Prochain micro-test : par email, le {date}.",
        soon: "Prochain micro-test : par email, dans quelques minutes.",
        startNext: "Commencer maintenant",
        allDone: "Vous avez tout terminé. Merci pour votre aide !",
        deadline: "La campagne dure jusqu'au {date}.",
        noDeadline: "La campagne n'a pas de date limite.",
      },
      // Phrase sous le statut du testeur, quand il ne reçoit plus rien.
      state: {
        PAUSED:
          "Vous êtes en pause : aucun micro-test ni rappel ne part. Reprenez quand vous voulez.",
        INACTIVE:
          "Sans réponse de votre part après deux rappels, nous avons arrêté les envois. Reprenez quand vous voulez.",
      },
      options: {
        title: "Vos options",
        pause: "Faire une pause",
        resume: "Reprendre",
        question: "Poser une question",
        stop: "Quitter la campagne",
      },
      // Demande de confirmation, en haut de la page (lien d'un email ou d'une option).
      confirm: {
        cancel: "Annuler",
        pause: {
          title: "Faire une pause ?",
          body: "Vous ne recevrez plus ni micro-test ni rappel jusqu'à ce que vous repreniez. Vous pouvez quand même finir le micro-test en cours.",
          submit: "Mettre en pause",
        },
        resume: {
          title: "Reprendre les micro-tests ?",
          body: "Les micro-tests et les rappels arriveront de nouveau par email.",
          submit: "Reprendre",
        },
        stop: {
          title: "Quitter la campagne ?",
          body: "Vous ne recevrez plus aucun email de cette campagne, et vous ne pourrez pas vous y réinscrire. Vos réponses déjà envoyées sont gardées, sauf si vous demandez leur suppression.",
          submit: "Quitter définitivement",
        },
        unavailable: {
          pause: "Vous êtes déjà en pause, ou les envois sont arrêtés.",
          resume: "Rien à reprendre : vous recevez déjà les micro-tests.",
        },
      },
      question: {
        title: "Poser une question à {owner}",
        label: "Votre question",
        hint: "La réponse arrivera par email. {max} caractères au plus.",
        submit: "Envoyer la question",
        submitting: "Envoi…",
        errors: {
          required: "Écrivez votre question.",
          tooLong: "{max} caractères au plus.",
        },
      },
      outcome: {
        accepted: "Merci, votre participation est confirmée !",
        paused: "Vous êtes en pause.",
        resumed: "C'est reparti ! Les micro-tests arriveront de nouveau par email.",
        asked: "Question envoyée. La réponse arrivera par email.",
        notAllowed: "Cette action n'est plus possible. Voici où vous en êtes.",
        nothingNext: "Aucun micro-test à faire pour le moment.",
      },
      stopped: {
        title: "Vous avez quitté cette campagne",
        body: "Vous ne recevrez plus d'email de « {campaign} ». Merci pour votre aide ! Pour faire supprimer vos données, adressez-vous au porteur du projet ou à l'équipe de la plateforme.",
      },
    },
    // Page admin /admin (W16) : coûts IA et envois échoués.
    admin: {
      title: "Admin",
      subtitle: "Coûts IA et suivi des envois, tous porteurs confondus.",
      back: "Espace porteur",
      link: "Admin",
      totals: {
        label: "Chiffres clés",
        cost: "Coût IA total",
        costDetail: "{calls} appels depuis le début",
        month: "Coût IA ce mois-ci",
        monthDetail: "{calls} appels",
        failed: "Envois échoués",
        failedDetail: "dont {count} ces {days} derniers jours",
      },
      costs: {
        title: "Coût IA par mois et par porteur",
        empty: "Aucun appel IA enregistré.",
        monthTotal: "Total du mois",
        columns: {
          owner: "Porteur",
          plan: "Offre",
          operations: "Opérations",
          calls: "Appels",
          tokens: "Tokens (entrée / sortie)",
          cost: "Coût",
        },
        tokens: "{input} / {output}",
      },
      failed: {
        title: "Derniers envois échoués",
        empty: "Aucun envoi échoué.",
        columns: {
          date: "Date",
          kind: "Type",
          campaign: "Campagne",
          owner: "Porteur",
          error: "Erreur",
        },
        noError: "Pas de détail",
        kinds: {
          WELCOME: "Accueil",
          MICROTEST: "Micro-test",
          REMINDER: "Relance",
          REPLY: "Réponse du porteur",
          FALLBACK_EMAIL: "Email de secours",
        },
      },
      // Suppression RGPD sur demande d'un testeur (W17).
      erase: {
        title: "Supprimer les données d'un testeur",
        intro:
          "Sur demande d'un testeur : saisissez son id Discord (17 à 20 chiffres) ou son adresse email pour retrouver toutes ses participations, puis supprimez-les.",
        field: "Id Discord ou email du testeur",
        placeholder: "123456789012345678",
        search: "Rechercher",
        invalid: "Saisissez un id Discord (17 à 20 chiffres) ou une adresse email.",
        none: "Aucune donnée pour ce testeur.",
        found: {
          one: "1 participation trouvée.",
          many: "{count} participations trouvées.",
        },
        columns: {
          campaign: "Campagne",
          owner: "Porteur",
          name: "Pseudo",
          status: "Statut",
          answers: "Réponses",
          joined: "Inscrit le",
        },
        button: "Tout supprimer",
        dialogTitle: "Supprimer toutes les données de ce testeur ?",
        dialogBody: {
          one: "Sa participation, avec ses réponses, ses questions et son historique d'envois, sera supprimée définitivement. Cette action est irréversible.",
          many: "Ses {count} participations, avec leurs réponses, questions et historique d'envois, seront supprimées définitivement. Cette action est irréversible.",
        },
        confirm: "Supprimer définitivement",
        cancel: "Annuler",
        deleted: {
          one: "1 participation supprimée.",
          many: "{count} participations supprimées.",
        },
        nothing: "Plus rien à supprimer pour ce testeur.",
      },
    },
    // Quotas des offres Gratuit et Pro (W15).
    quota: {
      title: "Utilisation de votre offre",
      usage: "{used} sur {limit}",
      meters: {
        activeCampaigns: "Campagnes lancées (actives ou en pause)",
        testersPerCampaign: "Testeurs inscrits",
        aiGenerationsPerMonth: "Opérations IA ce mois-ci (générations et découpages)",
      },
      aiResetsOn: "Remise à zéro le {date}.",
      testersHint: "Les testeurs désinscrits ne comptent pas.",
      reachedShort: {
        activeCampaigns: "Limite atteinte : terminez une campagne pour en lancer une autre.",
        testersPerCampaign: "Limite atteinte : les nouvelles inscriptions sont refusées.",
        aiGenerationsPerMonth: "Limite atteinte pour ce mois-ci.",
      },
      refused: {
        activeCampaigns:
          "Vous avez atteint le nombre de campagnes lancées en même temps permis par votre offre (les campagnes en pause comptent). Terminez une campagne pour lancer celle-ci.",
        testersPerCampaign:
          "Cette campagne a atteint le nombre de testeurs permis par votre offre.",
        aiGenerationsPerMonth:
          "Vous avez utilisé toutes les opérations IA de votre offre pour ce mois-ci. Vous pouvez continuer à la main dans l'éditeur.",
      },
      upgradeHint: "L'offre Pro permet d'aller plus loin.",
      upgrade: "Voir l'offre Pro",
    },
    // Page « Mon offre » : Gratuit et Pro, Stripe (W14).
    plan: {
      title: "Mon offre",
      current: "Votre offre actuelle : {plan}",
      names: {
        FREE: "Gratuit",
        PRO: "Pro",
      },
      priceFree: "0 €",
      pricePro: "{price} par mois",
      priceUnknown: "Prix affiché au paiement",
      limits: {
        activeCampaigns: "{count} campagnes lancées en même temps",
        activeCampaignsOne: "1 campagne lancée à la fois",
        testersPerCampaign: "{count} testeurs par campagne",
        aiGenerationsPerMonth: "{count} générations IA par mois",
      },
      provisional: "Limites provisoires, ajustées d'après les premiers usages.",
      upgrade: "Passer à Pro",
      manage: "Gérer mon abonnement",
      manageHint: "Factures, moyen de paiement, annulation : dans le portail sécurisé de Stripe.",
      yourPlan: "Votre offre",
      secure: "Paiement sécurisé par Stripe. Résiliable à tout moment.",
      returned: {
        success: "Merci ! Votre paiement est reçu : l'offre Pro s'active dans quelques secondes.",
        active: "Votre offre Pro est active. Merci !",
        cancelled: "Paiement annulé : rien n'a été prélevé.",
      },
      errors: {
        unavailable:
          "Le paiement est indisponible pour le moment. Réessayez dans quelques minutes.",
      },
    },
    // Lien d'invitation testeur /join/<code> (W8). Vouvoiement, comme le reste du site.
    join: {
      title: "Invitation à tester « {campaign} »",
      by: "Proposé par {owner}",
      product: "Voir le produit",
      duration: {
        none: "Les micro-tests sont en cours de préparation.",
        one: "1 micro-test d'environ {minutes} min.",
        many: "{count} micro-tests d'environ {minutes} min chacun, envoyés un par un.",
      },
      deadline: "Jusqu'au {date}.",
      how: {
        title: "Comment ça marche",
        // Avant d'avoir choisi Discord ou l'email (#107).
        any: {
          step1: "Vous choisissez où recevoir les micro-tests : sur Discord ou par email.",
          step2:
            "Vous recevez un message de bienvenue. Rien d'autre ne part avant que vous cliquiez sur « J'accepte de participer ».",
          step3: "Les micro-tests arrivent ensuite un par un. Un rappel part si vous oubliez.",
          step4:
            "Vous pouvez faire une pause, poser une question au porteur du projet ou arrêter à tout moment.",
        },
        discord: {
          step1: "Vous vous connectez avec Discord : c'est là que vous recevrez les micro-tests.",
          step2:
            "Vous rejoignez le serveur Discord de la plateforme, pour que le bot puisse vous écrire en message privé.",
          step3:
            "Le bot vous envoie un message de bienvenue. Rien ne part avant que vous cliquiez sur « J'accepte de participer ».",
          step4: "Vous pouvez faire une pause ou arrêter à tout moment avec /pause ou /stop.",
        },
      },
      channels: {
        title: "Choisissez Discord ou l'email",
        discord: {
          title: "Sur Discord",
          body: "Le bot vous écrit en message privé, et vous répondez dans la conversation.",
        },
        email: {
          title: "Par email",
          body: "Chaque email contient un lien vers une page où répondre. Pas besoin de compte.",
          name: "Prénom ou pseudo",
          nameHint: "Le porteur du projet le voit à côté de vos réponses.",
          email: "Adresse email",
          emailHint: "Le porteur du projet ne la voit pas.",
          data: "Nous enregistrons ce nom, cette adresse, puis vos réponses aux micro-tests. Ils servent uniquement à cette campagne.",
          submit: "Continuer par email",
          submitting: "Inscription…",
          errors: {
            name: {
              required: "Indiquez un prénom ou un pseudo.",
              tooLong: "{max} caractères au plus.",
            },
            email: {
              required: "Indiquez votre adresse email.",
              invalid: "Cette adresse email n'est pas valide.",
              tooLong: "Cette adresse email est trop longue ({max} caractères au plus).",
            },
          },
        },
      },
      connect: "Continuer avec Discord",
      connectHint:
        "Discord vous demandera l'accès à votre identité et l'ajout au serveur de la plateforme.",
      connectedAs: "Connecté avec Discord en tant que {name}.",
      consent: {
        title: "Avant de participer",
        data: "Nous enregistrons votre identifiant et votre pseudo Discord, puis vos réponses aux micro-tests. Ils servent uniquement à cette campagne, et le porteur du projet les voit. Votre email, si vous le donnez, sert seulement à vous prévenir quand le bot ne peut plus vous écrire sur Discord.",
        email: {
          label: "Email (facultatif)",
          hint: "Si le bot ne peut plus vous écrire sur Discord (messages privés fermés, serveur quitté), nous vous envoyons le lien du micro-test par email. Le porteur du projet ne voit pas votre adresse.",
          errors: {
            invalid: "Cette adresse email n'est pas valide. Corrigez-la, ou laissez le champ vide.",
            tooLong: "Cette adresse email est trop longue ({max} caractères au plus).",
          },
        },
        privacy: "Lire la page de confidentialité",
        accept: "J'accepte et je participe",
        refuse: "Je refuse",
      },
      closed: {
        DRAFT:
          "Cette campagne n'a pas encore commencé. Revenez sur ce lien quand le porteur l'aura lancée.",
        PAUSED:
          "Cette campagne est en pause : les inscriptions reprendront à sa reprise. Revenez sur ce lien un peu plus tard.",
        DONE: "Cette campagne est terminée : il n'est plus possible d'y participer. Merci de votre intérêt !",
      },
      outcome: {
        // La même réponse pour une adresse déjà inscrite : la page ne révèle pas qui participe.
        emailSent:
          "C'est noté ! Ouvrez l'email que nous venons de vous envoyer, puis cliquez sur « Confirmer ma participation ». Il n'arrive pas ? Regardez dans les indésirables, ou recommencez dans 10 minutes. Si vous participez déjà à cette campagne, utilisez les liens des emails déjà reçus : aucun nouveau ne part.",
        joined:
          "C'est fait ! Le bot vient de vous écrire en message privé sur Discord : cliquez sur « J'accepte de participer » pour recevoir le premier micro-test.",
        alreadyJoined:
          "Vous êtes déjà inscrit à cette campagne. Regardez vos messages privés Discord.",
        optedOut:
          "Vous avez quitté cette campagne avec /stop : vous n'y serez pas réinscrit. Contactez le porteur du projet si c'est une erreur.",
        refused: "C'est noté : rien n'a été enregistré. Vous pouvez fermer cette page.",
        hubFailed:
          "Impossible de vous ajouter au serveur Discord de la plateforme (vous avez peut-être atteint la limite de 100 serveurs). Réessayez après en avoir quitté un.",
        expired: "Votre connexion Discord a expiré. Reconnectez-vous pour continuer.",
        discordError: "La connexion avec Discord n'a pas abouti. Réessayez.",
        sessionMismatch: "Votre connexion Discord concernait une autre campagne. Reconnectez-vous.",
        closed: "Cette campagne n'accepte pas de nouveaux testeurs pour le moment.",
        full: "Cette campagne est complète : elle n'accepte plus de nouveaux testeurs. Merci de votre intérêt !",
        notFound: "Cette campagne n'existe plus.",
      },
      retry: "Réessayer",
      signUpAgain: "Recommencer l'inscription",
    },
    // Page de confidentialité (testeurs). À relire avant la mise en production (#33).
    privacy: {
      title: "Confidentialité",
      updated: "Dernière mise à jour : 15 décembre 2026.",
      sections: {
        who: {
          title: "Qui traite vos données",
          body: "{app} est un projet de fin d'études. La plateforme envoie des micro-tests aux testeurs d'un porteur de projet (startup, étudiant, créateur d'application) et lui transmet leurs réponses.",
        },
        data: {
          title: "Quelles données",
          body: "Si vous participez sur Discord : votre identifiant et votre pseudo Discord, et votre email seulement si vous le donnez sur la page d'invitation. Si vous participez par email : le nom et l'adresse que vous avez saisis. Dans les deux cas : la date de votre accord, vos réponses aux micro-tests, les questions que vous posez au porteur et la date des messages envoyés.",
        },
        why: {
          title: "Pourquoi",
          body: "Pour vous envoyer les micro-tests de la campagne à laquelle vous avez choisi de participer, vous relancer si besoin, et transmettre vos réponses au porteur. Votre email sert à vous écrire pour cette campagne si vous avez choisi ce moyen. Sur Discord, il sert seulement à vous prévenir, avec le lien du micro-test, quand le bot ne peut plus vous écrire (messages privés fermés, serveur quitté). Rien n'est vendu ni utilisé pour de la publicité.",
        },
        consent: {
          title: "Votre accord",
          body: "Aucun micro-test n'est envoyé avant que vous cliquiez sur « J'accepte de participer », dans Discord ou sur la page liée dans l'email de confirmation. Vous pouvez faire une pause ou arrêter à tout moment, avec /pause et /stop dans Discord ou avec les liens de chaque email. Après un arrêt, plus rien ne vous est envoyé.",
        },
        retention: {
          title: "Combien de temps",
          body: "Vos données sont gardées le temps de la campagne et de son analyse par le porteur. Vous pouvez demander leur suppression à tout moment : au porteur du projet, ou à l'équipe de la plateforme.",
        },
        access: {
          title: "Qui les voit",
          body: "Le porteur de la campagne voit vos réponses, vos questions et votre pseudo Discord ou le nom que vous avez saisi, mais pas votre email. Les emails sont envoyés par notre prestataire, Resend, qui reçoit votre adresse et le contenu des messages. L'équipe de la plateforme y accède seulement pour la faire fonctionner. Les données sont hébergées dans l'Union européenne quand c'est possible.",
        },
      },
    },
    // Onglet « Réglages » : rythme et relances (W7).
    settings: {
      title: "Rythme et relances",
      intro:
        "Le micro-test suivant part quand le testeur a fini le précédent et que le délai est passé. Sans réponse, le bot le relance deux fois, puis le testeur passe « inactif ».",
      fields: {
        cadenceHours: {
          label: "Délai entre deux micro-tests (heures)",
          hint: "Par exemple 48 h = 2 jours.",
        },
        reminder1Hours: {
          label: "Première relance (heures après l'envoi)",
          hint: "Par défaut 24 h.",
        },
        reminder2Hours: {
          label: "Seconde relance (heures après l'envoi)",
          hint: "Par défaut 72 h, après la première relance.",
        },
      },
      errors: {
        required: "Indiquez un nombre d'heures.",
        notANumber: "Indiquez un nombre entier d'heures.",
        outOfRange: "Entre {min} et {max} heures (30 jours).",
        notAfterReminder1: "La seconde relance doit venir après la première.",
      },
      errorSummary: "Corrigez les champs en rouge.",
      appliesNext:
        "Un changement vaut pour les prochains envois : ce qui est déjà planifié garde sa date.",
      submit: "Enregistrer",
      submitting: "Enregistrement…",
      saved: "Rythme enregistré.",
      notEditable: "Cette campagne est terminée : son rythme ne peut plus changer.",
      invite: {
        title: "Lien d'invitation des testeurs",
        hint: "Envoyez ce lien à vos testeurs. Ils choisissent de recevoir les micro-tests sur Discord ou par email, puis donnent leur accord.",
        notActive: "Les inscriptions ne sont ouvertes que pendant que la campagne est lancée.",
        copy: "Copier le lien",
        copied: "Lien copié.",
        label: "Lien d'invitation",
      },
      // Bot sur le serveur du porteur (#29).
      guild: {
        title: "Recruter sur votre serveur Discord",
        hint: "Vous avez votre propre serveur ? {appName} peut y publier une annonce avec un bouton « Participer ». Le bot n'écrit qu'aux membres qui cliquent.",
        step1: "Ajoutez {appName} à votre serveur.",
        add: "Ajouter {appName} à mon serveur",
        // Suivi du nom de la commande, en code.
        step2: "Dans le salon de votre choix, tapez la commande :",
        step2Hint:
          "Il faut pouvoir gérer le serveur, et utiliser le compte Discord avec lequel vous vous connectez ici.",
        published: "Annonce publiée sur votre serveur.",
        open: "Ouvrir le salon dans Discord",
        none: "Aucune annonce publiée pour l'instant.",
      },
    },
    // Onglet « Corpus » : éditeur des micro-tests.
    corpus: {
      title: "Corpus",
      intro:
        "Les micro-tests sont envoyés aux testeurs dans cet ordre, un par un. Visez environ 5 minutes et 3 à 5 questions par micro-test.",
      summary: {
        none: "Aucun micro-test pour l'instant.",
        one: "1 micro-test · {total} min au total",
        many: "{count} micro-tests · {total} min au total",
      },
      empty:
        "Générez un brouillon avec l'IA à partir de la description du produit, ou ajoutez vos micro-tests à la main.",
      add: "Ajouter un micro-test",
      card: {
        position: "N° {position}",
        minutes: "{minutes} min",
        questionsNone: "Aucune question",
        questionsOne: "1 question",
        questionsMany: "{count} questions",
        documentsOne: "1 document",
        documentsMany: "{count} documents",
        sentOne: "Envoyé à 1 testeur",
        sentMany: "Envoyé à {count} testeurs",
        instructions: "À faire :",
        addQuestions: "Ajouter des questions",
        editQuestions: "Modifier les questions ({count})",
        showQuestions: "Voir les questions",
        questionNumber: "Q{position}",
        move: "Déplacer « {title} »",
        edit: "Modifier",
        editLabel: "Modifier « {title} »",
        remove: "Supprimer",
        removeLabel: "Supprimer « {title} »",
      },
      form: {
        editTitle: "Modifier le micro-test",
        fields: {
          title: {
            label: "Titre",
            hint: "Visible par les testeurs, ex. « Première impression ».",
          },
          instructions: {
            label: "Ce que le testeur doit faire",
            hint: "La tâche à réaliser avant de répondre aux questions, ex. « Créez un compte, puis publiez votre premier trajet. » Les liens utiles peuvent aller ici.",
          },
          estimatedMinutes: {
            label: "Durée estimée (minutes)",
            hint: "Entre {min} et {max} minutes.",
          },
        },
        optional: "facultatif",
        submitEdit: "Enregistrer",
        submitting: "Enregistrement…",
        cancel: "Annuler",
        errors: {
          required: "Ce champ est obligatoire.",
          tooLong: "{max} caractères au plus.",
          notANumber: "Saisissez un nombre entier de minutes.",
          outOfRange: "La durée doit être comprise entre {min} et {max} minutes.",
        },
      },
      remove: {
        title: "Supprimer « {title} » ?",
        deleteBody:
          "Ce micro-test n'a encore été attribué à aucun testeur : il sera supprimé avec ses questions.",
        archiveBody:
          "Ce micro-test a déjà été attribué à des testeurs. Il sera archivé : il ne sera plus envoyé, mais les réponses déjà reçues sont conservées.",
        confirmDelete: "Supprimer",
        confirmArchive: "Archiver",
        cancel: "Annuler",
      },
      toasts: {
        saved: "Micro-test enregistré.",
        deleted: "Micro-test supprimé.",
        archived: "Micro-test archivé.",
        reorderFailed:
          "L'ordre n'a pas pu être enregistré : le corpus a changé entre-temps. La page a été rechargée.",
        notFound: "Ce micro-test n'existe plus. La page a été rechargée.",
      },
      archived: {
        title: "Micro-tests archivés",
        hint: "Ils ne sont plus envoyés. Les réponses déjà reçues restent dans les résultats.",
        item: "Archivé le {date}",
      },
    },
    campaignForm: {
      title: "Nouvelle campagne",
      intro:
        "Décrivez votre produit. Vous préparerez ensuite les micro-tests, puis vous inviterez vos testeurs. La campagne reste en brouillon tant que vous ne la lancez pas.",
      optional: "facultatif",
      fields: {
        name: { label: "Nom de la campagne", hint: "Visible par vos testeurs." },
        productDescription: {
          label: "Description du produit",
          hint: "Ce que fait votre produit et pour qui. Elle sert aussi à générer le plan de test avec l'IA.",
        },
        productUrl: {
          label: "Lien du produit",
          hint: "Site, page de téléchargement ou maquette à tester.",
        },
        deadline: {
          label: "Date limite",
          hint: "Aucun micro-test n'est envoyé après ce jour (heure de Paris).",
        },
        welcomeMessage: {
          label: "Message d'accueil",
          hint: "Ajouté au premier message que le bot envoie à chaque testeur.",
        },
      },
      submit: "Créer la campagne",
      submitting: "Création…",
      cancel: "Annuler",
      errorSummary: "Certains champs sont à corriger.",
      errors: {
        required: "Ce champ est obligatoire.",
        tooShort: "Au moins {min} caractères.",
        tooLong: "{max} caractères au plus.",
        invalidUrl: "Saisissez une adresse complète, qui commence par https://",
        invalidDate: "Cette date n'est pas valide.",
        pastDate: "Choisissez aujourd'hui ou une date à venir.",
      },
    },
  },
} as const;
