"use client";

import { FileText, LoaderCircle, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AdminGate } from "./admin";
import { sendJson } from "./forms/fields";
import { buttonClass } from "./ui";

const STEPS = ["Lecture de la fiche et des documents liés", "Rédaction du bilan", "Enregistrement dans l'archive"] as const;
const CLIENT_TIMEOUT_MS = 75_000;

type State = { kind: "idle" } | { kind: "running"; started: number } | { kind: "done"; engine: "ia" | "modele"; warning?: string } | { kind: "error"; message: string };

/** Génère le bilan d'un événement (IA ou modèle de repli) et l'enregistre sur la fiche. Réservé à l'administrateur. */
export function GenerateReportButton({ eventId, hasReport }: { eventId: string; hasReport: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (state.kind !== "running") return;
    const t = setInterval(() => setElapsed(Math.round((Date.now() - state.started) / 1000)), 500);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => () => abortRef.current?.abort(), []);

  async function run() {
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
    setElapsed(0);
    setState({ kind: "running", started: Date.now() });
    try {
      const out = await sendJson<{ engine: "ia" | "modele"; warning?: string }>("/api/ai/bilan", "POST", { eventId, save: true }, controller.signal);
      setState({ kind: "done", engine: out.engine, warning: out.warning });
      router.refresh();
    } catch (error) {
      const aborted = controller.signal.aborted;
      setState({ kind: "error", message: aborted ? "La génération a pris trop de temps. Réessayez dans un instant." : error instanceof Error ? error.message : "Génération impossible. Réessayez." });
    } finally {
      clearTimeout(timer);
    }
  }

  const running = state.kind === "running";
  const step = elapsed < 3 ? 0 : elapsed < 40 ? 1 : 2;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <AdminGate reason="La génération d'un bilan est réservée à l'équipe de l'Institut Français du Togo.">
          <button type="button" onClick={run} disabled={running} className={hasReport ? buttonClass.secondary : buttonClass.primary}>
            {running ? <LoaderCircle aria-hidden className="spin size-4" strokeWidth={1.8} /> : hasReport ? <RefreshCw aria-hidden className="size-4" strokeWidth={1.6} /> : <FileText aria-hidden className="size-4" strokeWidth={1.6} />}
            {running ? "Génération en cours…" : hasReport ? "Régénérer le bilan" : "Générer le bilan"}
          </button>
        </AdminGate>
        {running ? (
          <button type="button" onClick={() => abortRef.current?.abort()} className={buttonClass.link2}>
            Annuler
          </button>
        ) : null}
      </div>
      <div role="status" aria-live="polite" className="empty:hidden">
        {running ? (
          <div className="flex max-w-[520px] flex-col gap-2">
            <div className="h-1 overflow-hidden rounded-[2px] bg-blue-soft">
              <div className="h-full bg-blue transition-[width] duration-500" style={{ width: `${Math.min(95, 8 + elapsed * 2.2)}%` }} />
            </div>
            <ol className="flex flex-col gap-1 text-[13.5px] leading-[20px]">
              {STEPS.map((label, i) => (
                <li key={label} className={i < step ? "text-ok" : i === step ? "font-semibold text-ink" : "text-stone"}>
                  {i < step ? "✓ " : i === step ? "→ " : "· "}
                  {label}
                </li>
              ))}
            </ol>
            <p className="text-[12.5px] text-stone">{elapsed} s écoulées · comptez 10 à 40 secondes.</p>
          </div>
        ) : null}
        {state.kind === "done" ? (
          <p className="border-l-2 border-ok pl-3 text-[13.5px] leading-[20px] text-ok">
            Bilan enregistré sur la fiche.
            {state.engine === "modele" ? <span className="text-ink-2"> Le service de rédaction était indisponible : le bilan a été établi à partir des informations de la fiche.</span> : null}
          </p>
        ) : null}
        {state.kind === "error" ? <p className="border-l-2 border-err pl-3 text-[13.5px] leading-[20px] text-err">{state.message}</p> : null}
      </div>
    </div>
  );
}
