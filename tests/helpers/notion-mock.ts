import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Faux serveur de l'API Notion (sous-ensemble utilisé par Repères), pour les essais locaux :
 * aucune donnée n'est jamais envoyée au vrai Notion. Brancher avec NOTION_API_BASE_URL.
 */
type Page = { id: string; properties: Record<string, unknown>; children: unknown[]; archived: boolean };

export const MOCK_DATABASE_ID = "11111111-2222-3333-4444-555555555555";
export const MOCK_DATA_SOURCE_ID = "66666666-7777-8888-9999-000000000000";

export const MOCK_SCHEMA = {
  Nom: { id: "title", type: "title" },
  Date: { id: "d", type: "date" },
  Catégorie: { id: "c", type: "select", select: { options: [{ name: "Numérique" }] } },
  Statut: { id: "s", type: "select", select: { options: [{ name: "Confirmé" }] } },
  Espace: { id: "e", type: "rich_text" },
  Participants: { id: "p", type: "number" },
  "ID Repères": { id: "r", type: "rich_text" },
  Résumé: { id: "su", type: "rich_text" },
};

export interface NotionMock {
  url: string;
  pages: Map<string, Page>;
  calls: { method: string; path: string }[];
  /** Ajoute une page créée « à la main » dans Notion. */
  addPage(properties: Record<string, unknown>): string;
  close(): Promise<void>;
}

function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => resolve(raw ? JSON.parse(raw) : {}));
  });
}

const plain = (v: unknown): string => {
  const p = v as { rich_text?: { text?: { content: string }; plain_text?: string }[]; title?: { text?: { content: string }; plain_text?: string }[] };
  return (p?.rich_text ?? p?.title ?? []).map((t) => t.plain_text ?? t.text?.content ?? "").join("");
};

/** Ajoute plain_text et type aux propriétés, comme le fait la vraie API en lecture. */
function asRead(properties: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(properties)) {
    const schema = (MOCK_SCHEMA as Record<string, { type: string }>)[name];
    const v = value as Record<string, unknown>;
    const type = schema?.type ?? Object.keys(v)[0];
    if (type === "title" || type === "rich_text") {
      const list = (v[type] as { text?: { content: string } }[]) ?? [];
      out[name] = { type, [type]: list.map((t) => ({ plain_text: t.text?.content ?? "" })) };
    } else {
      out[name] = { type, ...v };
    }
  }
  return out;
}

export async function startNotionMock(): Promise<NotionMock> {
  const pages = new Map<string, Page>();
  const calls: { method: string; path: string }[] = [];
  let seq = 0;
  const newId = () => `aaaaaaaa-bbbb-cccc-dddd-${String(++seq).padStart(12, "0")}`;

  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://mock");
    const path = url.pathname.replace(/^\/v1/, "");
    const method = req.method ?? "GET";
    calls.push({ method, path });
    const send = (status: number, data: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    const notFound = () => send(404, { object: "error", status: 404, code: "object_not_found", message: "Introuvable." });
    let m: RegExpMatchArray | null;

    if (method === "GET" && path === "/users/me") return send(200, { object: "user", name: "Repères (essai)", bot: { workspace_name: "Espace d'essai" } });
    if (method === "GET" && (m = path.match(/^\/databases\/([^/]+)$/))) {
      return m[1] === MOCK_DATABASE_ID ? send(200, { object: "database", id: MOCK_DATABASE_ID, data_sources: [{ id: MOCK_DATA_SOURCE_ID, name: "Événements" }] }) : notFound();
    }
    if (method === "GET" && (m = path.match(/^\/data_sources\/([^/]+)$/))) {
      return m[1] === MOCK_DATA_SOURCE_ID ? send(200, { object: "data_source", id: MOCK_DATA_SOURCE_ID, properties: MOCK_SCHEMA, title: [{ plain_text: "Événements (essai)" }] }) : notFound();
    }
    if (method === "POST" && (m = path.match(/^\/data_sources\/([^/]+)\/query$/))) {
      const b = await body(req);
      const filter = b.filter as { property: string; rich_text?: { equals: string } } | undefined;
      let list = [...pages.values()].filter((p) => !p.archived);
      if (filter?.rich_text?.equals !== undefined) list = list.filter((p) => plain(p.properties[filter.property]) === filter.rich_text!.equals);
      return send(200, { object: "list", results: list.map((p) => ({ object: "page", id: p.id, archived: false, properties: asRead(p.properties) })), has_more: false, next_cursor: null });
    }
    if (method === "POST" && path === "/pages") {
      const b = await body(req);
      const id = newId();
      pages.set(id, { id, properties: (b.properties as Record<string, unknown>) ?? {}, children: (b.children as unknown[]) ?? [], archived: false });
      return send(200, { object: "page", id, url: `https://notion.so/essai/${id.replace(/-/g, "")}` });
    }
    if (method === "PATCH" && (m = path.match(/^\/pages\/([^/]+)$/))) {
      const page = pages.get(m[1]);
      if (!page || page.archived) return notFound();
      const b = await body(req);
      page.properties = { ...page.properties, ...((b.properties as Record<string, unknown>) ?? {}) };
      return send(200, { object: "page", id: page.id, url: `https://notion.so/essai/${page.id.replace(/-/g, "")}` });
    }
    if ((m = path.match(/^\/blocks\/([^/]+)\/children$/))) {
      const page = pages.get(m[1]);
      if (!page) return notFound();
      if (method === "GET") return send(200, { object: "list", results: page.children.map((_, i) => ({ object: "block", id: `${page.id}-b${i}` })), has_more: false, next_cursor: null });
      if (method === "PATCH") {
        const b = await body(req);
        page.children.push(...((b.children as unknown[]) ?? []));
        return send(200, { object: "list", results: [] });
      }
    }
    if (method === "DELETE" && (m = path.match(/^\/blocks\/(.+)-b(\d+)$/))) {
      const page = pages.get(m[1]);
      if (page) page.children.pop();
      return send(200, { object: "block", id: m[0] });
    }
    return send(400, { object: "error", status: 400, code: "validation_error", message: `Route non simulée : ${method} ${path}` });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    pages,
    calls,
    addPage(properties) {
      const id = newId();
      pages.set(id, { id, properties, children: [], archived: false });
      return id;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
