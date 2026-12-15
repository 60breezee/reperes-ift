"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, LoaderCircle, Upload } from "lucide-react";
import { AdminGate, notifyLoginRequired } from "./admin";
import { sendJson } from "./forms/fields";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; url: string | null }
  | { kind: "disconnected" }
  | { kind: "error"; message: string };

/**
 * Exporte une fiche vers Notion. L'état de la connexion est vérifié d'abord (lecture seule) :
 * si Notion n'est pas connecté, rien n'est écrit et l'utilisateur est orienté vers l'onglet Notion.
 */
export function ExportNotionButton({ eventId, className = "" }: { eventId: string; className?: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function run() {
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/notion/status", { cache: "no-store" });
      if (res.status === 401) {
        notifyLoginRequired();
        setState({ kind: "idle" });
        return;
      }
      const status = (await res.json().catch(() => ({}))) as { connected?: boolean };
      if (!res.ok || !status.connected) {
        setState({ kind: "disconnected" });
        return;
      }
      const out = await sendJson<{ mode: "live" | "local"; url: string | null }>("/api/notion/export", "POST", { eventId });
      setState(out.mode === "live" ? { kind: "done", url: out.url } : { kind: "disconnected" });
    } catch (error) {
      setState({ kind: "error", message: error instanceof Error ? error.message : "Export impossible. Réessayez." });
    }
  }

  return (
    <>
      <AdminGate reason="L'export vers Notion est réservé à l'équipe de l'Institut Français du Togo.">
      <button
        type="button"
        onClick={run}
        disabled={state.kind === "loading"}
        className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-card border border-line px-4 text-[13.5px] font-semibold text-ink-2 transition-[border-color,color] hover:border-blue hover:text-blue disabled:cursor-wait disabled:opacity-60 ${className}`}
      >
        {state.kind === "loading" ? <LoaderCircle aria-hidden className="spin size-4" strokeWidth={1.6} /> : <Upload aria-hidden className="size-4" strokeWidth={1.6} />}
        Exporter vers Notion
      </button>
      </AdminGate>
      <div role="status" aria-live="polite" className="order-last basis-full empty:hidden">
        {state.kind === "disconnected" ? (
          <p className="border-l-2 border-warn pl-3 text-[13.5px] leading-[20px] text-ink-2">
            Connectez Notion dans l&apos;<Link href="/notion" className="font-semibold text-blue underline-offset-4 hover:underline">onglet Notion</Link> pour exporter cette fiche.
          </p>
        ) : null}
        {state.kind === "done" ? (
          <p className="flex items-center gap-2 border-l-2 border-ok pl-3 text-[13.5px] leading-[20px] text-ok">
            <Check aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            <span>
              Fiche exportée vers Notion.{" "}
              {state.url ? <a href={state.url} target="_blank" rel="noreferrer" className="font-semibold underline-offset-4 hover:underline">Ouvrir la page</a> : null}
            </span>
          </p>
        ) : null}
        {state.kind === "error" ? <p className="border-l-2 border-err pl-3 text-[13.5px] leading-[20px] text-err">{state.message}</p> : null}
      </div>
    </>
  );
}
