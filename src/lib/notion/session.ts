import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Identifiants Notion saisis dans l'interface : chiffrés (AES-256-GCM) dans un cookie HttpOnly,
 * jamais exposés au JavaScript du navigateur.
 */
export const NOTION_COOKIE = "reperes_notion";
export const NOTION_COOKIE_MAX_AGE = 60 * 60 * 8;

export interface NotionSessionCredentials {
  apiKey: string;
  eventsDatabaseId: string;
  communitiesDatabaseId?: string;
}

const globalForKey = globalThis as unknown as { __reperesSessionKey?: Buffer };

function key(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return createHash("sha256").update(secret).digest();
  // Sans secret configuré, une clé éphémère par processus : la session expire au redémarrage.
  globalForKey.__reperesSessionKey ??= randomBytes(32);
  return globalForKey.__reperesSessionKey;
}

export function sealCredentials(creds: NotionSessionCredentials): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(creds), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function unsealCredentials(value: string | undefined): NotionSessionCredentials | null {
  if (!value) return null;
  try {
    const [iv, tag, data] = value.split(".").map((p) => Buffer.from(p, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    const json = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(json) as NotionSessionCredentials;
    return parsed.apiKey && parsed.eventsDatabaseId ? parsed : null;
  } catch {
    return null;
  }
}
