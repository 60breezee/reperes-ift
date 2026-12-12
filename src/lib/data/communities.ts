import type { Community } from "../types";

/** Organisations partenaires citées publiquement par l'IFT. Aucun effectif, référent ni convention n'est renseigné. */
const org = (c: Pick<Community, "id" | "slug" | "name" | "domain" | "description">): Community => ({
  ...c,
  eventsCount: 0,
  notionPageId: null,
});

export const SEED_COMMUNITIES: Community[] = [
  org({
    id: "com-lpt",
    slug: "les-pros-de-la-tech",
    name: "Les Pros de la Tech",
    domain: "Numérique",
    description: "Communauté tech de Lomé fondée en 2024. Organise le Tech Meetup #6 du 19 décembre à l'Institut Français du Togo.",
  }),
  org({
    id: "com-notion-togo",
    slug: "notion-togo",
    name: "Notion Togo",
    domain: "Numérique",
    description: "Communauté Notion de Lomé, fondée en 2023. Co-organise le Notion Fest × Tech Meetup du 19 décembre à l'Institut Français du Togo.",
  }),
  org({
    id: "com-nocodeurs",
    slug: "association-des-jeunes-nocodeurs",
    name: "Association des Jeunes NoCodeurs",
    domain: "Numérique",
    description: "Association à l'initiative d'ateliers d'initiation au numérique à l'IFT : Design for Kids et IA générative.",
  }),
  org({
    id: "com-figma-lome",
    slug: "friends-of-figma-lome",
    name: "Friends of Figma Lomé",
    domain: "Design",
    description: "Communauté du design de Lomé, co-initiatrice de l'atelier Design for Kids à l'IFT.",
  }),
  org({
    id: "com-forum-femmes-ia",
    slug: "forum-femmes-et-ia",
    name: "Forum Femmes et IA",
    domain: "Numérique",
    description: "L'IFT s'associe à la 2e édition du Forum Femmes et Intelligence Artificielle.",
  }),
  org({
    id: "com-togo-creatif",
    slug: "togo-creatif",
    name: "Togo Créatif",
    domain: "Culture",
    description: "Partenaire du Festival INSTANT Togo, organisé par l'IFT.",
  }),
  org({
    id: "com-universite-lome",
    slug: "universite-de-lome",
    name: "Université de Lomé",
    domain: "Enseignement supérieur",
    description: "La scène Bella Bellow de l'Université de Lomé accueille des spectacles du Festival INSTANT Togo.",
  }),
];
