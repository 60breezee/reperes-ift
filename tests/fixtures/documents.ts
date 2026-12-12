import type { DocumentRecord, SyncLog } from "../../src/lib/types";

/** Conventions, comptes rendus et fiches — Données de démonstration (textes illustratifs). */
export const FIXTURE_DOCUMENTS: DocumentRecord[] = [
  {
    id: "DOC-2026-001",
    title: "Convention de partenariat IFT — Les Pros de la Tech",
    type: "convention",
    communityId: "com-lpt",
    date: "2026-01-15",
    rawText: `CONVENTION DE PARTENARIAT

Entre : l'Institut Français du Togo, avenue de Gaulle, Lomé, ci-après « l'IFT »,
Et : Les Pros de la Tech, communauté tech de Lomé, ci-après « le partenaire ».

Objet : organisation conjointe de rencontres et d'ateliers consacrés au numérique à l'IFT.

Article 2 — Durée
La présente convention prend effet le 1er février 2026 et s'achève le 30 juin 2027.

Article 3 — Engagements de l'IFT
- Mettre à disposition la salle de conférence quatre samedis par an.
- Assurer la communication des événements dans l'agenda culturel de l'IFT.
- Fournir le Wi-Fi et le matériel de projection.

Article 4 — Engagements du partenaire
- Mobiliser des intervenants et des mentors bénévoles.
- Transmettre la liste des participants dans les 7 jours suivant chaque événement.
- Remettre un compte rendu écrit après chaque rencontre.

Article 5 — Moyens et budget
- Mise à disposition de la salle de conférence, valorisée à 450 000 FCFA par journée.
- Contribution de l'IFT à la restauration : 300 000 FCFA par événement.

Article 6 — Échéances
- 15 mars 2026 : calendrier annuel des rencontres.
- 30 juin 2026 : bilan intermédiaire.

Article 7 — Résiliation
La convention peut être résiliée par l'une des parties avec un préavis de deux mois.

Fait à Lomé, le 15 janvier 2026.`,
  },
  {
    id: "DOC-2026-002",
    title: "Convention — Festival du Cinéma Togolais 2026 avec le Ciné-Club de Lomé",
    type: "convention",
    eventId: "EVT-2026-0034",
    communityId: "com-cine-club",
    date: "2026-02-10",
    rawText: `CONVENTION DE COPRODUCTION

Entre : l'Institut Français du Togo, ci-après « l'IFT »,
Et : le Ciné-Club de Lomé, association, ci-après « le partenaire ».

Objet : coproduction de la 6e édition du Festival du Cinéma Togolais.

Article 2 — Durée
Du 1er mars 2026 au 30 septembre 2027.

Article 3 — Engagements de l'IFT
- Mettre à disposition l'auditorium et les jardins du 18 au 22 mars 2026.
- Prendre en charge les droits de projection des longs métrages.

Article 4 — Engagements du partenaire
- Assurer la sélection et la programmation des films.
- Animer les débats après les projections.

Article 5 — Moyens et budget
- Budget global du festival : 18 000 000 FCFA, dont 12 500 000 FCFA à la charge de l'IFT.
- Sous-titrage : 1 200 000 FCFA à la charge du partenaire.

Article 6 — Échéances
- 15 février 2026 : liste définitive des films.
- 30 mars 2026 : bilan financier.

Point d'attention : la clause de sous-titrage ne précise pas les langues nationales concernées.

Fait à Lomé, le 10 février 2026.`,
  },
  {
    id: "DOC-2025-014",
    title: "Convention de partenariat IFT — Université de Lomé",
    type: "convention",
    communityId: "com-univ-lome",
    date: "2025-01-10",
    rawText: `CONVENTION-CADRE DE PARTENARIAT

Entre : l'Institut Français du Togo, ci-après « l'IFT »,
Et : l'Université de Lomé, ci-après « l'Université ».

Objet : coopération pour la Nuit des Idées et le cycle de conférences de l'IFT.

Article 2 — Durée
La convention prend effet le 15 janvier 2025 et s'achève le 15 janvier 2027. Elle n'est pas renouvelable tacitement.

Article 3 — Engagements de l'IFT
- Accueillir chaque année la Nuit des Idées dans ses jardins.
- Inviter des chercheurs de l'Université aux conférences.

Article 4 — Engagements du partenaire
- Relayer les événements auprès des étudiants.
- Proposer deux intervenants par édition.

Article 5 — Moyens et budget
- Prise en charge par l'IFT du transport des intervenants : 600 000 FCFA par an.

Article 6 — Échéances
- 15 novembre 2026 : proposition de thème pour la Nuit des Idées 2027.

Fait à Lomé, le 10 janvier 2025.`,
  },
  {
    id: "DOC-2026-019",
    title: "Convention d'association — Forum Femmes et IA, 2e édition",
    type: "convention",
    eventId: "EVT-2026-0109",
    communityId: "com-fia",
    date: "2026-08-20",
    rawText: `CONVENTION D'ASSOCIATION

Entre : l'Institut Français du Togo, ci-après « l'IFT »,
Et : le Forum Femmes et IA, ci-après « le partenaire ».

Objet : association de l'IFT à la deuxième édition du Forum Femmes et IA.

Article 2 — Durée
Du 1er septembre 2026 au 31 décembre 2026.

Article 3 — Engagements de l'IFT
- Accueillir le forum dans la salle de conférence le 3 octobre 2026.
- Financer la venue de deux intervenantes.

Article 4 — Engagements du partenaire
- Assurer la programmation et la modération.
- Citer l'IFT sur tous les supports de communication.

Article 5 — Moyens et budget
- Contribution de l'IFT : 1 500 000 FCFA.

Article 6 — Échéances
- 31 octobre 2026 : remise du bilan du forum.

Fait à Lomé, le 20 août 2026.`,
  },
  {
    id: "DOC-2026-021",
    title: "Compte rendu — réunion de préparation du Forum Numérique",
    type: "compte-rendu",
    eventId: "EVT-2026-0057",
    communityId: "com-lpt",
    date: "2026-04-22",
    rawText: `COMPTE RENDU DE RÉUNION — 22 avril 2026, salle de conférence

Participants : service culturel de l'IFT, Les Pros de la Tech, Notion Togo, Association des Jeunes Nocodeurs.

Objet : préparation du Forum Numérique & Communautés Tech du 16 mai 2026.

Décisions :
- Quatre ateliers en parallèle l'après-midi (Notion, no-code, design d'interface, données).
- Inscriptions en ligne obligatoires, jauge de 300 personnes.

Actions de l'IFT :
- Réserver la salle de conférence et la médiathèque.
- Renforcer le Wi-Fi (devis de 350 000 FCFA).

Actions des partenaires :
- Les Pros de la Tech : mobiliser 8 mentors.
- Notion Togo : animer l'atelier d'organisation des données.

Échéances :
- 5 mai 2026 : programme définitif.
- 12 mai 2026 : clôture des inscriptions.

Point de vigilance : la capacité Wi-Fi n'a pas été testée à pleine charge.`,
  },
  {
    id: "DOC-2026-030",
    title: "Compte rendu — comité de programmation de décembre",
    type: "compte-rendu",
    date: "2026-11-20",
    rawText: `COMPTE RENDU — Comité de programmation du 20 novembre 2026

Participants : direction de l'IFT, service culturel, médiathèque, service technique.

Décisions :
- Maintien du concert de fin d'année dans les jardins le 20 décembre 2026.
- Accueil du TECH MEET UP « Innover avec l'Intelligence Artificielle » sur la scène Jimi Hope le 19 décembre 2026.

Actions de l'IFT :
- Relancer l'Université de Lomé pour le renouvellement de la convention avant le 15 janvier 2027.
- Préparer le renouvellement de la convention avec le Forum Femmes et IA.

Points de vigilance :
- Trois conventions arrivent à échéance d'ici février 2027.
- Le bilan du Forum Numérique n'a toujours pas été rédigé.`,
  },
  {
    id: "DOC-2026-034",
    title: "Fiche technique — TECH MEET UP « Innover avec l'Intelligence Artificielle »",
    type: "fiche",
    eventId: "EVT-2026-0143",
    communityId: "com-notion-togo",
    date: "2026-12-08",
    rawText: `FICHE TECHNIQUE — TECH MEET UP « Innover avec l'Intelligence Artificielle », 19 décembre 2026

Espaces : scène Jimi Hope (plénière), salle de conférence (ateliers).
Jauge : 400 personnes.
Besoins : 2 vidéoprojecteurs, 6 micros HF, régie son, Wi-Fi renforcé.
Montage : 18 décembre 2026 à partir de 14 h.
Contact technique : technique@institutfrancais-togo.com.`,
  },
  {
    id: "DOC-2026-012",
    title: "Bilan — Festival du Cinéma Togolais 2026",
    type: "bilan",
    eventId: "EVT-2026-0034",
    communityId: "com-cine-club",
    date: "2026-03-30",
    rawText: `BILAN — Festival du Cinéma Togolais, 6e édition (18-22 mars 2026)

1 834 entrées pour un objectif de 1 500. 23 films projetés. Les séances en plein air ont réuni 64 % du public.
Budget engagé : 18 000 000 FCFA.
Points forts : débats avec les réalisateurs, programmation du Ciné-Club de Lomé.
À améliorer : sous-titrage de deux films, billetterie papier lente.`,
  },
];

export const FIXTURE_SYNC_LOGS: SyncLog[] = [
  {
    id: "SYNC-0004",
    direction: "export",
    target: "Festival du Cinéma Togolais — 6e édition",
    status: "simule",
    itemsCount: 1,
    timestamp: "2026-03-30T09:15:00.000Z",
    detail: "Bilan exporté en 24 blocs (démonstration).",
  },
  {
    id: "SYNC-0003",
    direction: "import",
    target: "Base Événements",
    status: "simule",
    itemsCount: 17,
    timestamp: "2026-12-11T17:02:00.000Z",
    detail: "17 fiches lues, aucune modification (démonstration).",
  },
];
