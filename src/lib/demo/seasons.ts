/**
 * Frise des saisons de l'IFT — Données d'illustration.
 * Volumes indicatifs (l'IFT annonce près de 200 activités par an) ; temps forts génériques.
 */
export interface Season {
  year: number;
  events: number;
  highlight: string;
  detail: string;
}

export const SEASONS: Season[] = [
  { year: 2019, events: 182, highlight: "Premières archives numérisées", detail: "Affiches et programmes rassemblés" },
  { year: 2020, events: 96, highlight: "Saison à distance", detail: "Rencontres et lectures en ligne" },
  { year: 2021, events: 141, highlight: "Retour du public", detail: "Réouverture des salles" },
  { year: 2022, events: 168, highlight: "Cycle Ciné-Club", detail: "Projections-débats mensuelles" },
  { year: 2023, events: 187, highlight: "Programme jeunesse", detail: "Ateliers à la médiathèque" },
  { year: 2024, events: 194, highlight: "Jardins en plein air", detail: "Projections et concerts" },
  { year: 2025, events: 201, highlight: "Communautés tech", detail: "Ateliers numériques réguliers" },
  { year: 2026, events: 206, highlight: "Hackathon IFT", detail: "Tech Meet Up et intelligence artificielle" },
];
