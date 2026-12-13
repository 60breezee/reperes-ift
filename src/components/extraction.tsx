"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { DOCUMENT_TYPE_LABELS, SPACES } from "@/lib/labels";
import type { DocumentType, Event, ExtractedData, IftSpace } from "@/lib/types";
import { notifyLoginRequired } from "./admin";
import { buttonClass } from "./ui";

interface ExtractionResponse {
  extracted: ExtractedData;
  detection: { space: IftSpace | null; communities: { id: string; name: string }[]; startDate: string | null; title: string };
  createdEvent: Event | null;
  document: { id: string } | null;
  engine: "ia" | "modele";
  warning?: string;
}

async function postExtract(body: Record<string, unknown>): Promise<ExtractionResponse> {
  const res = await fetch("/api/ai/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) notifyLoginRequired();
  if (!res.ok) throw new Error(data.error ?? "Extraction impossible.");
  return data;
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="mono-label mb-1.5">{title}</h4>
      <ul className="flex flex-col gap-1 text-ink-2">
        {items.map((t, i) => (
          <li key={i} className="flex gap-2"><span aria-hidden className="text-stone">—</span><span className="min-w-0">{t}</span></li>
        ))}
      </ul>
    </div>
  );
}

export function ExtractionResult({ data }: { data: ExtractionResponse }) {
  const x = data.extracted;
  return (
    <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 text-[13.5px] leading-[21px]">
      {data.warning ? <p className="text-warn">{data.warning}</p> : null}
      <p>
        <span className="mono-label block">Objet</span>
        <span className="font-sans text-[17px] font-semibold leading-[25px]">{x.objet}</span>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <List title="Parties" items={x.parties.map((p) => `${p.nom} (${p.role})`)} />
        <List
          title="Dates"
          items={[
            x.dateSignature ? `Signature : ${x.dateSignature}` : "",
            x.periode.debut ? `Période : ${x.periode.debut} → ${x.periode.fin ?? "?"}` : "",
          ].filter(Boolean)}
        />
        <List title="Engagements de l'IFT" items={x.engagementsIft} />
        <List title="Engagements du partenaire" items={x.engagementsPartenaire} />
        <List title="Moyens et budget" items={x.moyens.map((m) => m.description)} />
        <List title="Échéances" items={x.echeances.map((e) => `${e.date ?? "sans date"} — ${e.libelle}`)} />
      </div>
      <List title="Points de vigilance" items={x.pointsVigilance} />
      <p className="border-t border-line pt-3 text-ink-2">
        Détecté : espace <strong>{data.detection.space ? SPACES[data.detection.space].label : "non identifié"}</strong>, communautés{" "}
        <strong>{data.detection.communities.map((c) => c.name).join(", ") || "aucune"}</strong>.
      </p>
      {data.document ? <p className="text-ok">Document archivé : {data.document.id}.</p> : null}
      {data.createdEvent ? (
        <p className="rounded-card border border-ok/40 px-4 py-3 text-ok">
          Fiche créée en statut « À valider » :{" "}
          <Link href={`/evenements/${data.createdEvent.slug}`} className="font-medium underline">
            {data.createdEvent.title}
          </Link>
        </p>
      ) : null}
    </div>
  );
}

export type EventOption = { id: string; title: string; startDate: string };

/** Dépôt d'un compte rendu ou d'un document : analyse, archivage et rattachement à un événement. */
export function IngestionForm({ events = [], autoFocus = false }: { events?: EventOption[]; autoFocus?: boolean }) {
  const router = useRouter();
  const id = useId();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [eventId, setEventId] = useState("");
  const [documentType, setDocumentType] = useState<DocumentType>("compte-rendu");
  const [createRecord, setCreateRecord] = useState(false);
  useEffect(() => {
    if (!autoFocus) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    textRef.current?.closest("section")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    textRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractionResponse | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await postExtract({ text, title: title || undefined, documentType, eventId: eventId || undefined, createRecord: !eventId && createRecord, save: true }));
      setText("");
      setTitle("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Déposer un compte rendu">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="mono-label">Titre</span>
          <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} className="field" placeholder="Ex. Compte rendu du Tech Meet Up" />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="mono-label">Type de document</span>
          <select name="documentType" value={documentType} onChange={(e) => setDocumentType(e.target.value as DocumentType)} className="field">
            {(Object.keys(DOCUMENT_TYPE_LABELS) as DocumentType[]).map((t) => <option key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</option>)}
          </select>
        </label>
      </div>
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className="mono-label">Événement concerné</span>
        <select name="eventId" value={eventId} onChange={(e) => setEventId(e.target.value)} className="field">
          <option value="">Aucun événement enregistré</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.startDate.split("-").reverse().join("/")} · {e.title}</option>)}
        </select>
      </label>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-texte`} className="mono-label">Texte du document</label>
        <textarea
          ref={textRef}
          id={`${id}-texte`}
          name="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          required
          minLength={40}
          className="field text-[14px]"
          placeholder="Collez ici le texte du document…"
        />
      </div>
      {eventId ? null : (
        <label className="flex items-start gap-2.5 text-[13.5px] leading-[20px] text-ink-2">
          <input className="mt-0.5 accent-[var(--blue)]" type="checkbox" checked={createRecord} onChange={(e) => setCreateRecord(e.target.checked)} />
          Créer la fiche événement correspondante (statut « À valider »)
        </label>
      )}
      <div>
        <button type="submit" disabled={busy || text.trim().length < 40} className={buttonClass.primary}>
          {busy ? "Analyse en cours…" : "Analyser et archiver"}
        </button>
      </div>
      {error ? <p role="alert" className="text-err">{error}</p> : null}
      {result ? <ExtractionResult data={result} /> : null}
    </form>
  );
}

export function ExtractButton({ documentId }: { documentId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractionResponse | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <button
          type="button"
          disabled={busy}
          className={buttonClass.secondary}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              setResult(await postExtract({ documentId, save: true }));
            } catch (err) {
              setError(err instanceof Error ? err.message : "Extraction impossible.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Analyse…" : "Extraire les informations clés"}
        </button>
      </div>
      {error ? <p role="alert" className="text-err">{error}</p> : null}
      {result ? <ExtractionResult data={result} /> : null}
    </div>
  );
}
