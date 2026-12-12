"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass } from "./ui";

export function NotionConnectForm({ connected, source }: { connected: boolean; source: "env" | "session" | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  async function connect(form: FormData) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/notion/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: form.get("apiKey"),
          eventsDatabaseId: form.get("eventsDatabaseId"),
          communitiesDatabaseId: form.get("communitiesDatabaseId") || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMessage({ tone: "ok", text: `Connecté à « ${data.connection.dataSourceTitle} ».` });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Connexion impossible." });
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    await fetch("/api/notion/connect", { method: "DELETE" });
    setBusy(false);
    router.refresh();
  }

  if (connected && source === "session") {
    return (
      <div className="px-5 py-4">
        <button type="button" onClick={disconnect} disabled={busy} className={buttonClass.secondary}>
          Déconnecter Notion
        </button>
      </div>
    );
  }
  if (connected) {
    return <p className="px-5 py-4 text-fg-2">Connexion configurée sur le serveur (variables d&apos;environnement).</p>;
  }

  return (
    <form action={connect} className="flex flex-col gap-3 px-5 py-4">
      <ol className="list-decimal pl-5 text-[13px] text-fg-2">
        <li>Créez une intégration interne sur notion.so/profile/integrations et copiez sa clé.</li>
        <li>Partagez la base Événements avec l&apos;intégration (menu « Connexions »).</li>
        <li>Collez la clé et le lien de la base ci-dessous.</li>
      </ol>
      <label className="flex flex-col gap-1 text-[13px] text-fg-2">
        Clé d&apos;intégration
        <input name="apiKey" type="password" required autoComplete="off" className={buttonClass.field} placeholder="ntn_…" />
      </label>
      <label className="flex flex-col gap-1 text-[13px] text-fg-2">
        Base Événements (lien ou identifiant)
        <input name="eventsDatabaseId" required className={buttonClass.field} />
      </label>
      <label className="flex flex-col gap-1 text-[13px] text-fg-2">
        Base Communautés (facultatif)
        <input name="communitiesDatabaseId" className={buttonClass.field} />
      </label>
      <p className="text-xs text-muted">La clé est chiffrée dans un cookie sécurisé, inaccessible au navigateur, et expire après 8 heures.</p>
      <div>
        <button type="submit" disabled={busy} className={buttonClass.primary}>
          {busy ? "Vérification…" : "Connecter Notion"}
        </button>
      </div>
      {message ? <p role="status" className={message.tone === "ok" ? "text-ok" : "text-err"}>{message.text}</p> : null}
    </form>
  );
}

export function NotionSyncButtons() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  async function run(kind: "import" | "reset") {
    setBusy(kind);
    setMessage(null);
    try {
      const res = await fetch(kind === "import" ? "/api/notion/import" : "/api/demo/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMessage({ tone: "ok", text: kind === "import" ? data.log.detail : "Jeu de démonstration restauré." });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Opération impossible." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3 px-5 py-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => run("import")} disabled={busy !== null} className={buttonClass.primary}>
          {busy === "import" ? "Synchronisation…" : "Importer depuis Notion"}
        </button>
        <button type="button" onClick={() => run("reset")} disabled={busy !== null} className={buttonClass.secondary}>
          Restaurer les données de démonstration
        </button>
      </div>
      {message ? <p role="status" className={message.tone === "ok" ? "text-ok" : "text-err"}>{message.text}</p> : null}
    </div>
  );
}
