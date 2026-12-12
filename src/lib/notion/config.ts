import "server-only";
import { cookies } from "next/headers";
import { NOTION_COOKIE, unsealCredentials } from "./session";

export interface NotionConfig {
  apiKey: string;
  eventsDatabaseId: string;
  communitiesDatabaseId?: string;
  /** "env" : variables du serveur ; "session" : connexion saisie dans l'interface. */
  source: "env" | "session";
}

/** Configuration active : la connexion de session a priorité sur les variables du serveur. */
export async function getNotionConfig(): Promise<NotionConfig | null> {
  const store = await cookies();
  const session = unsealCredentials(store.get(NOTION_COOKIE)?.value);
  if (session) return { ...session, source: "session" };

  const apiKey = process.env.NOTION_API_KEY;
  const eventsDatabaseId = process.env.NOTION_EVENTS_DATA_SOURCE_ID || process.env.NOTION_EVENTS_DB_ID;
  if (apiKey && eventsDatabaseId) {
    return {
      apiKey,
      eventsDatabaseId,
      communitiesDatabaseId: process.env.NOTION_COMMUNITIES_DB_ID || undefined,
      source: "env",
    };
  }
  return null;
}
