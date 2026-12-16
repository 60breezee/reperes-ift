"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { FileUp, LoaderCircle } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { formatDate } from "@/lib/dates";
import { DOCUMENT_TYPE_LABELS, DOCUMENT_VISIBILITY, SPACES } from "@/lib/labels";
import type { DocumentType, DocumentVisibility, Event, ExtractedData, IftSpace } from "@/lib/types";
import { notifyLoginRequired, useAdmin } from "./admin";
import { buttonClass } from "./ui";

interface ExtractionResponse {
  extracted: ExtractedData;
  detection: { space: IftSpace | null; communities: { id: string; name: string }[]; startDate: string | null; title: string };
  createdEvent: Event | null;
  document: { id: string; title: string; eventId?: string | null } | null;
  engine: "ia" | "modele";
  warning?: string;
}

const MAX_FILE_BYTES = 4 * 1024 * 1024;

async function postExtract(body: Record<string, unknown>): Promise<ExtractionResponse> {
  const res = await apiFetch("/api/ai/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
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

export function ExtractionResult({ data, events = [] }: { data: ExtractionResponse; events?: (EventOption & { slug?: string })[] }) {
  const x = data.extracted;
  const linked = data.document?.eventId ? events.find((e) => e.id === data.document?.eventId) : undefined;
  const linkedEvent = data.createdEvent ? null : linked?.slug ? { slug: linked.slug, title: linked.title } : null;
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
            x.dateSignature ? `Signature : ${formatDate(x.dateSignature)}` : "",
            x.periode.debut ? (x.periode.fin && x.periode.fin !== x.periode.debut ? `Période : du ${formatDate(x.periode.debut)} au ${formatDate(x.periode.fin)}` : `Date : ${formatDate(x.periode.debut)}`) : "",
          ].filter(Boolean)}
        />
        <List title="Engagements de l'IFT" items={x.engagementsIft} />
        <List title="Engagements du partenaire" items={x.engagementsPartenaire} />
        <List title="Moyens et budget" items={x.moyens.map((m) => m.description)} />
        <List title="Échéances" items={x.echeances.map((e) => `${e.date ? formatDate(e.date) : "Sans date"} — ${e.libelle}`)} />
      </div>
      <List title="Points de vigilance" items={x.pointsVigilance} />
      <p className="border-t border-line pt-3 text-ink-2">
        Détecté : espace <strong>{data.detection.space ? SPACES[data.detection.space].label : "non identifié"}</strong>, communautés{" "}
        <strong>{data.detection.communities.map((c) => c.name).join(", ") || "aucune"}</strong>.
      </p>
      {data.document ? (
        <p className="text-ok">
          Document archivé : « {data.document.title} »
          {linkedEvent ? (
            <>
              {" "}— rattaché à{" "}
              <Link href={`/evenements/${linkedEvent.slug}`} className="font-medium underline">{linkedEvent.title}</Link>
            </>
          ) : null}
          . Il figure dans la liste « Comptes rendus et documents ».
        </p>
      ) : null}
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

export type EventOption = { id: string; title: string; startDate: string; slug?: string };

/**
 * Dépôt d'un compte rendu ou d'un document : analyse, archivage et rattachement à un événement.
 * Un responsable de communauté ne dépose que le compte rendu d'un événement de ses communautés.
 */
export function IngestionForm({ events = [], autoFocus = false }: { events?: EventOption[]; autoFocus?: boolean }) {
  const router = useRouter();
  const id = useId();
  const { manager } = useAdmin();
  const [visibility, setVisibility] = useState<DocumentVisibility>("interne");
  const [external, setExternal] = useState({ authorized: false, justification: "" });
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
  const [reading, setReading] = useState(false);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  /** Envoie le fichier choisi : son texte est extrait côté serveur puis placé dans la zone de texte, à relire. */
  async function readFile(file: File) {
    setError(null);
    setFileNote(null);
    if (file.size > MAX_FILE_BYTES) {
      setError("Fichier trop volumineux : 4 Mo au maximum.");
      return;
    }
    setReading(true);
    try {
      const form = new FormData();
      form.append("fichier", file);
      const res = await apiFetch("/api/documents/extract-text", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { text?: string; truncated?: boolean; chars?: number; error?: string };
      if (res.status === 401) notifyLoginRequired();
      if (!res.ok || !data.text) throw new Error(data.error ?? "Lecture du fichier impossible.");
      setText(data.text);
      if (!title) setTitle(file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim());
      setFileNote(`Texte extrait de « ${file.name} » (${(data.chars ?? data.text.length).toLocaleString("fr-FR")} caractères)${data.truncated ? ", tronqué à 40 000 caractères" : ""}. Relisez-le, puis lancez l'analyse.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lecture du fichier impossible.");
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const type: DocumentType = manager ? "compte-rendu" : documentType;
      const confidential = type === "convention" || visibility === "confidentiel";
      const authorized = confidential && external.authorized && external.justification.trim().length >= 10;
      setResult(
        await postExtract({
          text,
          title: title || undefined,
          documentType: type,
          eventId: eventId || undefined,
          createRecord: !manager && !eventId && createRecord,
          save: true,
          ...(manager || type === "convention" ? {} : { visibility }),
          ...(authorized ? { externalAi: { authorized: true, justification: external.justification.trim() } } : {}),
        }),
      );
      setText("");
      setTitle("");
      setFileNote(null);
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
        {manager ? (
          <p className="flex min-w-0 flex-col gap-1.5">
            <span className="mono-label">Type de document</span>
            <span className="field flex items-center bg-surface text-ink-2">{DOCUMENT_TYPE_LABELS["compte-rendu"]}</span>
          </p>
        ) : (
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="mono-label">Type de document</span>
            <select name="documentType" value={documentType} onChange={(e) => setDocumentType(e.target.value as DocumentType)} className="field">
              {(Object.keys(DOCUMENT_TYPE_LABELS) as DocumentType[]).map((t) => <option key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</option>)}
            </select>
          </label>
        )}
      </div>
      {manager ? null : (
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="mono-label">Diffusion</span>
          <select
            name="visibility"
            value={documentType === "convention" ? "confidentiel" : visibility}
            disabled={documentType === "convention"}
            onChange={(e) => setVisibility(e.target.value as DocumentVisibility)}
            className="field"
          >
            {(Object.keys(DOCUMENT_VISIBILITY) as DocumentVisibility[]).map((x) => <option key={x} value={x}>{DOCUMENT_VISIBILITY[x].label} — {DOCUMENT_VISIBILITY[x].hint}</option>)}
          </select>
          {documentType === "convention" ? <span className="text-[12.5px] leading-[18px] text-stone">Une convention reste toujours confidentielle.</span> : null}
        </label>
      )}
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className="mono-label">Événement concerné</span>
        <select name="eventId" value={eventId} onChange={(e) => setEventId(e.target.value)} className="field">
          <option value="">{manager ? "Choisir un événement de votre communauté…" : "Aucun (document général)"}</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.startDate.split("-").reverse().join("/")} · {e.title}</option>)}
        </select>
      </label>
      {!manager && (documentType === "convention" || visibility === "confidentiel") ? (
        <div className="flex flex-col gap-3 border-l-2 border-warn pl-4">
          <p className="text-[13px] leading-[19px] text-ink-2">
            Document confidentiel : par défaut, il est analysé par le moteur intégré et ne quitte pas le portail.
          </p>
          <label className="flex items-start gap-2.5 text-[13px] leading-[19px] text-ink-2">
            <input className="mt-0.5 accent-[var(--blue)]" type="checkbox" checked={external.authorized} onChange={(e) => setExternal((s) => ({ ...s, authorized: e.target.checked }))} />
            J&apos;autorise l&apos;envoi de ce texte au modèle de langage externe pour l&apos;analyse.
          </label>
          {external.authorized ? (
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="mono-label">Justification de l&apos;envoi</span>
              <input name="justification" maxLength={300} value={external.justification} onChange={(e) => setExternal((s) => ({ ...s, justification: e.target.value }))} className="field" />
              <span className="text-[12.5px] leading-[18px] text-stone">10 caractères au moins. L&apos;autorisation et sa justification sont consignées au journal d&apos;audit.</span>
            </label>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <span className="mono-label">Fichier (PDF, Word ou texte)</span>
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            id={`${id}-fichier`}
            type="file"
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void readFile(file);
            }}
          />
          <label htmlFor={`${id}-fichier`} className={`${buttonClass.secondary} cursor-pointer${reading ? " pointer-events-none opacity-60" : ""}`}>
            {reading ? <LoaderCircle aria-hidden className="spin size-4" strokeWidth={1.8} /> : <FileUp aria-hidden className="size-4" strokeWidth={1.6} />}
            {reading ? "Lecture du fichier…" : "Choisir un fichier"}
          </label>
          <span className="text-[12.5px] text-stone">.pdf, .docx, .txt ou .md · 4 Mo au maximum</span>
        </div>
        {fileNote ? <p role="status" className="border-l-2 border-ok pl-3 text-[13px] leading-[19px] text-ink-2">{fileNote}</p> : null}
      </div>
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
          placeholder="Collez ici le texte du document, ou choisissez un fichier ci-dessus…"
          aria-describedby={`${id}-compteur`}
        />
        <p id={`${id}-compteur`} className={`text-[12.5px] tabular-nums ${text.trim().length >= 40 ? "text-stone" : "text-ink-2"}`}>
          {text.trim().length >= 40
            ? `${text.trim().length.toLocaleString("fr-FR")} caractères`
            : `40 caractères minimum (${text.trim().length}/40)`}
        </p>
      </div>
      {eventId || manager ? null : (
        <label className="flex items-start gap-2.5 text-[13.5px] leading-[20px] text-ink-2">
          <input className="mt-0.5 accent-[var(--blue)]" type="checkbox" checked={createRecord} onChange={(e) => setCreateRecord(e.target.checked)} />
          Créer la fiche événement correspondante (statut « À valider »)
        </label>
      )}
      <div>
        <button type="submit" disabled={busy || text.trim().length < 40 || (manager && !eventId)} className={buttonClass.primary}>
          {busy ? "Analyse en cours…" : "Analyser et archiver"}
        </button>
      </div>
      {error ? <p role="alert" className="text-err">{error}</p> : null}
      {result ? <ExtractionResult data={result} events={events} /> : null}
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
