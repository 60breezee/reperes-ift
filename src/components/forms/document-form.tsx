"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { documentVisibility } from "@/lib/access/policy";
import { DOCUMENT_TYPE_LABELS, DOCUMENT_VISIBILITY } from "@/lib/labels";
import type { DocumentRecord, DocumentType, DocumentVisibility } from "@/lib/types";
import { AdminGate, AdminSheet } from "../admin";
import { buttonClass } from "../ui";
import { Field, FormError, sendJson } from "./fields";

export type DocumentEventOption = { id: string; title: string; startDate: string };

/** Mise à jour d'un document archivé : titre, type, date et événement rattaché. */
export function DocumentForm({ document, events, onSaved }: { document: DocumentRecord; events: DocumentEventOption[]; onSaved: () => void }) {
  const router = useRouter();
  const id = useId();
  const [v, setV] = useState({ title: document.title, type: document.type, date: document.date, eventId: document.eventId ?? "", visibility: documentVisibility(document) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await sendJson(`/api/documents/${encodeURIComponent(document.id)}`, "PATCH", {
        title: v.title.trim(),
        type: v.type,
        date: v.date,
        eventId: v.eventId,
        visibility: v.type === "convention" ? "confidentiel" : v.visibility,
      });
      router.refresh();
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label="Modifier le document">
      <Field label="Titre" htmlFor={`${id}-titre`}>
        <input id={`${id}-titre`} required minLength={3} maxLength={200} value={v.title} onChange={(e) => setV((s) => ({ ...s, title: e.target.value }))} className="field" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type de document" htmlFor={`${id}-type`}>
          <select id={`${id}-type`} value={v.type} onChange={(e) => setV((s) => ({ ...s, type: e.target.value as DocumentType }))} className="field">
            {(Object.keys(DOCUMENT_TYPE_LABELS) as DocumentType[]).map((t) => <option key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</option>)}
          </select>
        </Field>
        <Field label="Date" htmlFor={`${id}-date`}>
          <input id={`${id}-date`} type="date" required value={v.date} onChange={(e) => setV((s) => ({ ...s, date: e.target.value }))} className="field" />
        </Field>
      </div>
      <Field
        label="Diffusion"
        htmlFor={`${id}-diffusion`}
        hint={v.type === "convention" ? "Une convention reste toujours confidentielle." : `${DOCUMENT_VISIBILITY[v.visibility].label} : ${DOCUMENT_VISIBILITY[v.visibility].hint}.`}
      >
        <select
          id={`${id}-diffusion`}
          value={v.type === "convention" ? "confidentiel" : v.visibility}
          disabled={v.type === "convention"}
          onChange={(e) => setV((s) => ({ ...s, visibility: e.target.value as DocumentVisibility }))}
          className="field"
        >
          {(Object.keys(DOCUMENT_VISIBILITY) as DocumentVisibility[]).map((x) => <option key={x} value={x}>{DOCUMENT_VISIBILITY[x].label}</option>)}
        </select>
      </Field>
      <Field label="Événement concerné" htmlFor={`${id}-evt`}>
        <select id={`${id}-evt`} value={v.eventId} onChange={(e) => setV((s) => ({ ...s, eventId: e.target.value }))} className="field">
          <option value="">Aucun (document général)</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.startDate.split("-").reverse().join("/")} · {e.title}</option>)}
        </select>
      </Field>
      <FormError message={error} />
      <div className="border-t border-line pt-5">
        <button type="submit" disabled={busy || v.title.trim().length < 3 || !v.date} className={buttonClass.primary}>
          {busy ? "Enregistrement…" : "Enregistrer les modifications"}
        </button>
      </div>
    </form>
  );
}

export function EditDocumentButton({ document, events }: { document: DocumentRecord; events: DocumentEventOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <AdminGate>
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-stone transition-colors hover:text-blue">
          <Pencil aria-hidden className="size-4" strokeWidth={1.6} /> Modifier
        </button>
      </AdminGate>
      <AdminSheet open={open} onClose={() => setOpen(false)} eyebrow="Documents · mise à jour" title="Modifier le document">
        <DocumentForm document={document} events={events} onSaved={() => setOpen(false)} />
      </AdminSheet>
    </>
  );
}
