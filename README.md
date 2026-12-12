# Repères — Institut Français du Togo

La mémoire des événements de l'IFT : une plateforme qui centralise, archive et documente les événements de l'Institut Français du Togo, ses communautés partenaires et ses conventions, synchronisée avec Notion.

Projet présenté au Hackathon IFT (Les Pros de la Tech × Notion Fest) par Florent Alipoe.

## Fonctionnalités

- **Archives des événements** : filtres par espace IFT (Auditorium, Médiathèque, Scène Jimi Hope, Jardins, salles de conférence et de cours), catégorie, statut, communauté, année et période ; vue liste ou calendrier.
- **Communautés partenaires** et **veille des conventions** : alerte automatique sur les conventions qui arrivent à échéance sous 60 jours (tableau de bord, communautés, documents, API).
- **Ingestion documentaire** : un programme, une convention ou un compte rendu collé est converti en données structurées (parties, dates, engagements, budget, échéances, points de vigilance), puis une fiche événement est créée en statut « À valider », reliée à l'espace IFT et aux communautés détectés.
- **Bilan post-événement en un clic** : synthèse institutionnelle structurée, enregistrée dans la fiche et exportable en blocs Notion.
- **Recherche sourcée** : questions en langage naturel sur toutes les archives, avec citations cliquables vers les fiches.
- **Connecteur Notion** : import de la base Événements, export des fiches et bilans en vrais blocs (titres, encadrés, listes, séparateurs), journal des synchronisations.

Sans clé, tout fonctionne en **mode démonstration** : données de démonstration étiquetées, moteur de rédaction et d'extraction intégré, synchronisations Notion simulées et journalisées.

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
| `npm test` | tests Vitest (dépôt, alertes, Notion, génération) |

## Architecture

```
src/
  app/                 pages (App Router) et routes API
  components/          interface (provisoire, remplaçable sans toucher à la logique)
  lib/
    types.ts           modèle de domaine
    schemas.ts         schémas Zod (validation des API et des sorties générées)
    demo-data.ts       données de démonstration (lib/demo/)
    repository/        accès aux données (interface + implémentation mémoire/JSON)
    notion/            client Notion, blocs, correspondance des propriétés, synchronisation
    ai/                recherche, bilans, extraction (modèle + moteur intégré)
    alerts.ts          veille des conventions
tests/                 tests Vitest
```

- **Données** : toutes les pages et routes passent par `getRepository()`. Pour brancher Postgres ou Supabase, implémenter l'interface `Repository` (`src/lib/repository/types.ts`) et la retourner dans `src/lib/repository/index.ts` lorsque `DATABASE_URL` est défini.
- **Notion** : version d'API fixée à `2025-09-03` ; l'identifiant de base est résolu en `data_source_id` (mis en cache) ; pagination par curseur ; file d'attente à 3 requêtes par seconde ; reprises automatiques sur 429/529 en respectant `Retry-After` ; textes découpés à 2 000 caractères et blocs envoyés par lots de 100. La clé reste côté serveur : variables d'environnement, ou connexion saisie dans l'interface et chiffrée (AES-256-GCM) dans un cookie HttpOnly.
- **Génération** : Vercel AI SDK, sorties structurées validées par Zod (`Output.object`). En l'absence de clé ou en cas d'erreur, le moteur intégré produit une réponse déterministe à partir des archives : la démonstration ne s'interrompt jamais.

## API

| Méthode | Route | Rôle |
|---|---|---|
| GET, POST | `/api/events` | liste filtrée (`q`, `space`, `category`, `status`, `communityId`, `from`, `to`, `year`, `hasReport`, `sort`, `limit`), création |
| GET, PATCH, DELETE | `/api/events/{id}` | fiche (identifiant ou slug) |
| GET, POST | `/api/communities` · `/api/communities/{id}` | communautés |
| GET, POST | `/api/documents` · `/api/documents/{id}` | documents |
| GET | `/api/alerts/conventions?within=60` | conventions arrivant à échéance |
| GET | `/api/stats` | indicateurs du tableau de bord |
| POST | `/api/ai/ask` | `{ question }` → réponse et citations |
| POST | `/api/ai/bilan` | `{ eventId, save? }` → bilan structuré |
| POST | `/api/ai/extract` | `{ text \| documentId, createRecord?, save?, title? }` → extraction, détection, fiche « À valider » |
| GET | `/api/notion/status?check=1` | état de la connexion et journal |
| POST, DELETE | `/api/notion/connect` | connexion de session (cookie chiffré) |
| POST | `/api/notion/import` · `/api/notion/export` | synchronisation |
| GET | `/api/notion/preview?eventId=` | aperçu des blocs Notion |
| POST | `/api/demo/reset` | restauration du jeu de démonstration |

## Base Notion attendue

Propriétés reconnues (noms insensibles à la casse et aux accents) : titre (obligatoire), `Date`, `Catégorie`, `Statut`, `Espace`, `Public attendu`, `Participants`, `Budget`, `ID Repères`, `Résumé`. Les propriétés absentes sont ignorées ; la page « Connecteur Notion » affiche la correspondance détectée.

## Charte graphique et identité

Interface « Museum Archive » : papier clair `#F6F3EC`, filets de 1 px, Cormorant Garamond (titres), Geist (interface) et Geist Mono (cotes, dates). Une seule couleur d'accent : le bleu officiel du réseau Institut français, `#3558A2` (charte 2022). Aucun dégradé, aucun mode sombre ; les animations respectent le réglage « Réduire les animations » du système.

Tout se remplace depuis trois endroits :

| Élément | Emplacement |
|---|---|
| Couleurs, rayons, ombres | bloc « Jetons de couleur » en tête de `src/app/globals.css` |
| Logo, nom, textes de marque, crédits | `BRAND` dans `src/lib/brand.ts` (fichier logo dans `public/images/brand/`) |
| Photographies des lieux et des fiches | `VENUES` et `PHOTOS` dans `src/lib/brand.ts` (fichiers WebP dans `public/images/venues/` et `public/images/photos/`) |

Le logo officiel de l'Institut français du Togo est affiché tel quel, sur fond clair, à 60 px de haut minimum. Photographies © Institut français du Togo ; l'auditorium utilise un visuel d'illustration signalé comme tel, faute de photographie officielle.

## Données de démonstration

Les espaces, types d'événements et communautés partenaires s'appuient sur la programmation publique de l'IFT. Effectifs, budgets, conventions, référents et textes sont illustratifs ; certaines structures partenaires sont inventées pour la démonstration. Aucune donnée interne de l'IFT n'est utilisée.
