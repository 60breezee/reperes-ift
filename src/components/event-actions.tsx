"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { BlockPreview } from "@/lib/notion/blocks";
import { buttonClass } from "./ui";

type Status = { tone: "ok" | "err" | "info"; text: string } | null;

export function EventActions({ eventId, hasReport }: { eventId: string; hasReport: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"bilan" | "notion" | "valider" | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [preview, setPreview] = useState<BlockPreview[] | null>(null);

  async function call(kind: "bilan" | "notion", url: string, body: unknown) {
    setBusy(kind);
    setStatus(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Opération impossible.");
      return data;
    } catch (error) {
      setStatus({ tone: "err", text: error instanceof Error ? error.message : "Opération impossible." });
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function generate() {
    const data = await call("bilan", "/api/ai/bilan", { eventId, save: true });
    if (!data) return;
    setStatus({
      tone: "ok",
      text: data.warning ?? (data.engine === "ia" ? "Bilan généré et enregistré." : "Bilan rédigé à partir des données de la fiche et enregistré."),
    });
    router.refresh();
  }

  async function exportNotion() {
    const data = await call("notion", "/api/notion/export", { eventId });
    if (!data) return;
    setPreview(data.preview);
    setStatus({
      tone: data.mode === "live" ? "ok" : "info",
      text: data.mode === "live" ? `Page Notion à jour (${data.blocksCount} blocs).` : `Mode démonstration : ${data.blocksCount} blocs prêts, aucun envoi vers Notion.`,
    });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={generate} disabled={busy !== null} className={buttonClass.secondary}>
          {busy === "bilan" ? "Rédaction en cours…" : hasReport ? "Régénérer le bilan" : "Générer le bilan"}
        </button>
        <button type="button" onClick={exportNotion} disabled={busy !== null} className={buttonClass.primary}>
          {busy === "notion" ? "Synchronisation…" : "Exporter vers Notion"}
        </button>
      </div>
      <p role="status" aria-live="polite" className={`text-[13px] ${status?.tone === "err" ? "text-err" : status?.tone === "ok" ? "text-ok" : "text-accent"}`}>
        {status?.text}
      </p>
      {preview ? (
        <details open className="rounded-panel border border-line bg-surface">
          <summary className="cursor-pointer px-4 py-2.5 text-[13px] font-medium">Aperçu des blocs Notion ({preview.length})</summary>
          <ol className="max-h-80 overflow-y-auto border-t border-line px-4 py-3 font-mono text-xs leading-5 text-fg-2">
            {preview.map((b, i) => (
              <li key={i} className={b.type.startsWith("heading") ? "mt-2 font-semibold text-fg" : ""}>
                <span className="text-muted">{b.type}</span> {b.text}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </div>
  );
}
