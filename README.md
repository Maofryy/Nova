# Nova

Application mobile (PWA) de préparation aux certifications ServiceNow. Elle transforme un objectif de certification en petits créneaux tenus chaque semaine : elle dit quoi faire aujourd’hui, réserve le temps dans l’agenda et récompense la régularité. Elle ne remplace pas les cours.

![Aperçu en thème sombre : Aujourd’hui, Session, Planning, Parcours, Progrès](docs/apercu.jpg)

![Aperçu en thème clair](docs/apercu-clair.jpg)

## Ce que fait la V1

Lots 1 à 3 du PRD, plus l’import CSV et la saisie manuelle du lot 4.

| Lot | Contenu livré |
| --- | --- |
| 1. Réviser | Référentiel prérempli (CSA, CIS-DF, CIS-ITSM, CIS-HR, CAD, CTA), pages Aujourd’hui, Session, Bilan. Une session se lance en deux gestes (ouvrir, « Lancer ») et tout est enregistré hors ligne. |
| 2. Planifier | Rythme hebdomadaire qui génère les créneaux sur 3 semaines glissantes, page Planning (ajouter, déplacer, supprimer), Google Agenda, rappels, « Reporter » et rattrapage d’un créneau manqué dans les 48 heures. |
| 3. Jouer | XP de présence (1/min, plafond 120/jour), de module (+20), de domaine (+100), de certification (+1 000), série avec session minimum de 10 min, joker hebdomadaire, niveaux d’Admin à Architecte, quête de la semaine (3 au choix, +50 XP), page Progrès. |
| 4. Enrichir (partiel) | Import CSV avec relecture obligatoire, saisie manuelle de modules, domaines et certifications, export CSV. Le copier-coller assisté par IA n’est pas inclus. |

Règle de choix du module (page Aujourd’hui) : le module déjà commencé, sinon un module « à revoir » depuis plus de 3 jours, sinon le prochain module du domaine le plus lourd à l’examen et le moins avancé.

La page Progrès suit aussi les quatre indicateurs de succès du PRD : créneaux tenus (cible 75 %), délai entre l’ouverture et le lancement (cible < 30 s), modules terminés par rapport au prévu (cible 90 %), reprise après un créneau manqué (cible < 48 h).

## Choix d’architecture

- **Local-first, sans serveur.** React, Vite et TypeScript ; les données vivent dans IndexedDB (Dexie) sur le téléphone. Rien ne quitte l’appareil, sauf vers Google Agenda s’il est relié. Une sauvegarde JSON s’exporte et se restaure depuis Réglages.
- **Rappels par Google Agenda.** Sans serveur, il n’y a pas de Web Push. Les créneaux sont donc écrits dans un agenda dédié « Révisions », avec un rappel popup réglable. Le rappel fonctionne application fermée, sur iPhone comme sur Android.
- **Portées Google minimales.** `calendar.app.created` permet seulement de créer l’agenda « Révisions » et d’y écrire : les autres rendez-vous ne sont jamais modifiés. `calendar.freebusy` sert à proposer des horaires libres. La synchronisation marche dans les deux sens : un créneau déplacé ou supprimé dans Google Agenda l’est aussi dans Nova.
- **Le niveau et la série sont calculés, jamais saisis.** Toutes les règles sont dans [`src/domain/rules.ts`](src/domain/rules.ts) ; les modifier ne fait pas perdre l’historique.
- **Une interface qui aide à se concentrer.** Aujourd’hui ne montre que le prochain créneau, le module à travailler et « Lancer », puis la semaine en un coup d’œil. XP, niveau, quête et indicateurs restent dans Progrès ; la page Session n’affiche que le minuteur, le module et le lien vers le cours.
- **Thème sombre, clair ou automatique.** Le choix se fait dans Réglages, Apparence, et reste sur le téléphone. En mode Auto, Nova suit le réglage clair ou sombre du système. Les couleurs du thème clair sont plus foncées pour garder un contraste lisible (4,5:1 pour le texte).
- **Style inspiré de Xiaomi HyperOS.** Fond en dégradé coloré, cartes en verre dépoli (`backdrop-filter`), grands arrondis, boutons en pilule et accents en dégradé, barre de navigation flottante. La police est celle du système (MiSans sur un Xiaomi, SF sur iPhone, Roboto ailleurs) : aucune police n’est téléchargée. Si le navigateur ne gère pas le flou, ou si « Réduire la transparence » est activé, les surfaces deviennent opaques. Tout le thème est dans [`src/styles/global.css`](src/styles/global.css).
- **Le référentiel stocke la carte, jamais le contenu.** Chaque module garde un titre, une durée et un lien vers la page officielle. Aucun identifiant ServiceNow n’est demandé.

