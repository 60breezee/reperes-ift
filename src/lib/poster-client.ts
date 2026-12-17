import { POSTER_FORMAT_ERROR, POSTER_MAX_BYTES, POSTER_MAX_SIDE, POSTER_SIZE_ERROR, PosterError } from "./poster";

/**
 * Préparation d'une affiche dans le navigateur, avant l'envoi : l'image est redessinée à 1 600 px au plus
 * puis réencodée. Elle pèse ainsi quelques centaines de kilo-octets, quelle que soit la photo d'origine,
 * et les métadonnées du fichier (appareil, position) ne quittent pas le poste de l'utilisateur.
 */
export interface PreparedPoster {
  /** Image encodée, sans préfixe « data: ». */
  base64: string;
  /** Adresse locale de l'aperçu : à libérer avec `URL.revokeObjectURL`. */
  previewUrl: string;
  width: number;
  height: number;
}

/** Fichier d'origine le plus lourd que le navigateur accepte de décoder. */
const SOURCE_MAX_BYTES = 40 * 1024 * 1024;

/** Essais successifs : plus grand côté et qualité, jusqu'à passer sous le poids maximal. */
const ATTEMPTS: readonly [side: number, quality: number][] = [
  [POSTER_MAX_SIDE, 0.86],
  [POSTER_MAX_SIDE, 0.74],
  [1280, 0.78],
  [1024, 0.76],
  [800, 0.72],
];

type Decoded = { source: CanvasImageSource; width: number; height: number; release: () => void };

async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      /* format non pris en charge par cette voie : essai par un élément image */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new PosterError(POSTER_FORMAT_ERROR);
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

async function encode(image: Decoded, side: number, quality: number): Promise<{ blob: Blob; width: number; height: number } | null> {
  const scale = Math.min(1, side / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  // Fond blanc : une image à fond transparent ne devient pas noire une fois réencodée.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image.source, 0, 0, width, height);
  let blob = await toBlob(canvas, "image/webp", quality);
  // Certains navigateurs ne savent pas encoder le WebP : ils renvoient alors un autre format.
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", Math.min(0.92, quality + 0.03));
  return blob && (blob.type === "image/webp" || blob.type === "image/jpeg") ? { blob, width, height } : null;
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new PosterError(POSTER_FORMAT_ERROR));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(blob);
  });
}

export async function preparePoster(file: File): Promise<PreparedPoster> {
  if (file.size > SOURCE_MAX_BYTES) throw new PosterError("Affiche : le fichier d'origine est trop lourd (40 Mo au plus).");
  const image = await decode(file);
  try {
    if (!image.width || !image.height) throw new PosterError(POSTER_FORMAT_ERROR);
    for (const [side, quality] of ATTEMPTS) {
      const encoded = await encode(image, side, quality);
      if (!encoded) throw new PosterError(POSTER_FORMAT_ERROR);
      if (encoded.blob.size > POSTER_MAX_BYTES) continue;
      return { base64: await toBase64(encoded.blob), previewUrl: URL.createObjectURL(encoded.blob), width: encoded.width, height: encoded.height };
    }
    throw new PosterError(POSTER_SIZE_ERROR);
  } finally {
    image.release();
  }
}
