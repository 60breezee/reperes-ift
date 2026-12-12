import type { EventCategory, IftSpace } from "./types";

/**
 * Identité visuelle de la plateforme — point unique de remplacement.
 *
 * - logo officiel : public/images/brand/ (`BRAND.logo`) ;
 * - couleurs : bloc « Jetons de couleur » en tête de src/app/globals.css (bleu officiel #3558A2) ;
 * - photographies : public/images/venues/ et public/images/photos/ (`VENUES`, `PHOTOS`).
 */
export const BRAND = {
  name: "Repères",
  subtitle: "Institut Français du Togo",
  tagline: "La mémoire des événements de l'IFT.",
  shortName: "IFT",
  institution: "Institut Français du Togo",
  institutionUrl: "https://institutfrancais-togo.com/",
  /** Logo officiel IFT (charte 2022). À utiliser tel quel, sur fond clair, hauteur ≥ 60 px. */
  logo: { src: "/images/brand/ift-logo-togo.jpg", alt: "Institut français — Togo", width: 666, height: 446 },
  /** Bleu officiel du réseau Institut français (charte 2022), repris dans globals.css. */
  blue: "#3558A2",
  memoryName: "Mémoire IA",
  heroEyebrow: "Collection vivante · 2019 — 2026",
  footerNote: "Hackathon Les Pros de la Tech × Notion Fest",
  photoCredit: "Photographies © Institut français du Togo",
  illustrationNote: "Données d'illustration",
} as const;

export interface Photo {
  src: string;
  alt: string;
  credit: string;
  /** Visuel d'illustration (pas une photographie de l'IFT). */
  illustration?: boolean;
}

const IFT = "© Institut français du Togo";

/** Banque d'images : photographies officielles de l'IFT, plus un visuel d'illustration pour l'auditorium. */
export const PHOTOS = {
  auditorium: { src: "/images/venues/auditorium-illustration.webp", alt: "Visuel d'illustration d'un auditorium, rangées de fauteuils face à la scène", credit: "Visuel d'illustration — aucune photographie officielle de l'auditorium", illustration: true },
  scene: { src: "/images/venues/scene-jimi-hope.webp", alt: "La scène Jimi Hope de l'Institut français du Togo", credit: IFT },
  sceneLarge: { src: "/images/photos/scene-vue-large.webp", alt: "Vue large de la scène Jimi Hope et de son parvis", credit: IFT },
  mediatheque: { src: "/images/venues/mediatheque.webp", alt: "Intérieur de la médiathèque de l'IFT, rayonnages et espace de lecture", credit: IFT },
  mediathequeJeunesse: { src: "/images/photos/mediatheque-jeunesse.webp", alt: "L'espace jeunesse de la médiathèque de l'IFT", credit: IFT },
  jardins: { src: "/images/venues/jardins.webp", alt: "Les jardins de l'Institut français du Togo et le bâtiment principal", credit: IFT },
  facade: { src: "/images/photos/facade.webp", alt: "La devanture de l'Institut français du Togo et ses bornes peintes", credit: IFT },
  fresque: { src: "/images/photos/fresque.webp", alt: "La fresque et le logo Institut français dans les jardins de l'IFT", credit: IFT },
  techMeetUp: { src: "/images/photos/tech-meet-up.webp", alt: "Participants d'un Tech Meet-Up à l'Institut français du Togo", credit: IFT },
} satisfies Record<string, Photo>;

export interface Venue extends Photo {
  space: IftSpace;
  name: string;
  /** Programmation typique, affichée sous le carrousel. */
  programme: string;
}

/** Les quatre lieux du carrousel d'accueil, dans l'ordre 01 → 04 (photographies officielles en premier). */
export const VENUES: Venue[] = [
  { space: "scene-jimi-hope", name: "Scène Jimi Hope", programme: "Concerts, spectacles, grandes soirées.", ...PHOTOS.scene },
  { space: "mediatheque", name: "Médiathèque", programme: "Lectures, ateliers, expositions.", ...PHOTOS.mediatheque },
  { space: "jardins", name: "Jardins de l'IFT", programme: "Plein air, festivals, projections.", ...PHOTOS.jardins },
  { space: "auditorium", name: "Auditorium", programme: "Cinéma, débats, théâtre.", ...PHOTOS.auditorium },
];

const BY_SPACE: Record<IftSpace, Photo> = {
  auditorium: PHOTOS.auditorium,
  "scene-jimi-hope": PHOTOS.scene,
  mediatheque: PHOTOS.mediatheque,
  jardins: PHOTOS.jardins,
  "salle-conference": PHOTOS.facade,
  "salle-cours": PHOTOS.mediathequeJeunesse,
  "hors-les-murs": PHOTOS.fresque,
};

const BY_CATEGORY: Partial<Record<EventCategory, Photo>> = {
  numerique: PHOTOS.techMeetUp,
  entrepreneuriat: PHOTOS.techMeetUp,
  education: PHOTOS.mediathequeJeunesse,
};

/** Image d'une fiche : d'abord selon le pôle (numérique, jeunesse), sinon selon le lieu. */
export function eventImage(category: EventCategory, space: IftSpace): Photo {
  if (space === "auditorium") return PHOTOS.auditorium;
  return BY_CATEGORY[category] ?? BY_SPACE[space];
}
