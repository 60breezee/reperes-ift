# Repères — Portail des communautés · Institut français du Togo

Portail de l'Institut français du Togo (IFT), à accès par rôles (administration de l'IFT, responsables de communauté, public) : il centralise les communautés tech de Lomé, historise leurs événements, suit les conventions signées et mesure l'impact des actions menées auprès de la jeunesse.

Projet open source, publié sous licence MIT (voir `LICENSE`).

| Pour… | Lire |
|---|---|
| utiliser le portail au quotidien (administration de l'IFT) | [`docs/guide-administrateur.md`](docs/guide-administrateur.md) |
| mettre le portail en ligne | [Déploiement pas à pas](#déploiement-pas-à-pas) |
| préparer un compte par rôle pour une évaluation | [Comptes d'essai pour chaque rôle](#comptes-dessai-pour-chaque-rôle) |
| connaître le poids des pages sur une connexion modeste | [Poids des pages](#poids-des-pages) |

## Vitrine publique et espace de gestion

Le portail a deux faces. La **vitrine publique** se consulte sans compte : page d'accueil, annuaire des communautés, agenda et pages d'événement, impact, Mémoire IA, à propos. L'**espace de gestion** (tableau de bord, conventions, comptes rendus internes, Notion, comptes, journal) n'est accessible qu'aux comptes autorisés ; un visiteur n'y voit ni bouton d'écriture, ni rubrique réservée.

| Page publique | Route | Contenu |
|---|---|---|
| Accueil | `/` | présentation de l'écosystème, communautés, chiffres calculés sur les fiches publiées (aucun chiffre n'est affiché s'il vaut zéro), prochains événements, impact, recherche en langage naturel, rôle de l'IFT |
| Annuaire | `/communautes` | recherche par nom, domaine ou thématique ; filtres `?domaine=`, `?theme=`, `?q=` reflétés dans l'adresse |
| Fiche communauté | `/communautes/{slug}` | présentation, thématiques, contacts publics et réseaux, rendez-vous à venir, activités passées, réalisations ; la mention « Partenaire de l'IFT » n'apparaît que si l'administration a coché le partenariat validé |
| Page événement | `/evenements/{slug}` | affiche, description, date, horaire, lieu, communautés organisatrices, intervenants ayant donné leur accord, informations pratiques, ajout au calendrier (`.ics`) et partage WhatsApp |
| À propos | `/a-propos` | ce que montre le portail, rôle de l'IFT, ce qui reste réservé, comment participer |

Les informations publiques d'une communauté (thématiques, site, adresse de contact, réseaux, réalisations, partenariat validé) sont saisies par l'administration dans la rubrique « Présentation publique » de la fiche. Les intervenants d'un événement se saisissent avec une case d'accord par personne : sans accord explicite, le nom reste dans la fiche de travail et n'est ni affiché, ni renvoyé par l'API publique.

## Les six modules

| Module | Route | Rôle |
|---|---|---|
| Tableau de bord | `/gestion` | réservé aux comptes ; indicateurs calculés en direct (communautés recensées, événements historisés, conventions suivies et échéances, comptes rendus archivés, participants cumulés), actions rapides, prochains rendez-vous, référentiel des six espaces de l'IFT. Tableau de bord vivant : relecture automatique chaque minute et au retour sur l'onglet (en pause après dix minutes sans geste, pour ne pas prolonger une session oubliée), bouton « Actualiser », chiffres qui défilent quand ils changent, bloc « À traiter » (fiches à valider, échéances de conventions, événements passés sans participants ou sans compte rendu, comptes en attente d'activation), rythme mensuel des événements et, pour l'administration seulement, activité récente tirée du journal d'audit |
| Événements et dates | `/evenements` | vues cartes, liste et calendrier ; filtres par discipline, espace, année, communauté, statut, mois et texte ; création (`?nouveau=1`) et mise à jour : dates, horaires, espace, communautés, statut, participants réels, note d'impact jeunesse |
| Communautés | `/communautes` | annuaire des organisations partenaires, ajout d'une communauté ; pour chacune : présentation publique, événements liés, participants relevés, conventions (administration), et un « Suivi interne » jamais publié : référent (nom, fonction, adresse e-mail), nombre de membres, suivi du partenariat |
| Conventions | `/conventions` | réservé à l'administration de l'IFT ; suivi des conventions signées : enregistrement (`?nouvelle=1`), filtres `Signée`, `En cours`, `À renouveler`, `Expirée`, changement de statut en un clic, alerte 60 jours avant l'échéance |
| Impact et comptes rendus | `/impact` | participants par événement, par communauté et par discipline, taux d'événements documentés, notes d'impact ; dépôt d'un compte rendu (`?depot=1`) analysé puis rattaché à un événement ou à une fiche « À valider ». `/documents` redirige ici. |
| Participants | sur chaque fiche | le nombre réel de participants se saisit sur l'événement et alimente le tableau de bord et `/impact` |

En bonus :

- **Mémoire IA** (`Ctrl K` ou `⌘ K`, page `/recherche`) : questions en langage naturel sur les événements, espaces, communautés, conventions, comptes rendus et indicateurs d'impact, avec citations cliquables.
- **Notion** (`/notion`, administration) : import et export de la base Événements, journal des synchronisations.
- **Comptes et rôles** (`/comptes`) et **journal d'audit** (`/journal`), réservés à l'administration ; **mon compte** (`/compte`) ; **confidentialité** (`/confidentialite`).

Aucun chiffre n'est inventé : les données initiales (`src/lib/data/`) ne reprennent que la programmation, les espaces et les organisations publiés par l'IFT. Conventions, comptes rendus et participants partent de zéro et ne proviennent que des saisies de l'équipe.

## Démarrage

```bash
npm install
cp .env.example .env.local   # ADMIN_EMAIL et ADMIN_INITIAL_PASSWORD pour le premier compte ; clés de génération et Notion facultatives
npm run dev
```

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de développement |
| `npm run build` / `npm start` | build et serveur de production |
| `npm run lint` | ESLint |
| `npm run typecheck` | génération des types de routes puis `tsc --noEmit` |
| `npm test` | tests Vitest : contrôle d'accès par rôle à travers les routes réelles (`tests/rbac.test.ts`), politique, comptes, sessions et journal d'audit (mémoire et Postgres embarqué), cloisonnement de l'assistant (`tests/ai-access.test.ts`), questions de référence de la Mémoire IA (contexte et réponses), import/export Notion contre un faux serveur Notion local (aucun doublon), lecture des fichiers, liste de présence, vitrine publique (`tests/vitrine.test.ts`), tâches, rythme mensuel et fil d'activité du tableau de bord (`tests/dashboard.test.ts`) ; persistance Postgres si `DATABASE_URL` est défini (espace de noms jetable, nettoyé à la fin) |
| `npm run test:e2e` | Playwright à 1440 px et 375 px : toutes les pages sans erreur, sans débordement ni chaîne interdite, programme tech par défaut, refus des écritures et des lectures réservées sans session, connexion, création, 20 relectures et suppression d'une fiche, vues du visiteur, du responsable et de l'administration, activation d'un compte (`e2e/roles.spec.ts`), vitrine publique : accueil, filtres de l'annuaire, informations publiques d'une communauté, accord des intervenants, partage (`e2e/vitrine.spec.ts`), tableau de bord vivant de chaque rôle et saisie du référent d'une communauté (`e2e/gestion.spec.ts`). Le build doit exister (`npm run build`) ; le serveur d'essai utilise des fichiers temporaires et des comptes d'essai créés au démarrage (`e2e/global-setup.ts`), jamais la base de production |
| `REPERES_LIVE_URL=https://… npm run test:ai-live` | questions de référence contre le modèle réel, via le site déployé, avec un plafond de latence |
| `npm run verify:prod` | vérification du site en ligne sans rien modifier : pages, chaînes interdites, refus sans session (conventions, comptes, journal, Notion), indicateurs publics sans chiffre de convention, redirection `/documents`, questions de référence. `-- --persistence` ajoute une fiche d'essai créée, relue 20 fois puis supprimée, avec un compte administrateur déjà activé (`VERIFY_ADMIN_EMAIL`, `VERIFY_ADMIN_PASSWORD`, jamais affichés). Adresse : `REPERES_PROD_URL` |

## Déploiement pas à pas

La procédure ci-dessous met le portail en ligne sur Vercel avec une base Postgres Neon. Elle ne demande aucune commande : tout se fait dans le navigateur. Les tables sont créées automatiquement au premier démarrage, et les données initiales publiées par l'IFT ne sont insérées qu'une fois, sur une base vide.

**Prérequis.** Un compte GitHub ayant accès à ce dépôt et un compte Vercel.

1. **Importer le dépôt.** Sur [vercel.com/new](https://vercel.com/new), choisissez le dépôt `reperes-ift`. Vercel reconnaît Next.js : ne modifiez ni la commande de build ni le dossier de sortie. Lancez le déploiement. Tant que la base n'est pas ajoutée (étape 2), ce premier déploiement échoue ou affiche une erreur : c'est attendu, le portail refuse de démarrer sans base plutôt que d'écrire dans un fichier temporaire.
2. **Ajouter la base de données.** Dans le projet Vercel, onglet « Storage » → « Create Database » → Neon (Postgres). Reliez la base au projet pour les environnements Production et Preview : Vercel ajoute alors `DATABASE_URL`.
3. **Définir les variables d'environnement.** Dans « Settings » → « Environment Variables », pour l'environnement Production :

   | Variable | Valeur | Obligatoire |
   |---|---|---|
   | `ADMIN_EMAIL` | adresse e-mail professionnelle du premier administrateur | oui |
   | `ADMIN_INITIAL_PASSWORD` | mot de passe provisoire de 12 caractères au moins ; il sera remplacé à la première connexion | oui |
   | `SESSION_SECRET` | chaîne aléatoire de 32 caractères au moins (par exemple le résultat de `openssl rand -base64 48`) | oui |
   | `NEXT_PUBLIC_SITE_URL` | adresse publique du site, sans barre finale, par exemple `https://reperes-ift.vercel.app` | oui |
   | `ADMIN_NAME` | nom affiché du premier compte (défaut : Administration IFT) | non |
   | `GEMINI_API_KEY` (ou `XAI_API_KEY`, `AI_GATEWAY_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`) | clé du service de génération ; une clé Gemini se crée sur [Google AI Studio](https://aistudio.google.com/apikey) ; sans clé, le moteur intégré répond à partir des fiches | non |
   | `NOTION_API_KEY`, `NOTION_EVENTS_DB_ID` | intégration Notion ; elle peut aussi se saisir plus tard sur `/notion` | non |

   Ces valeurs ne doivent figurer ni dans le dépôt, ni dans un message, ni dans une capture d'écran. La liste complète est commentée dans `.env.example`.
4. **Redéployer.** Onglet « Deployments » → dernier déploiement → « Redeploy », pour que les variables soient prises en compte.
5. **Activer le premier compte.** Ouvrez `/connexion` et connectez-vous avec `ADMIN_EMAIL` et `ADMIN_INITIAL_PASSWORD` : le compte administrateur est créé à cette première tentative, une seule fois, tant qu'aucun administrateur n'existe. Donnez votre accord, puis choisissez votre mot de passe personnel.
6. **Retirer le mot de passe provisoire.** Supprimez `ADMIN_INITIAL_PASSWORD` des variables Vercel : il ne sert plus dès qu'un administrateur existe. Créez ensuite un second compte administrateur sur `/comptes`, pour qu'un mot de passe oublié puisse toujours être réinitialisé par quelqu'un.
7. **Vérifier.** Depuis un poste où le dépôt est cloné :

   ```bash
   REPERES_PROD_URL=https://votre-adresse npm run verify:prod
   ```

   La commande ne modifie rien : elle contrôle que les pages répondent, que les rubriques réservées refusent un visiteur et que les indicateurs publics ne contiennent aucun chiffre de convention.

**Mises à jour.** Tant que le dépôt GitHub est relié au projet Vercel, chaque fusion dans `main` déclenche un déploiement de production, et chaque pull request reçoit une adresse d'aperçu. Pour que les aperçus n'écrivent pas dans les données de production, définissez `REPERES_DB_NAMESPACE` (par exemple `apercu`) pour l'environnement Preview, ainsi que `ADMIN_EMAIL` et `ADMIN_INITIAL_PASSWORD` propres aux aperçus.

**Autre hébergeur.** Le portail fonctionne sur tout hébergement Node.js 20 ou plus : `npm ci`, `npm run build`, puis `npm start`, qui écoute sur `0.0.0.0` et sur le port donné par la variable `PORT`. Définissez les mêmes variables, plus `REPERES_STORE=postgres` : sur un disque éphémère, un stockage en fichier serait perdu à chaque redémarrage.

### Comptes d'essai pour chaque rôle

Pour faire évaluer le portail, préparez un compte par rôle. Ne communiquez jamais le compte du premier administrateur.

1. Connectez-vous avec votre compte administrateur et ouvrez `/comptes`.
2. « Créer un compte » : un compte de rôle **Administration IFT**, avec une adresse dédiée à l'évaluation et un mot de passe provisoire.
3. « Créer un compte » : un compte de rôle **Responsable de communauté**, auquel vous attribuez une communauté (par exemple Les Pros de la Tech). Sans communauté attribuée, ce compte ne verrait aucune fiche.
4. **Activez chaque compte.** Dans une fenêtre de navigation privée, connectez-vous avec le mot de passe provisoire, donnez l'accord, puis choisissez le mot de passe définitif. Tant que ce n'est pas fait, la mention « Accord en attente » reste affichée sur `/comptes` et le compte n'a que les droits d'un visiteur.
5. Transmettez l'adresse du site, les deux adresses e-mail et les mots de passe définitifs par le canal prévu pour l'évaluation, jamais dans le dépôt.
6. Le rôle **Visiteur** ne demande aucun compte : il suffit d'ouvrir le site sans se connecter.

| Rôle | À vérifier |
|---|---|
| Visiteur | accueil, annuaire, événements publiés ; `/conventions`, `/comptes`, `/journal` et `/gestion` affichent « accès réservé » |
| Responsable de communauté | tableau de bord et événements de sa communauté ; aucune rubrique Conventions, Notion, Comptes ni Journal |
| Administration IFT | toutes les rubriques, dont les conventions et le journal d'audit |

Une fois l'évaluation terminée, désactivez ou supprimez ces comptes sur `/comptes` (« Gérer »). Le journal d'audit conserve la trace de ce qu'ils ont fait.

## Stockage des données

En production, les données sont conservées dans **Postgres (Neon)**, ajouté au projet Vercel par l'intégration Neon de la Vercel Marketplace, qui injecte `DATABASE_URL`. Chaque collection (événements, communautés, conventions, documents, journal Notion) est enregistrée dans la base, isolée par un espace de noms (`REPERES_DB_NAMESPACE`, `prod` par défaut) ; les tests écrivent dans un espace jetable. Les données initiales publiées par l'IFT sont insérées une seule fois, au premier démarrage sur une base vide ; ensuite, seules les saisies de l'équipe font foi.

Sur Vercel, l'application refuse de démarrer sans `DATABASE_URL` plutôt que d'écrire dans un fichier temporaire qui serait perdu. En local, sans base, elle utilise un fichier JSON (`REPERES_DATA_FILE`, par défaut dans le répertoire temporaire) ; `REPERES_STORE=postgres` ou `file` force le choix.

Les affiches envoyées depuis le formulaire d'un événement sont conservées à part, dans la table `reperes_files` (ou dans le dossier local `REPERES_FILES_DIR` en développement), et servies à l'adresse publique `/affiches/{identifiant}`. Le navigateur réduit l'image avant l'envoi (1 600 px au plus, 1,5 Mo au plus) ; le serveur n'accepte que du JPG, du PNG ou du WebP, vérifié sur le contenu du fichier. La fiche de l'événement ne garde que l'identifiant et les dimensions de l'affiche ; remplacer l'affiche, la retirer ou supprimer l'événement efface le fichier.

Les comptes, les sessions et le journal d'audit suivent la même règle : tables `reperes_users`, `reperes_sessions`, `reperes_login_attempts` et `reperes_audit` dans Postgres, ou fichier local `REPERES_ACCESS_FILE` (droits `0600`) en développement. Sur un hébergement dont le disque est éphémère (Render, par exemple), définir `DATABASE_URL` et `REPERES_STORE=postgres` : un fichier local y serait perdu à chaque redémarrage.

## Accès par rôles

Chaque personne a son propre compte. Les droits sont décidés à un seul endroit (`src/lib/access/policy.ts`) et vérifiés sur le serveur, dans chaque route API comme dans chaque page ; l'interface ne fait que masquer ce que le serveur refuse déjà.

| | Public (sans compte) | Responsable de communauté | Administration IFT |
|---|---|---|---|
| Événements | événements publiés, sans budget, note interne ni liste nominative ; intervenants ayant donné leur accord | ceux de ses communautés ; création et mise à jour (statuts `Brouillon` et `À valider`, sans budget) | tout |
| Communautés | présentation publique validée, sans référent ni suivi du partenariat | ses communautés uniquement (403 pour les autres) | tout, y compris création et suppression |
| Conventions | aucun accès | aucun accès | lecture et gestion |
| Documents | documents marqués « public » | ceux de ses communautés, hors « confidentiel » ; dépôt de comptes rendus | tout, y compris « confidentiel » |
| Tableau de bord (`/gestion`) | aucun accès | ses communautés | tout |
| Indicateurs, export | totaux publics | ceux de ses communautés | tout |
| Mémoire IA | données publiques | données de ses communautés | tout ; bilans |
| Notion, comptes, journal d'audit | aucun accès | aucun accès | gestion |

Un visiteur reçoit 401 (`AUTH_REQUIRED`) sur une ressource réservée, un compte hors périmètre 403 (`FORBIDDEN`).

**Comptes et mots de passe.** Le premier compte administrateur est créé à partir de `ADMIN_EMAIL` et `ADMIN_INITIAL_PASSWORD` (12 caractères au moins), une seule fois, tant qu'aucun administrateur n'existe. L'administration crée ensuite les autres comptes sur `/comptes` avec un mot de passe provisoire. À la première connexion, chaque personne donne son accord explicite sur l'usage de ses données (`/confidentialite`) puis choisit son mot de passe ; d'ici là, le compte n'a que les droits du public. Les mots de passe ne sont conservés que sous forme d'empreinte scrypt salée.

**Sessions.** Jeton aléatoire dans un cookie `HttpOnly`, `SameSite=Lax`, `Secure` en production ; la base n'en conserve que l'empreinte SHA-256. Une session se ferme après 2 heures d'inactivité et au plus tard après 12 heures ; la déconnexion, un changement de mot de passe, une désactivation ou une réinitialisation par l'administration la révoquent aussitôt.

**Tentatives de connexion.** Cinq échecs en 15 minutes verrouillent le compte pendant 15 minutes (réponse 429 avec `Retry-After`) ; les connexions sont aussi limitées par adresse. La réponse est la même, que le compte existe ou non.

**CSRF.** Toute requête authentifiée qui modifie des données doit porter l'en-tête `X-CSRF-Token` (jeton lié à la session, fourni par `GET /api/auth/session`) et venir de la même origine ; sinon 403.

**Journal d'audit.** Connexions (réussies ou non), déconnexions, consultations de conventions et de documents confidentiels, créations, modifications, suppressions, refus d'accès, gestion des comptes, synchronisations Notion et transmissions à un modèle externe sont enregistrés : compte, rôle, action, type et identifiant de ressource, date, résultat. Le journal est en ajout seul : l'application n'expose aucune modification ni suppression, et la base les refuse par déclencheur. Seule l'administration le consulte (`/journal`, `GET /api/audit`).

**Données confidentielles, IA et Notion.** L'assistant ne lit que ce que le rôle connecté peut lire. Les conventions, les documents confidentiels et les coordonnées des référents ne sont jamais joints à une requête vers un modèle externe : les questions qui les concernent sont traitées par le moteur intégré, sur le serveur. Le texte d'une convention n'est transmis à un modèle externe que si l'administrateur l'autorise explicitement et le justifie ; cette transmission est journalisée. La synchronisation Notion ne porte que sur les événements ; les conventions n'y sont jamais envoyées.

**Données personnelles.** Un compte ne contient qu'un nom, une adresse e-mail professionnelle, un rôle et les communautés attribuées. Les noms des participants importés ne sont visibles que de l'administration ; le public ne voit que les totaux.

## Dépôt de fichiers

Sur `/impact` (« Déposer un compte rendu »), un fichier PDF, DOCX, TXT ou Markdown de 4 Mo au plus est lu sur le serveur (`POST /api/documents/extract-text`, compte connecté) ; son texte pré-remplit le formulaire, puis l'analyse le rattache à un événement ou crée une fiche « À valider ». Le fichier lui-même n'est pas conservé, seul le texte l'est. Sur chaque événement, une liste de présence CSV (colonnes nom, organisation, communauté) renseigne le nombre réel de participants et la répartition par communauté.

## Génération et Notion

Variables facultatives (voir `.env.example`). Fournisseur retenu par priorité : `GEMINI_API_KEY` (Gemini, modèle `gemini-3.5-flash-lite` par défaut, modifiable avec `GEMINI_MODEL`), `XAI_API_KEY` (Grok), `AI_GATEWAY_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`. Sans clé, ou si le service ne répond pas, un moteur déterministe intégré répond à partir des seules données enregistrées.

Notion : `NOTION_API_KEY`, `NOTION_EVENTS_DB_ID` (ou connexion saisie sur `/notion`, chiffrée en AES-256-GCM dans un cookie HttpOnly). API `2025-09-03`, pagination par curseur, 3 requêtes par seconde, reprises sur 429/529.

Propriétés Notion reconnues (insensibles à la casse et aux accents) : titre (obligatoire), `Date`, `Catégorie`, `Statut`, `Espace`, `Public attendu`, `Participants`, `Budget`, `ID Repères`, `Résumé`.

## API

| Méthode | Route | Rôle |
|---|---|---|
| GET, POST | `/api/events` | liste filtrée selon le rôle, création (compte) |
| GET, PATCH, DELETE | `/api/events/{id}` | fiche (identifiant ou slug) |
| GET | `/affiches/{id}` | affiche d'un événement, publique et mise en cache |
| GET, POST | `/api/communities` · `/api/communities/{id}` | communautés (`q`, `domain`, `theme`) ; écriture réservée à l'administration |
| GET, POST | `/api/conventions` | administration : liste (`status`, `communityId`), enregistrement |
| GET, PATCH, DELETE | `/api/conventions/{id}` | administration : convention |
| POST | `/api/conventions/propose` | administration : texte d'une convention → champs proposés (`externalAi: { authorized, justification }` pour un modèle externe) |
| GET, POST | `/api/documents` · `/api/documents/{id}` | comptes rendus et documents, selon leur visibilité (`public`, `interne`, `confidentiel`) |
| GET | `/api/alerts/conventions?within=60` | administration : échéances des conventions |
| GET | `/api/stats` | indicateurs du tableau de bord, limités au rôle |
| POST | `/api/ai/ask` | `{ question }` → réponse et citations, sur les seules données du rôle |
| POST | `/api/ai/extract` | `{ text, documentType?, eventId?, createRecord?, save? }` → analyse, archivage, rattachement |
| POST | `/api/ai/bilan` | administration : `{ eventId }` → bilan structuré |
| POST | `/api/documents/extract-text` | fichier (multipart) → texte |
| POST, GET | `/api/auth/login` · `/api/auth/logout` · `/api/auth/session` | connexion (`{ email, password }`), déconnexion, session et jeton CSRF |
| POST | `/api/auth/consent` · `/api/auth/password` | accord sur les conditions, changement de mot de passe |
| GET, POST, PATCH, DELETE | `/api/users` · `/api/users/{id}` | administration : comptes, rôles, communautés attribuées, réinitialisation |
| GET | `/api/audit` | administration : journal d'audit (`action`, `outcome`, `userId`, `resourceType`, `before`, `limit`) |
| GET, POST, DELETE | `/api/notion/*` | administration : connexion, import, export, aperçu, état |

## Architecture

```
src/
  app/            pages (App Router) et routes API
  components/     interface (formulaires dans components/forms/)
  lib/
    types.ts      modèle de domaine
    schemas.ts    schémas Zod
    data/         programmation, espaces et organisations publiés par l'IFT
    repository/   accès aux données (interface, Postgres, fichier JSON local) ; access-* : comptes, sessions, journal d'audit
    access/       rôles, politique d'accès, mots de passe, sessions, lecteur de données filtré par rôle
    auth.ts       garde serveur des routes et des pages (session, CSRF, refus, audit)
    impact.ts     indicateurs d'impact jeunesse
    alerts.ts     échéances des conventions (60 jours)
    ai/           recherche sourcée, extraction, bilans
    notion/       synchronisation Notion
tests/            tests Vitest ; tests/fixtures/ contient un jeu de test isolé, jamais servi par le portail
e2e/              tests Playwright
scripts/          verify-prod.mjs (vérification du site en ligne)
```

Le choix du stockage se fait dans `src/lib/repository/index.ts` ; toute autre base peut être branchée en implémentant les interfaces `Repository` (`src/lib/repository/types.ts`) et `AccessRepository` (`src/lib/repository/access-types.ts`).

## Poids des pages

Le portail est conçu pour des connexions modestes : une seule police (27 Ko), 12 Ko de CSS, des images au format WebP redimensionnées à la largeur de l'écran et chargées seulement lorsqu'elles approchent de la zone visible, aucun script tiers.

Mesures du 17 décembre 2026 sur le build de production (`npm run build`, `npm start`), écran de 375 px, cache vide, débit limité à 1,6 Mbit/s en réception et 750 kbit/s en émission, latence de 150 ms. Le poids est celui qui transite réellement (compressé).

| Page | Poids à l'ouverture | Après défilement complet | Requêtes | Premier affichage | Chargement complet |
|---|---|---|---|---|---|
| Accueil `/` | 322 Ko | 479 Ko | 26 | 0,7 s | 1,8 s |
| Annuaire `/communautes` | 295 Ko | 313 Ko | 30 | 0,7 s | 1,7 s |
| Fiche communauté | 319 Ko | 325 Ko | 33 | 0,7 s | 1,8 s |
| Événements `/evenements` | 427 Ko | 494 Ko | 30 | 0,7 s | 2,4 s |
| Page événement | 336 Ko | 346 Ko | 31 | 0,7 s | 1,9 s |
| Impact `/impact` | 295 Ko | 338 Ko | 28 | 0,7 s | 1,7 s |
| Mémoire IA `/recherche` | 274 Ko | 277 Ko | 28 | 0,7 s | 1,6 s |
| À propos `/a-propos` | 372 Ko | 378 Ko | 28 | 0,7 s | 2,0 s |
| Connexion `/connexion` | 270 Ko | 275 Ko | 26 | 0,7 s | 1,6 s |
| Tableau de bord `/gestion` (administration) | 359 Ko | 482 Ko | 37 | 0,8 s | 1,9 s |
| Conventions, Comptes, Journal, Notion | 280 à 298 Ko | 290 à 311 Ko | — | 0,7 s | 1,7 s |

Répartition type : JavaScript 205 à 230 Ko, images 2 à 193 Ko selon la page, police 27 Ko, HTML 8 à 19 Ko, CSS 12 Ko. Les images les plus lourdes sont trois photographies de l'IFT (62 à 87 Ko) ; les affiches pèsent 20 à 42 Ko.

Sur une connexion plus lente (400 kbit/s, latence de 400 ms), le premier affichage intervient vers 2,1 s sur toutes les pages ; le chargement complet prend 6 à 7 s, et près de 11 s pour la page Événements, la plus illustrée.

Limites de ces mesures : elles ont été prises contre un serveur local, donc sans la distance réelle entre Lomé et l'hébergement ni le temps de réponse de la base ; le poids d'une seconde visite, avec le cache du navigateur, n'a pas été mesuré.

## Identité visuelle

Charte de l'Institut français : fond blanc `#FFFFFF`, surfaces `#F4F5F9`, bleu officiel `#3558A2` comme unique accent, filets de 1 px, angles de 2 px, Plus Jakarta Sans pour les textes et titres, Geist Mono pour les dates et libellés. Animations sobres (transform et opacité), désactivées si le système demande de réduire les animations.

| Élément | Emplacement |
|---|---|
| Couleurs | bloc « Jetons de couleur » de `src/app/globals.css` |
| Logo, nom, coordonnées, crédits | `BRAND` et `CONTACT` dans `src/lib/brand.ts` |
| Photographies et affiches | `PHOTOS`, `POSTERS`, `VENUES` dans `src/lib/brand.ts` (WebP dans `public/images/`) |

Logo, photographies et affiches © Institut français du Togo.

## Licence

Code source sous licence MIT — Copyright (c) 2026 Florent Alipoe.
