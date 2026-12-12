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
| `npm test` | tests Vitest |

Les données sont conservées dans un fichier JSON (`REPERES_DATA_FILE`, par défaut dans le répertoire temporaire du serveur).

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
    repository/   accès aux données (interface + implémentation mémoire/JSON)
    impact.ts     indicateurs d'impact jeunesse
    alerts.ts     échéances des conventions (60 jours)
    ai/           recherche sourcée, extraction, bilans
    notion/       synchronisation Notion
tests/            tests Vitest ; tests/fixtures/ contient un jeu de test isolé, jamais servi par le portail
```

Pour brancher Postgres ou Supabase, implémenter l'interface `Repository` (`src/lib/repository/types.ts`) et la retourner dans `src/lib/repository/index.ts`.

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
