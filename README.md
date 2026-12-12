# Repères — Institut Français du Togo

La mémoire des événements de l'IFT : une plateforme qui présente l'agenda de l'Institut Français du Togo, archive ses événements et recense les organisations partenaires, avec une synchronisation possible vers Notion pour l'équipe.

## Fonctionnalités

- **Agenda et archives** : événements à venir et passés, avec filtres par espace de l'IFT, discipline, année, organisation et période ; vues cartes, liste ou calendrier ; fiche détaillée avec l'affiche officielle.
- **Espaces de l'IFT** : les six espaces officiels (jardins, scène Jimi Hope, salle de conférence, salle bleue, petite salle, médiathèque) avec leurs capacités.
- **Organisations partenaires** : fiches descriptives et événements associés. Les informations non documentées (effectifs, référents, conventions, budgets) sont simplement omises.
- **Mémoire IA** : questions en langage naturel sur la programmation, les espaces et les organisations, avec citations cliquables vers les sources.
- **Espace équipe** (`/notion`) : import de la base Événements de Notion, journal des synchronisations et dépôt de documents (programme, convention, compte rendu) analysés puis archivés.

Sans clé de service, la Mémoire IA et l'analyse de documents reposent sur un moteur déterministe intégré qui n'utilise que les données archivées.

## Démarrage

```bash
npm install
cp .env.example .env.local   # facultatif : clés xAI (Grok), AI Gateway, Groq ou OpenAI, et Notion
npm run dev
```

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de développement |
| `npm run build` / `npm start` | build et serveur de production |
| `npm run lint` | ESLint |
| `npm run typecheck` | génération des types de routes puis `tsc --noEmit` |
| `npm test` | tests Vitest (données publiées, dépôt, alertes, Notion, Mémoire IA) |

## Architecture

```
src/
  app/                 pages (App Router) et routes API
  components/          interface
  lib/
    types.ts           modèle de domaine
    schemas.ts         schémas Zod (validation des API et des sorties générées)
    data/              programmation et organisations publiées par l'IFT
    seed.ts            jeu de données initial
    repository/        accès aux données (interface + implémentation mémoire/JSON)
    notion/            client Notion, blocs, correspondance des propriétés, synchronisation
    ai/                recherche, bilans, extraction (modèle + moteur intégré)
    alerts.ts          veille des conventions (échéances sous 60 jours)
tests/                 tests Vitest
  fixtures/            jeu de test volontairement riche (bilans, conventions, documents), jamais servi par le site
```

- **Données** : toutes les pages et routes passent par `getRepository()`. Le jeu initial (`src/lib/data/`) ne contient que des informations publiées par l'IFT ; les champs inconnus restent vides (`null`) et ne sont jamais affichés. Pour brancher Postgres ou Supabase, implémenter l'interface `Repository` (`src/lib/repository/types.ts`) et la retourner dans `src/lib/repository/index.ts` lorsque `DATABASE_URL` est défini.
- **Notion** : version d'API fixée à `2025-09-03` ; l'identifiant de base est résolu en `data_source_id` (mis en cache) ; pagination par curseur ; file d'attente à 3 requêtes par seconde ; reprises automatiques sur 429/529 en respectant `Retry-After` ; textes découpés à 2 000 caractères et blocs envoyés par lots de 100. La clé reste côté serveur : variables d'environnement, ou connexion saisie dans l'espace équipe et chiffrée (AES-256-GCM) dans un cookie HttpOnly.
- **Génération** : Vercel AI SDK, sorties structurées validées par Zod (`Output.object`). Fournisseur retenu par priorité : `XAI_API_KEY`, AI Gateway, `GROQ_API_KEY`, `OPENAI_API_KEY`. En l'absence de clé ou en cas d'erreur, le moteur intégré produit une réponse déterministe à partir des archives.

## API

| Méthode | Route | Rôle |
|---|---|---|
| GET, POST | `/api/events` | liste filtrée (`q`, `space`, `category`, `status`, `communityId`, `from`, `to`, `year`, `hasReport`, `sort`, `limit`), création |
| GET, PATCH, DELETE | `/api/events/{id}` | fiche (identifiant ou slug) |
| GET, POST | `/api/communities` · `/api/communities/{id}` | organisations partenaires |
| GET, POST | `/api/documents` · `/api/documents/{id}` | documents |
| GET | `/api/alerts/conventions?within=60` | conventions arrivant à échéance |
| GET | `/api/stats` | indicateurs |
| POST | `/api/ai/ask` | `{ question }` → réponse et citations |
| POST | `/api/ai/bilan` | `{ eventId, save? }` → bilan structuré |
| POST | `/api/ai/extract` | `{ text | documentId, createRecord?, save?, title? }` → extraction, détection, fiche « À valider » |
| GET | `/api/notion/status?check=1` | état de la connexion et journal |
| POST, DELETE | `/api/notion/connect` | connexion de session (cookie chiffré) |
| POST | `/api/notion/import` · `/api/notion/export` | synchronisation |
| GET | `/api/notion/preview?eventId=` | aperçu des blocs Notion |

## Base Notion attendue

Propriétés reconnues (noms insensibles à la casse et aux accents) : titre (obligatoire), `Date`, `Catégorie`, `Statut`, `Espace`, `Public attendu`, `Participants`, `Budget`, `ID Repères`, `Résumé`. Les propriétés absentes sont ignorées ; l'espace équipe affiche la correspondance détectée.

## Charte graphique et identité

Interface sobre et institutionnelle : fond blanc `#FFFFFF`, surfaces `#F4F5F9`, filets de 1 px, angles de 2 px, Plus Jakarta Sans (textes et titres) et Geist Mono (dates, libellés techniques). Une seule couleur d'accent : le bleu officiel du réseau Institut français, `#3558A2` (charte 2022). Aucun dégradé, aucun mode sombre ; les animations respectent le réglage « Réduire les animations » du système.

Tout se remplace depuis trois endroits :

| Élément | Emplacement |
|---|---|
| Couleurs, rayons, ombres | bloc « Jetons de couleur » en tête de `src/app/globals.css` |
| Logo, nom, coordonnées, crédits | `BRAND` et `CONTACT` dans `src/lib/brand.ts` (fichier logo dans `public/images/brand/`) |
| Photographies des espaces et affiches des événements | `PHOTOS`, `POSTERS` et `VENUES` dans `src/lib/brand.ts` (fichiers WebP dans `public/images/venues/`, `public/images/photos/` et `public/images/affiches/`) |

Le logo officiel de l'Institut français du Togo est affiché tel quel, sur fond clair, à 60 px de haut minimum. Photographies et affiches © Institut français du Togo.

## Sources des données

Les événements, espaces, capacités et coordonnées proviennent des publications officielles de l'IFT (site institutfrancais-togo.com et ses réseaux). Les effectifs, budgets, conventions et référents ne sont pas renseignés tant que l'équipe ne les a pas communiqués.
