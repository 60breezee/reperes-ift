/**
 * Affiche d'un événement : image envoyée depuis le formulaire, conservée par le portail et servie
 * à l'adresse publique /affiches/{identifiant}. Ce module ne dépend ni du serveur ni du navigateur.
 */

/** Poids maximal de l'image enregistrée, après réduction par le navigateur. */
export const POSTER_MAX_BYTES = 1_500_000;
/** Plus grand côté de l'image enregistrée, en pixels : le formulaire réduit les images plus grandes. */
export const POSTER_MAX_SIDE = 1600;
/** Plus grand côté accepté par le serveur. */
export const POSTER_MAX_DIMENSION = 4000;
/** Longueur maximale de l'image encodée en base64 dans la requête. */
export const POSTER_MAX_BASE64 = Math.ceil(POSTER_MAX_BYTES / 3) * 4;

export const POSTER_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type PosterType = (typeof POSTER_TYPES)[number];

export const POSTER_ID_PATTERN = /^aff-[a-f0-9]{32}$/;

export const posterUrl = (id: string) => `/affiches/${id}`;

export const posterAlt = (title: string) => `Affiche de l'événement ${title}`;

export interface ImageInfo {
  type: PosterType;
  width: number;
  height: number;
}

/** Erreur de validation d'une affiche : son message est rédigé pour l'utilisateur. */
export class PosterError extends Error {}

const ascii = (bytes: Uint8Array, start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));
const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;

function pngInfo(b: Uint8Array): ImageInfo | null {
  if (b.length < 24 || ascii(b, 12, 4) !== "IHDR") return null;
  return { type: "image/png", width: u32be(b, 16), height: u32be(b, 20) };
}

function jpegInfo(b: Uint8Array): ImageInfo | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    // Octets de remplissage et marqueurs sans longueur.
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      i += 2;
      continue;
    }
    const length = u16be(b, i + 2);
    if (length < 2) return null;
    // Marqueurs de début d'image (SOF), hors tables de Huffman (C4), JPG (C8) et conditionnement arithmétique (CC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { type: "image/jpeg", height: u16be(b, i + 5), width: u16be(b, i + 7) };
    }
    i += 2 + length;
  }
  return null;
}

function webpInfo(b: Uint8Array): ImageInfo | null {
  if (b.length < 30) return null;
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8X") return { type: "image/webp", width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  if (chunk === "VP8 ") {
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { type: "image/webp", width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
    return { type: "image/webp", width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

/** Format et dimensions lus dans l'en-tête du fichier, ou null si ce n'est ni un JPEG, ni un PNG, ni un WebP. */
export function readImageInfo(bytes: Uint8Array): ImageInfo | null {
  let info: ImageInfo | null = null;
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(bytes, 1, 3) === "PNG") info = pngInfo(bytes);
  else if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) info = jpegInfo(bytes);
  else if (bytes.length >= 16 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") info = webpInfo(bytes);
  return info && info.width > 0 && info.height > 0 ? info : null;
}

export const POSTER_FORMAT_ERROR = "Affiche : l'image doit être au format JPG, PNG ou WebP.";
export const POSTER_SIZE_ERROR = "Affiche : l'image est trop lourde (1,5 Mo au plus après réduction).";
export const POSTER_DIMENSION_ERROR = `Affiche : l'image est trop grande (${POSTER_MAX_DIMENSION} pixels de côté au plus).`;

/** Contrôle le contenu d'une affiche : format reconnu à ses premiers octets, poids et dimensions bornés. */
export function inspectPoster(bytes: Uint8Array): ImageInfo {
  if (bytes.length > POSTER_MAX_BYTES) throw new PosterError(POSTER_SIZE_ERROR);
  const info = readImageInfo(bytes);
  if (!info) throw new PosterError(POSTER_FORMAT_ERROR);
  if (info.width > POSTER_MAX_DIMENSION || info.height > POSTER_MAX_DIMENSION) throw new PosterError(POSTER_DIMENSION_ERROR);
  return info;
}