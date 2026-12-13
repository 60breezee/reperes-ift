import type { EventCategory, IftSpace } from "./types";

/**
 * Identité visuelle de la plateforme — point unique de remplacement.
 *
 * - logo officiel : public/images/brand/ (`BRAND.logo`) ;
 * - couleurs : bloc « Jetons de couleur » en tête de src/app/globals.css (bleu officiel #3558A2) ;
 * - photographies et affiches : public/images/ (`PHOTOS`, `POSTERS`, `VENUES`).
 */
export const BRAND = {
  name: "Repères",
  subtitle: "Institut Français du Togo",
  tagline: "Portail des communautés de l'Institut Français du Togo.",
  shortName: "IFT",
  institution: "Institut Français du Togo",
  institutionUrl: "https://institutfrancais-togo.com/",
  /** Logo officiel IFT (charte 2022). À utiliser tel quel, sur fond clair, hauteur ≥ 60 px. */
  /** Logo recadré (fond transparent) pour l'en-tête de 64 px. */
  logoCompact: { src: "/images/brand/ift-logo.png", alt: "Logo de l'Institut Français du Togo", width: 485, height: 286 },
  logo: { src: "/images/brand/ift-logo-togo.jpg", alt: "Logo de l'Institut Français du Togo", width: 666, height: 446 },
  /** Bleu officiel du réseau Institut français (charte 2022), repris dans globals.css. */
  blue: "#3558A2",
  memoryName: "Mémoire IA",
  heroEyebrow: "Programmation de l'IFT · Lomé",
  footerNote: "Institut Français du Togo",
  photoCredit: "Photographies et affiches © Institut Français du Togo",
} as const;

/** Coordonnées officielles de l'IFT. */
export const CONTACT = {
  address: "Avenue de Gaulle, face au Consulat de France, Quartier Administratif, Lomé",
  phone: "+228 22 53 58 00",
  phoneHref: "tel:+22822535800",
  email: "accueil@institutfrancais-togo.com",
  bookingEmail: "technique@institutfrancais-togo.com",
} as const;

export interface Photo {
  src: string;
  alt: string;
  credit: string;
}

const IFT = "© Institut Français du Togo";

/** Banque d'images : photographies officielles de l'IFT. */
export const PHOTOS = {
  scene: { src: "/images/venues/scene-jimi-hope.webp", alt: "La scène Jimi Hope de l'Institut Français du Togo", credit: IFT },
  sceneLarge: { src: "/images/photos/scene-vue-large.webp", alt: "Vue large de la scène Jimi Hope et de son parvis", credit: IFT },
  mediatheque: { src: "/images/venues/mediatheque.webp", alt: "Intérieur de la médiathèque de l'IFT, rayonnages et espace de lecture", credit: IFT },
  mediathequeJeunesse: { src: "/images/photos/mediatheque-jeunesse.webp", alt: "L'espace jeunesse de la médiathèque de l'IFT", credit: IFT },
  jardins: { src: "/images/venues/jardins.webp", alt: "Les jardins de l'Institut Français du Togo et le bâtiment principal", credit: IFT },
  petiteSalle: { src: "/images/venues/petite-salle.webp", alt: "La petite salle de cours de l'IFT, tables et chaises face au tableau", credit: IFT },
  facade: { src: "/images/photos/facade.webp", alt: "La devanture de l'Institut Français du Togo et ses bornes peintes", credit: IFT },
  fresque: { src: "/images/photos/fresque.webp", alt: "La fresque et le logo Institut français dans les jardins de l'IFT", credit: IFT },
} satisfies Record<string, Photo>;

/** Affiches officielles, par identifiant d'URL d'événement. */
export const POSTERS: Record<string, Photo> = {
  "rencontre-litteraire-avec-deotanta-daona": { src: "/images/affiches/deotanta-daona.webp", alt: "Affiche de la rencontre littéraire avec DEOTANTA Daona", credit: IFT },
  "festival-instant-togo-assia-brass-band": { src: "/images/affiches/assia-brass-band.webp", alt: "Affiche du concert d'Assia Brass Band, Festival INSTANT Togo", credit: IFT },
  "festival-instant-togo-racines-de-vies": { src: "/images/affiches/racines-de-vies.webp", alt: "Affiche du spectacle de danse Racines de vies, Festival INSTANT Togo", credit: IFT },
  "festival-instant-togo-la-noyee": { src: "/images/affiches/la-noyee.webp", alt: "Affiche de la pièce La Noyée, Festival INSTANT Togo", credit: IFT },
  "festival-instant-togo-circus-baobab": { src: "/images/affiches/circus-baobab.webp", alt: "Affiche du spectacle Circus Baobab, Festival INSTANT Togo", credit: IFT },
  "alumni-et-cadets": { src: "/images/affiches/alumni-cadets.webp", alt: "Affiche de la rencontre Alumni & Cadets", credit: IFT },
  "tech-meet-up-innover-avec-l-intelligence-artificielle": { src: "/images/affiches/tech-meet-up.webp", alt: "Participants d'un Tech Meet-Up à l'Institut Français du Togo", credit: IFT },
  intouchables: { src: "/images/affiches/intouchables.webp", alt: "Affiche du film Intouchables", credit: IFT },
};

export interface Venue extends Photo {
  space: IftSpace;
  name: string;
}

/** Les espaces officiels de l'IFT. Ceux sans photographie officielle sont présentés sans visuel. */
export const VENUES: (Omit<Venue, keyof Photo> & Partial<Photo>)[] = [
  { space: "scene-jimi-hope", name: "Scène Jimi Hope", ...PHOTOS.scene },
  { space: "jardins", name: "Jardins de l'IFT", ...PHOTOS.jardins },
  { space: "mediatheque", name: "Médiathèque", ...PHOTOS.mediatheque },
  { space: "salle-conference", name: "Salle de conférence" },
  { space: "salle-bleue", name: "Salle bleue" },
  { space: "petite-salle", name: "Petite salle", ...PHOTOS.petiteSalle },
];

const BY_SPACE: Record<IftSpace, Photo> = {
  ift: PHOTOS.facade,
  "scene-jimi-hope": PHOTOS.scene,
  mediatheque: PHOTOS.mediatheque,
  jardins: PHOTOS.jardins,
  "salle-conference": PHOTOS.facade,
  "salle-bleue": PHOTOS.facade,
  "petite-salle": PHOTOS.petiteSalle,
  "magic-mirrors": PHOTOS.fresque,
  "hors-les-murs": PHOTOS.fresque,
};

const BY_CATEGORY: Partial<Record<EventCategory, Photo>> = {
  education: PHOTOS.mediathequeJeunesse,
};

/** Image d'une fiche : l'affiche officielle si elle existe, sinon une photographie du lieu de l'IFT. */
export function eventImage(slug: string, category: EventCategory, space: IftSpace): Photo {
  return POSTERS[slug] ?? BY_CATEGORY[category] ?? BY_SPACE[space];
}
