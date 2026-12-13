# Repères — Portail administrateur des communautés · Institut français du Togo

Portail interne destiné aux administrateurs de l'Institut français du Togo (IFT) : il centralise les communautés tech de Lomé, historise leurs événements, suit les conventions signées et mesure l'impact des actions menées auprès de la jeunesse.

Projet open source, publié sous licence MIT (voir `LICENSE`).

## Les six modules

| Module | Route | Rôle |
|---|---|---|
| Tableau de bord | `/` | indicateurs calculés en direct (communautés recensées, événements historisés, conventions suivies et échéances, comptes rendus archivés, participants cumulés), actions rapides, prochains rendez-vous, référentiel des six espaces de l'IFT |
| Événements et dates | `/evenements` | vues cartes, liste et calendrier ; filtres par discipline, espace, année, communauté, statut, mois et texte ; création (`?nouveau=1`) et mise à jour : dates, horaires, espace, communautés, statut, participants réels, note d'impact jeunesse |
| Communautés | `/communautes` | organisations partenaires, ajout d'une communauté ; pour chacune : événements liés, participants relevés, conventions |
| Conventions | `/conventions` | suivi des conventions signées : enregistrement (`?nouvelle=1`), filtres `Signée`, `En cours`, `À renouveler`, `Expirée`, changement de statut en un clic, alerte 60 jours avant l'échéance |
| Impact et comptes rendus | `/impact` | participants par événement, par communauté et par discipline, taux d'événements documentés, notes d'impact ; dépôt d'un compte rendu (`?depot=1`) analysé puis rattaché à un événement ou à une fiche « À valider ». `/documents` redirige ici. |
| Participants | sur chaque fiche | le nombre réel de participants se saisit sur l'événement et alimente le tableau de bord et `/impact` |

En bonus :

- **Mémoire IA** (`Ctrl K` ou `⌘ K`, page `/recherche`) : questions en langage naturel sur les événements, espaces, communautés, conventions, comptes rendus et indicateurs d'impact, avec citations cliquables.
- **Notion** (`/notion`) : import et export de la base Événements, journal des synchronisations.

Aucun chiffre n'est inventé : les données initiales (`src/lib/data/`) ne reprennent que la programmation, les espaces et les organisations publiés par l'IFT. Conventions, comptes rendus et participants partent de zéro et ne proviennent que des saisies de l'équipe.

## Démarrage

```bash
npm install
cp .env.example .env.local   # facultatif : clés de génération et Notion
npm run dev
```

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de développement |
| `npm run build` / `npm start` | build et serveur de production |
| `npm run lint` | ESLint |
| `npm run typecheck` | génération des types de routes puis `tsc --noEmit` |
| `npm test` | tests Vitest : accès administrateur, questions de référence de la Mémoire IA (contexte et réponses), import/export Notion contre un faux serveur Notion local (aucun doublon), lecture des fichiers, liste de présence ; persistance Postgres si `DATABASE_URL` est défini (espace de noms jetable, nettoyé à la fin) |
| `npm run test:e2e` | Playwright à 1440 px et 375 px : toutes les pages sans erreur, sans débordement ni chaîne interdite, programme tech par défaut, refus des écritures sans session, connexion, création, 20 relectures et suppression d'une fiche. Le build doit exister (`npm run build`) ; le serveur d'essai utilise un fichier temporaire et un code d'accès d'essai, jamais la base de production |
| `REPERES_LIVE_URL=https://… npm run test:ai-live` | questions de référence contre le modèle réel, via le site déployé, avec un plafond de latence |
| `npm run verify:prod` | vérification du site en ligne sans rien modifier : pages, chaînes interdites, refus sans session, redirection `/documents`, questions de référence. `-- --persistence` ajoute une fiche d'essai créée, relue 20 fois puis supprimée (code lu dans `ADMIN_ACCESS_CODE` ou dans le fichier `ADMIN_CODE_FILE`, jamais affiché). Adresse : `REPERES_PROD_URL` |

## Stockage des données

En production, les données sont conservées dans **Postgres (Neon)**, ajouté au projet Vercel par l'intégration Neon de la Vercel Marketplace, qui injecte `DATABASE_URL`. Chaque collection (événements, communautés, conventions, documents, journal Notion) est enregistrée dans la base, isolée par un espace de noms (`REPERES_DB_NAMESPACE`, `prod` par défaut) ; les tests écrivent dans un espace jetable. Les données initiales publiées par l'IFT sont insérées une seule fois, au premier démarrage sur une base vide ; ensuite, seules les saisies de l'équipe font foi.

