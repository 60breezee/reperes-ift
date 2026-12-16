"use client";

import { FileSpreadsheet, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { parseAttendanceCsv, type AttendanceParse } from "@/lib/participants";
import { AdminGate } from "./admin";
import { sendJson } from "./forms/fields";
import { buttonClass } from "./ui";

/** Import d'une feuille de présence (CSV) : aperçu, puis enregistrement de la liste et du nombre de participants. */
export function AttendanceImport({ eventId, hasList }: { eventId: string; hasList: boolean }) {
  const router = useRouter();
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<(AttendanceParse & { fileName: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);

  async function onFile(file: File) {
    setError(null);
    setDone(null);
    setParsed(null);
    setConsent(false);
    if (file.size > 2 * 1024 * 1024) return setError("Fichier trop volumineux : 2 Mo au maximum.");
    try {
      setParsed({ ...parseAttendanceCsv(await file.text()), fileName: file.name });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fichier illisible.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save() {
    if (!parsed) return;
    setBusy(true);
    setError(null);
    try {
      await sendJson(`/api/events/${encodeURIComponent(eventId)}`, "PATCH", {
        participants: parsed.participants,
        actualAttendees: parsed.participants.length,
        participantsConsent: consent,
      });
      setDone(`${parsed.participants.length} participants enregistrés. Le nombre de participants de la fiche est mis à jour.`);
      setParsed(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input ref={fileRef} id={`${id}-csv`} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
        <AdminGate reason="L'import d'une feuille de présence est réservé à l'équipe de l'Institut Français du Togo.">
          <label htmlFor={`${id}-csv`} className={`${buttonClass.secondary} cursor-pointer`}>
            <FileSpreadsheet aria-hidden className="size-4" strokeWidth={1.6} /> {hasList ? "Remplacer la feuille de présence" : "Importer une feuille de présence (CSV)"}
          </label>
        </AdminGate>
        <span className="text-[12.5px] text-stone">Colonnes reconnues : Nom (ou Prénom + Nom), Organisation, Communauté.</span>
      </div>
      <div role="status" aria-live="polite" className="empty:hidden">
        {parsed ? (
          <div className="flex max-w-[620px] flex-col gap-3 rounded-card border border-line bg-surface p-4 text-[13.5px] leading-[20px]">
            <p>
              <strong>{parsed.participants.length} participants</strong> lus dans « {parsed.fileName} »
              {parsed.skipped ? ` (${parsed.skipped} ligne${parsed.skipped > 1 ? "s" : ""} ignorée${parsed.skipped > 1 ? "s" : ""} : vide ou en double)` : ""}.
            </p>
            <ul className="text-ink-2">
              {parsed.participants.slice(0, 5).map((p, i) => (
                <li key={i}>— {p.name}{p.organisation ? ` · ${p.organisation}` : ""}{p.community ? ` · ${p.community}` : ""}</li>
              ))}
              {parsed.participants.length > 5 ? <li>… et {parsed.participants.length - 5} autres</li> : null}
            </ul>
            <label className="flex items-start gap-2.5 text-[13px] leading-[19px] text-ink-2">
              <input className="mt-0.5 accent-[var(--blue)]" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>
                J&apos;atteste que ces personnes ont été informées et ont consenti à l&apos;enregistrement de leur nom sur cette feuille de présence.
                La liste nominative reste réservée à l&apos;administration de l&apos;IFT ; seul l&apos;effectif est diffusé.
              </span>
            </label>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={save} disabled={busy || !consent} className={buttonClass.primary}>
                {busy ? <LoaderCircle aria-hidden className="spin size-4" strokeWidth={1.8} /> : null}
                {busy ? "Enregistrement…" : `Enregistrer les ${parsed.participants.length} participants`}
              </button>
              <button type="button" onClick={() => setParsed(null)} className={buttonClass.secondary}>Annuler</button>
            </div>
          </div>
        ) : null}
        {done ? <p className="border-l-2 border-ok pl-3 text-[13.5px] text-ok">{done}</p> : null}
        {error ? <p role="alert" className="border-l-2 border-err pl-3 text-[13.5px] text-err">{error}</p> : null}
      </div>
    </div>
  );
}
