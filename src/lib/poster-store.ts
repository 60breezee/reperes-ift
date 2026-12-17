import "server-only";
import { randomUUID } from "node:crypto";
import { inspectPoster, POSTER_FORMAT_ERROR, POSTER_MAX_BASE64, POSTER_SIZE_ERROR, PosterError, type ImageInfo } from "./poster";
import { getFileStore } from "./repository/files";
import type { EventPoster } from "./types";

/** Décode l'image jointe à une requête (base64) et la contrôle. */
export function decodePosterUpload(base64: string): { bytes: Uint8Array; info: ImageInfo } {
  if (base64.length > POSTER_MAX_BASE64) throw new PosterError(POSTER_SIZE_ERROR);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new PosterError(POSTER_FORMAT_ERROR);
  const bytes = new Uint8Array(Buffer.from(base64, "base64"));
  return { bytes, info: inspectPoster(bytes) };
}

/** Ce qu'une requête demande pour l'affiche : rien, un retrait (`poster: null`) ou une nouvelle image (`posterUpload`, en base64). */
export type PosterChange = { kind: "none" } | { kind: "remove" } | { kind: "upload"; data: string };

/**
 * Lit la demande dans le corps brut de la requête. Un objet `poster` fourni par le client n'est jamais
 * repris : seul le serveur associe une fiche à un fichier qu'il vient d'enregistrer.
 */
export function readPosterChange(json: unknown): PosterChange {
  if (!json || typeof json !== "object") return { kind: "none" };
  const body = json as Record<string, unknown>;
  const upload = body.posterUpload;
  if (upload !== undefined && upload !== null && upload !== "") {
    if (typeof upload !== "string") throw new PosterError(POSTER_FORMAT_ERROR);
    return { kind: "upload", data: upload };
  }
  return "poster" in body && body.poster === null ? { kind: "remove" } : { kind: "none" };
}

/** Enregistre une affiche sous un identifiant neuf : son adresse ne change jamais de contenu. */
export async function savePoster(base64: string): Promise<EventPoster> {
  const { bytes, info } = decodePosterUpload(base64);
  const id = `aff-${randomUUID().replaceAll("-", "")}`;
  await (await getFileStore()).put({ id, contentType: info.type, bytes });
  return { id, width: info.width, height: info.height };
}

/** Supprime le fichier d'une affiche. Un échec n'annule pas l'opération en cours : il est seulement consigné. */
export async function removePoster(poster: EventPoster | null | undefined): Promise<void> {
  if (!poster) return;
  try {
    await (await getFileStore()).delete(poster.id);
  } catch (error) {
    console.error("Suppression de l'affiche impossible :", error);
  }
}