Sur Vercel, l'application refuse de démarrer sans `DATABASE_URL` plutôt que d'écrire dans un fichier temporaire qui serait perdu. En local, sans base, elle utilise un fichier JSON (`REPERES_DATA_FILE`, par défaut dans le répertoire temporaire) ; `REPERES_STORE=postgres` ou `file` force le choix.

## Accès administrateur

La consultation est publique ; toute écriture (création, modification, suppression, dépôt de compte rendu, bilan, import et export Notion) exige une session administrateur.

- Le code d'accès est défini par la variable `ADMIN_ACCESS_CODE` (variable protégée sur Vercel, jamais dans le dépôt). Il se saisit sur `/connexion`, ou dans la fenêtre qui s'ouvre lorsqu'un bouton d'écriture est utilisé sans session.
- La session est un cookie HttpOnly signé (HMAC avec `SESSION_SECRET`), valable 12 heures ; « Déconnexion » dans l'en-tête la ferme.
- Sans session, les routes d'écriture répondent 401. Les routes de génération et la lecture de fichiers sont limitées en nombre de requêtes par minute.
- Les noms des participants importés ne sont visibles que des administrateurs ; le public ne voit que les totaux.

## Dépôt de fichiers

Sur `/impact` (« Déposer un compte rendu »), un fichier PDF, DOCX, TXT ou Markdown de 4 Mo au plus est lu sur le serveur (`POST /api/documents/extract-text`, administrateur) ; son texte pré-remplit le formulaire, puis l'analyse le rattache à un événement ou crée une fiche « À valider ». Le fichier lui-même n'est pas conservé, seul le texte l'est. Sur chaque événement, une liste de présence CSV (colonnes nom, organisation, communauté) renseigne le nombre réel de participants et la répartition par communauté.

## Génération et Notion

Variables facultatives (voir `.env.example`). Fournisseur retenu par priorité : `XAI_API_KEY` (Grok), `AI_GATEWAY_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`. Sans clé, ou si le service ne répond pas, un moteur déterministe intégré répond à partir des seules données enregistrées.

Notion : `NOTION_API_KEY`, `NOTION_EVENTS_DB_ID` (ou connexion saisie sur `/notion`, chiffrée en AES-256-GCM dans un cookie HttpOnly). API `2025-09-03`, pagination par curseur, 3 requêtes par seconde, reprises sur 429/529.

Propriétés Notion reconnues (insensibles à la casse et aux accents) : titre (obligatoire), `Date`, `Catégorie`, `Statut`, `Espace`, `Public attendu`, `Participants`, `Budget`, `ID Repères`, `Résumé`.

## API

| Méthode | Route | Rôle |
|---|---|---|
| GET, POST | `/api/events` | liste filtrée, création |
| GET, PATCH, DELETE | `/api/events/{id}` | fiche (identifiant ou slug) |
| GET, POST | `/api/communities` · `/api/communities/{id}` | communautés |
| GET, POST | `/api/conventions` | liste (`status`, `communityId`), enregistrement |
| GET, PATCH, DELETE | `/api/conventions/{id}` | convention |
| GET, POST | `/api/documents` · `/api/documents/{id}` | comptes rendus et documents |
| GET | `/api/alerts/conventions?within=60` | échéances des conventions |
| GET | `/api/stats` | indicateurs du tableau de bord |
| POST | `/api/ai/ask` | `{ question }` → réponse et citations |
| POST | `/api/ai/extract` | `{ text, documentType?, eventId?, createRecord?, save? }` → analyse, archivage, rattachement |
| POST | `/api/ai/bilan` | `{ eventId }` → bilan structuré |
| POST | `/api/documents/extract-text` | fichier (multipart) → texte |
| POST, GET | `/api/auth/login` · `/api/auth/logout` · `/api/auth/session` | session administrateur |
| GET, POST, DELETE | `/api/notion/*` | connexion, import, export, aperçu, état |

## Architecture

```
src/
  app/            pages (App Router) et routes API
  components/     interface (formulaires dans components/forms/)
  lib/
    types.ts      modèle de domaine
    schemas.ts    schémas Zod
    data/         programmation, espaces et organisations publiés par l'IFT
    repository/   accès aux données (interface, Postgres, fichier JSON local)
    impact.ts     indicateurs d'impact jeunesse
    alerts.ts     échéances des conventions (60 jours)
    ai/           recherche sourcée, extraction, bilans
    notion/       synchronisation Notion
tests/            tests Vitest ; tests/fixtures/ contient un jeu de test isolé, jamais servi par le portail
e2e/              tests Playwright
scripts/          verify-prod.mjs (vérification du site en ligne)
```

Le choix du stockage se fait dans `src/lib/repository/index.ts` ; toute autre base peut être branchée en implémentant l'interface `Repository` (`src/lib/repository/types.ts`).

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
