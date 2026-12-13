/**
 * Visuels de survol des cartes « Communautés ».
 *
 * « officiel »  : image publiée par la communauté elle-même (site, page d'événement, chapitre officiel) ;
 * « libre »     : photographie libre de droits (licence Pexels ou domaine public CC0) choisie pour son thème ;
 * « institut »  : photographie de l'Institut Français du Togo déjà utilisée sur la plateforme.
 *
 * Aucun logo n'est recréé ni modifié : les fichiers de public/images/communautes/ sont des recadrages
 * redimensionnés (800 px, webp) des sources ci-dessous. Une communauté sans entrée n'affiche aucun visuel.
 */
export interface CommunityVisual {
  src: string;
  width: number;
  height: number;
  kind: "officiel" | "libre" | "institut";
  /** Adresse de la source (page ou fichier d'origine). */
  source: string;
  credit: string;
}

export const COMMUNITY_VISUALS: Record<string, CommunityVisual> = {
  "les-pros-de-la-tech": {
    src: "/images/communautes/les-pros-de-la-tech.webp",
    width: 768,
    height: 512,
    kind: "officiel",
    source: "https://www.lesprosdelatech.com/landing/laptop-girl.png",
    credit: "Illustration du site officiel Les Pros de la Tech",
  },
  "notion-togo": {
    src: "/images/communautes/notion-togo.webp",
    width: 700,
    height: 410,
    kind: "officiel",
    source: "https://luma.com/e8dby31v",
    credit: "Visuel « Notion Brief » publié par Notion Togo (recadrage de l'illustration)",
  },
  "friends-of-figma-lome": {
    src: "/images/communautes/friends-of-figma-lome.webp",
    width: 800,
    height: 533,
    kind: "officiel",
    source: "https://friends.figma.com/lome-togo/",
    credit: "Bannière officielle du chapitre Friends of Figma Lomé",
  },
  "association-des-jeunes-nocodeurs": {
    src: "/images/communautes/association-des-jeunes-nocodeurs.webp",
    width: 800,
    height: 533,
    kind: "libre",
    source: "https://www.pexels.com/photo/focused-students-in-it-workshop-in-accra-33920044/",
    credit: "Photo Zeal Creative Studios, licence Pexels : atelier informatique",
  },
  "forum-femmes-et-ia": {
    src: "/images/communautes/forum-femmes-et-ia.webp",
    width: 800,
    height: 533,
    kind: "libre",
    source: "https://www.pexels.com/photo/women-working-in-front-of-laptops-7689637/",
    credit: "Photo Jep Gambardella, licence Pexels : femmes devant leurs ordinateurs",
  },
  "togo-creatif": {
    src: "/images/photos/fresque.webp",
    width: 800,
    height: 600,
    kind: "institut",
    source: "https://institutfrancais-togo.com/",
    credit: "Fresque des jardins de l'Institut Français du Togo",
  },
  "universite-de-lome": {
    src: "/images/communautes/universite-de-lome.webp",
    width: 800,
    height: 600,
    kind: "libre",
    source: "https://commons.wikimedia.org/wiki/File:P%C3%B4le_universitaire_d%27innovation_et_de_technologie_de_l%27UL.jpg",
    credit: "Photo L'embellie, Wikimedia Commons (CC0) : pôle universitaire de l'Université de Lomé",
  },
};
