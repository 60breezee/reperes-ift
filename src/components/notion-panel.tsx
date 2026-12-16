"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { formatDateRange } from "@/lib/dates";
import { apiFetch } from "@/lib/client-api";
import type { Tone } from "@/lib/labels";
import type { ImportPreview, ImportState } from "@/lib/notion/sync";
import { plural, summarizeImport } from "@/lib/notion/summary";
import { AdminGate, notifyLoginRequired } from "./admin";
import { buttonClass, Status } from "./ui";

export function NotionConnectForm({ connected, source }: { connected: boolean; source: "env" | "session" | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  async function connect(form: FormData) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await apiFetch("/api/notion/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: form.get("apiKey"),
          eventsDatabaseId: form.get("eventsDatabaseId"),
          communitiesDatabaseId: form.get("communitiesDatabaseId") || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) notifyLoginRequired();
      if (!res.ok) throw new Error(data.error ?? "Action réservée à l'administrateur.");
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
    const res = await apiFetch("/api/notion/connect", { method: "DELETE" });
    if (res.status === 401) notifyLoginRequired();
    setBusy(false);
    router.refresh();
  }

  if (connected && source === "session") {
    return (
      <div className="py-4">
        <button type="button" onClick={disconnect} disabled={busy} className={buttonClass.secondary}>
          Déconnecter Notion
        </button>
      </div>
    );
  }
  if (connected) {
    return <p className="py-4 text-ink-2">Notion est connecté pour toute l&apos;équipe : aucune action n&apos;est nécessaire.</p>;
  }

  return (
    <form action={connect} className="flex flex-col gap-3 py-4">
      <ol className="list-decimal pl-5 text-[13px] text-ink-2">
        <li>Sur notion.so/profile/integrations, créez une connexion « interne » et copiez sa clé secrète.</li>
        <li>Ouvrez la base Événements, menu « … » puis « Connexions », et ajoutez cette connexion.</li>
        <li>Collez la clé et le lien de la base ci-dessous.</li>
      </ol>
      <label className="flex flex-col gap-1 text-[13px] text-ink-2">
        Clé secrète de la connexion
        <input name="apiKey" type="password" required autoComplete="off" className={buttonClass.field} placeholder="ntn_…" />
      </label>
      <label className="flex flex-col gap-1 text-[13px] text-ink-2">
        Base Événements (lien ou identifiant)
        <input name="eventsDatabaseId" required className={buttonClass.field} />
      </label>
      <label className="flex flex-col gap-1 text-[13px] text-ink-2">
        Base Communautés (facultatif)
        <input name="communitiesDatabaseId" className={buttonClass.field} />
      </label>
      <p className="text-xs text-stone">La clé est chiffrée dans un cookie sécurisé, inaccessible au navigateur, et expire après 8 heures.</p>
      <div>
        <AdminGate>
          <button type="submit" disabled={busy} className={buttonClass.primary}>
            {busy ? "Vérification…" : "Connecter Notion"}
          </button>
        </AdminGate>
      </div>
      {message ? <p role="status" className={message.tone === "ok" ? "text-ok" : "text-err"}>{message.text}</p> : null}
    </form>
  );
}

const STATE_LABEL: Record<ImportState, { label: string; tone: Tone }> = {
  nouveau: { label: "Nouvelle", tone: "info" },
  "a-mettre-a-jour": { label: "À mettre à jour", tone: "warn" },
  "a-jour": { label: "À jour", tone: "ok" },
  "sans-date": { label: "Sans date", tone: "neutral" },
  doublon: { label: "Doublon", tone: "neutral" },
};

/** Fiches de la base Notion, leur situation par rapport à Repères, et l'import en un clic. */
export function NotionImportPanel({ preview }: { preview: ImportPreview }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const { counts, records } = preview;
  const pending = counts.nouveau + counts["a-mettre-a-jour"];

  async function run() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await apiFetch("/api/notion/import", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) notifyLoginRequired();
      if (!res.ok) throw new Error(data.error ?? "Action réservée à l'administrateur.");
      setMessage({ tone: "ok", text: summarizeImport(data) });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Import impossible. Réessayez dans un instant." });
    } finally {
      setBusy(false);
    }
  }

  if (!records.length) {
    return (
      <div className="flex flex-col gap-3 rounded-[2px] border border-line bg-white p-6">
        <p className="text-[16px] font-semibold text-ink">La base « {preview.dataSourceTitle} » ne contient encore aucune fiche.</p>
        <p className="text-[14px] leading-[22px] text-ink-2">
          Ajoutez des événements dans Notion, puis actualisez cette page : ils apparaîtront ici et pourront être importés dans Repères. Pour envoyer une fiche de Repères vers Notion, ouvrez-la et utilisez « Exporter vers Notion ».
        </p>
        <div>
          <button type="button" onClick={() => router.refresh()} className={buttonClass.secondary}>
            <RefreshCw aria-hidden className="size-4" strokeWidth={1.6} /> Actualiser
          </button>
        </div>
      </div>
    );
  }

  const stats = [
    { label: "Nouvelles", value: counts.nouveau },
    { label: "À mettre à jour", value: counts["a-mettre-a-jour"] },
    { label: "À jour", value: counts["a-jour"] },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 rounded-[2px] border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[16px] font-semibold text-ink">{plural(records.length, "fiche dans Notion", "fiches dans Notion")}</p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
            {stats.map((s) => (
              <span key={s.label}>
                <span className="font-semibold tabular-nums text-ink">{s.value}</span> {s.label.toLowerCase()}
              </span>
            ))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => router.refresh()} disabled={busy} className={buttonClass.secondary}>
            <RefreshCw aria-hidden className="size-4" strokeWidth={1.6} /> Actualiser
          </button>
          <AdminGate reason="L'import depuis Notion est réservé à l'équipe de l'Institut Français du Togo.">
            <button type="button" onClick={run} disabled={busy || pending === 0} className={buttonClass.primary}>
              {busy ? "Import en cours…" : pending === 0 ? "Tout est à jour" : pending === 1 ? "Importer la fiche" : "Importer les " + pending + " fiches"}
            </button>
          </AdminGate>
        </div>
      </div>
      {message ? (
        <p role="status" className={"rounded-[2px] border px-5 py-4 text-[14.5px] font-medium " + (message.tone === "ok" ? "border-ok/30 bg-ok/5 text-ok" : "border-err/30 bg-err/5 text-err")}>
          {message.text}
        </p>
      ) : null}
      <ul className="divide-y divide-line rounded-[2px] border border-line bg-white">
        {records.map((r) => {
          const state = STATE_LABEL[r.state];
          const meta = [r.startDate ? formatDateRange(r.startDate, r.endDate ?? r.startDate) : "Date manquante", r.category, r.status, r.space].filter(Boolean).join(" · ");
          return (
            <li key={r.notionPageId} className="flex flex-col gap-1.5 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
              <div className="min-w-0">
                {r.href ? (
                  <Link href={r.href} className="text-[15px] font-semibold leading-[22px] text-ink hover:text-blue">
                    {r.title}
                  </Link>
                ) : (
                  <p className="text-[15px] font-semibold leading-[22px] text-ink">{r.title}</p>
                )}
                <p className="mt-0.5 text-[13px] leading-[20px] text-ink-2">{meta}</p>
              </div>
              <Status tone={state.tone}>{state.label}</Status>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