### Choix pris là où le PRD ne tranchait pas

- **Séance hors créneau.** Une séance d’au moins 10 minutes un jour sans créneau compte comme un jour tenu.
- **Joker.** Il s’applique tout seul au premier jour manqué de la semaine.
- **Créneau manqué.** Le replacer dans les 48 heures efface le manqué ; c’est alors le nouveau créneau qui compte.
- **Moment du manqué.** Un créneau n’est marqué manqué qu’à la fin de sa journée : on peut rattraper le soir un créneau prévu le matin.
- **Quête réussie.** Elle rapporte 50 XP (montant non chiffré dans le PRD).

## Données à confirmer

Les blueprints viennent de sites tiers (SNReady, ExamCrest, n2.help) : ils sont marqués « non vérifiés » jusqu’à confirmation dans ServiceNow University. Les poids des domaines CIS-ITSM sont ceux du PRD.

Les modules préremplis sont des **modèles génériques** (cours, lab, documentation par domaine). Pour CIS-DF et CIS-HR, les domaines du blueprint restent à relever. Remplace ces modèles par ton vrai cursus avec l’import CSV : l’option « Remplacer les modules modèles » est cochée par défaut.

```csv
certification,domaine,poids,module,type,duree_min,lien
CIS-ITSM,Incident Management,25,Titre du cours,cours,45,https://learning.servicenow.com/...
CIS-ITSM,Problem Management,15,Titre du lab,lab,30,https://learning.servicenow.com/...
```

Types acceptés : `cours`, `lab`, `doc`, `video`, `autre` (et leurs synonymes courants). Le séparateur peut être `,` ou `;`.

## Installer sur le téléphone

1. Ouvre l’URL de l’application déployée (voir « Déploiement »).
2. **iPhone** (iOS 16.4 ou plus) : dans Safari, Partager → « Sur l’écran d’accueil ». **Android** : dans Chrome, menu ⋮ → « Installer l’application ».

Les données d’une application installée sur iPhone sont séparées de celles de Safari : fais le démarrage depuis l’icône installée.

## Relier Google Agenda

1. Dans [Google Cloud Console](https://console.cloud.google.com/), crée un projet et active l’**API Google Calendar**.
2. Écran de consentement OAuth : type « Externe », statut « Test ». Ajoute ton adresse comme utilisateur test et les portées `.../auth/calendar.app.created` et `.../auth/calendar.freebusy`.
3. Identifiants → « ID client OAuth » → **Application Web**. Origines JavaScript autorisées : l’URL de l’application (par exemple `https://maofryy.github.io`), et `http://localhost:5173` pour le développement.
4. Colle l’identifiant dans Réglages → Google Agenda, ou définis-le une fois pour toutes dans la variable de dépôt `VITE_GOOGLE_CLIENT_ID` (Settings → Secrets and variables → Actions → Variables). Ce n’est pas un secret.

Le jeton Google dure une heure. Passé ce délai, les modifications sont mises en attente et le Planning propose « Reconnecter » (un geste). Les rappels déjà posés dans Google Agenda continuent de fonctionner.

Sans agenda relié, le Planning exporte les créneaux à venir en `.ics`, rappel compris.

## Déploiement (GitHub Pages)

Le workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) teste, construit et publie l’application à chaque push sur `main`. Il se lance aussi à la main depuis l’onglet Actions.

1. Settings → Pages → Source : **GitHub Actions**.
2. Pousse sur `main` (ou lance le workflow). L’application est servie sur `https://<compte>.github.io/<dépôt>/`.

## Développement

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests des règles (série, XP, choix du module, CSV…) et des actions
npm run build      # vérification TypeScript puis build de production
npm run icons      # régénère les icônes PNG (nécessite Playwright)
```

Structure :

- `src/domain/` : règles pures et testées (série, XP, choix du module, créneaux, quêtes, CSV, .ics).
- `src/services/` : écritures en base, synchronisation Google, sauvegarde.
- `src/pages/` : les huit pages du PRD (Démarrage, Aujourd’hui, Session, Bilan, Planning, Parcours, Progrès, Référentiel et réglages), plus l’import.

## Limites connues

- Les données sont sur un seul appareil : exporte une sauvegarde pour changer de téléphone.
- Sur iPhone, la fenêtre de connexion Google s’ouvre depuis l’application installée. Si elle est bloquée, l’export `.ics` reste disponible.
- Le minuteur ne tourne pas en arrière-plan : il se recalcule à partir de l’heure de début, donc on peut quitter l’application pendant une session.
