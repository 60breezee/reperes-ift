"use client";

import { AdminGate, AdminSheet, useAdmin } from "../admin";
import { Pencil, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { MANAGER_EVENT_STATUSES } from "@/lib/access/policy";
import { CATEGORY_LABELS, EVENT_STATUS, OFFICIAL_SPACES, SPACES } from "@/lib/labels";
import { EVENT_TIME_ERROR, sameDayEndFollowsStart } from "@/lib/schedule";
import type { Event, EventCategory, EventStatus, IftSpace } from "@/lib/types";
import type { EventView } from "@/lib/views";
import { buttonClass } from "../ui";
import { ConfirmDeleteButton } from "../confirm-delete";
import { Field, FormError, sendJson } from "./fields";
import { PosterField, type PosterChoice } from "./poster-field";

export const NEW_EVENT_EVENT = "reperes:nouvel-evenement";

const SPACE_OPTIONS: IftSpace[] = [...OFFICIAL_SPACES, "ift", "magic-mirrors", "hors-les-murs"];
const STATUS_OPTIONS: EventStatus[] = ["planifie", "confirme", "termine", "annule", "a-valider", "brouillon"];

export type CommunityOption = { id: string; name: string };

type SpeakerRow = { name: string; role: string; consent: boolean };

function emptyState(today: string, status: EventStatus = "planifie") {
  return { speakers: [] as SpeakerRow[], practicalInfo: "", infoUrl: "", title: "", category: "numerique" as EventCategory, startDate: today, endDate: "", startTime: "", endTime: "", space: "salle-conference" as IftSpace, venue: "", status, expected: "", actual: "", impactNote: "", summary: "", communityIds: [] as string[] };
}

function fromView(e: EventView) {
  return {
    title: e.title,
    category: e.category,
    startDate: e.startDate,
    endDate: e.endDate === e.startDate ? "" : e.endDate,
    startTime: e.startTime ?? "",
    endTime: e.endTime ?? "",
    space: e.space,
    venue: e.venue,
    status: e.status,
    expected: e.expected === null ? "" : String(e.expected),
    actual: e.actual === null ? "" : String(e.actual),
    impactNote: e.impactNote,
    summary: e.summary,
    communityIds: e.communityIds,
    speakers: e.speakers.map((p) => ({ name: p.name, role: p.role ?? "", consent: p.consent === true })),
    practicalInfo: e.practicalInfo,
    infoUrl: e.infoUrl,
  };
}

/** Formulaire de création ou de mise à jour d'un événement. */
export function EventForm({ event, communities, today, onSaved, onDeleted }: { event?: EventView | null; communities: CommunityOption[]; today: string; onSaved: (e: Event) => void; onDeleted?: () => void }) {
  const router = useRouter();
  const id = useId();
  const { manager, session } = useAdmin();
  const own = session.user?.communityIds ?? [];
  const [v, setV] = useState(() => (event ? fromView(event) : emptyState(today, manager ? "a-valider" : "planifie")));
  // Responsable de communauté : la publication d'une fiche revient à l'administration.
  const statusLocked = manager && Boolean(event) && !MANAGER_EVENT_STATUSES.includes(event!.status);
  const statusOptions = manager ? (statusLocked ? [v.status] : [...MANAGER_EVENT_STATUSES]) : STATUS_OPTIONS;
  const [poster, setPoster] = useState<PosterChoice>({ kind: "keep" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((s) => ({ ...s, [k]: value }));
  const setSpeaker = (index: number, patch: Partial<SpeakerRow>) => setV((s) => ({ ...s, speakers: s.speakers.map((p, i) => (i === index ? { ...p, ...patch } : p)) }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const actual = v.actual.trim() === "" ? null : Number(v.actual);
    const expected = v.expected.trim() === "" ? null : Number(v.expected);
    const dateInvalid = Boolean(v.endDate && v.endDate < v.startDate);
    const timeInvalid = !sameDayEndFollowsStart(v);
    const speakers = v.speakers.map((p) => ({ name: p.name.trim(), role: p.role.trim() || null, consent: p.consent })).filter((p) => p.name || p.role);
    const infoUrl = v.infoUrl.trim();
    const problem =
      v.title.trim().length < 3
        ? "Titre : 3 caractères minimum."
        : speakers.some((p) => p.name.length < 2)
          ? "Intervenants : indiquez le nom de chaque personne."
        : infoUrl && !/^https?:\/\/\S+$/i.test(infoUrl)
          ? "Lien d'information : une adresse web complète (https://…)."
        : manager && !v.communityIds.some((c) => own.includes(c))
          ? "Rattachez l'événement à l'une de vos communautés."
        : dateInvalid
          ? "Date de fin : elle doit être postérieure ou égale à la date de début."
          : timeInvalid
            ? EVENT_TIME_ERROR
          : actual !== null && (!Number.isInteger(actual) || actual < 0)
            ? "Participants réels : un nombre entier positif."
            : expected !== null && (!Number.isInteger(expected) || expected < 0)
              ? "Public attendu : un nombre entier positif."
              : null;
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    const body = {
      title: v.title.trim(),
      category: v.category,
      startDate: v.startDate,
      endDate: v.endDate || v.startDate,
      startTime: v.startTime || null,
      endTime: v.endTime || null,
      space: v.space,
      venue: v.venue.trim(),
      status: v.status,
      actualAttendees: actual,
      expectedAttendees: expected,
      impactNote: v.impactNote.trim() || null,
      summary: v.summary.trim(),
      communityIds: v.communityIds,
      speakers: speakers.length ? speakers : null,
      practicalInfo: v.practicalInfo.trim() || null,
      infoUrl: infoUrl || null,
      ...(poster.kind === "new" ? { posterUpload: poster.poster.base64 } : poster.kind === "remove" ? { poster: null } : {}),
    };
    try {
      const res = event
        ? await sendJson<{ event: Event }>(`/api/events/${encodeURIComponent(event.id)}`, "PATCH", body)
        : await sendJson<{ event: Event }>("/api/events", "POST", { ...body, notes: "" });
      router.refresh();
      onSaved(res.event);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  const dateInvalid = Boolean(v.endDate && v.endDate < v.startDate);
  const timeInvalid = !sameDayEndFollowsStart(v);

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label={event ? "Modifier l'événement" : "Nouvel événement"}>
      <Field label="Titre" htmlFor={`${id}-titre`}>
        <input id={`${id}-titre`} name="title" required minLength={3} maxLength={160} value={v.title} onChange={(e) => set("title", e.target.value)} className="field" placeholder="Ex. Atelier Notion pour les associations" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Date de début" htmlFor={`${id}-debut`}>
          <input id={`${id}-debut`} name="startDate" type="date" required value={v.startDate} onChange={(e) => set("startDate", e.target.value)} className="field" />
        </Field>
        <Field label="Date de fin (facultatif)" htmlFor={`${id}-fin`}>
          <input id={`${id}-fin`} name="endDate" type="date" min={v.startDate} value={v.endDate} onChange={(e) => set("endDate", e.target.value)} aria-invalid={Boolean(v.endDate && v.endDate < v.startDate)} className="field" />
          {v.endDate && v.endDate < v.startDate ? <p role="alert" className="text-[12.5px] text-err">La date de fin précède la date de début.</p> : null}
        </Field>
        <Field label="Heure de début" htmlFor={`${id}-hd`}>
          <input id={`${id}-hd`} name="startTime" type="time" value={v.startTime} onChange={(e) => set("startTime", e.target.value)} className="field" />
        </Field>
        <Field label="Heure de fin" htmlFor={`${id}-hf`}>
          <input id={`${id}-hf`} name="endTime" type="time" value={v.endTime} onChange={(e) => set("endTime", e.target.value)} aria-invalid={timeInvalid || undefined} className="field" />
          {timeInvalid ? <p role="alert" className="text-[12.5px] text-err">{EVENT_TIME_ERROR}</p> : null}
        </Field>
        <Field label="Espace" htmlFor={`${id}-espace`}>
          <select id={`${id}-espace`} name="space" value={v.space} onChange={(e) => set("space", e.target.value as IftSpace)} className="field">
            {SPACE_OPTIONS.map((s) => (
              <option key={s} value={s}>{s === "ift" ? "Institut Français du Togo (salle non précisée)" : SPACES[s].label}</option>
            ))}
          </select>
        </Field>
        <Field label="Précision de lieu (facultatif)" htmlFor={`${id}-lieu`}>
          <input id={`${id}-lieu`} name="venue" maxLength={160} value={v.venue} onChange={(e) => set("venue", e.target.value)} className="field" placeholder="Adresse hors les murs, salle…" />
        </Field>
        <Field label="Discipline" htmlFor={`${id}-cat`}>
          <select id={`${id}-cat`} name="category" value={v.category} onChange={(e) => set("category", e.target.value as EventCategory)} className="field">
            {(Object.keys(CATEGORY_LABELS) as EventCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </select>
        </Field>
        <Field label="Statut" hint={manager ? "La publication d'une fiche revient à l'administration de l'IFT." : undefined} htmlFor={`${id}-statut`}>
          <select id={`${id}-statut`} name="status" value={v.status} disabled={statusLocked} onChange={(e) => set("status", e.target.value as EventStatus)} className="field">
            {statusOptions.map((s) => <option key={s} value={s}>{EVENT_STATUS[s].label}</option>)}
          </select>
        </Field>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mono-label mb-1.5">Communautés partenaires</legend>
        <div className="grid max-h-44 gap-x-4 gap-y-1 overflow-y-auto border border-line p-3 sm:grid-cols-2">
          {communities.map((c) => (
            <label key={c.id} className="flex items-start gap-2.5 py-1 text-[13.5px] leading-[20px] text-ink-2">
              <input
                type="checkbox"
                className="mt-0.5 accent-[var(--blue)]"
                checked={v.communityIds.includes(c.id)}
                onChange={(e) => set("communityIds", e.target.checked ? [...v.communityIds, c.id] : v.communityIds.filter((x) => x !== c.id))}
              />
              <span className="min-w-0">{c.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Public attendu" hint="Jauge ou nombre d'inscrits prévus (facultatif)." htmlFor={`${id}-attendus`}>
        <input id={`${id}-attendus`} name="expectedAttendees" type="number" min={0} step={1} inputMode="numeric" value={v.expected} onChange={(e) => set("expected", e.target.value)} className="field" />
      </Field>
      <Field label="Participants réels" hint="Nombre relevé à l'issue de l'événement. Laissez vide tant qu'il n'est pas connu." htmlFor={`${id}-participants`}>
        <input id={`${id}-participants`} name="actualAttendees" type="number" min={0} step={1} inputMode="numeric" value={v.actual} onChange={(e) => set("actual", e.target.value)} className="field" />
      </Field>
      <Field label="Note d'impact jeunesse" hint="Ce que l'événement a apporté aux jeunes : compétences, projets, suites données." htmlFor={`${id}-impact`}>
        <textarea id={`${id}-impact`} name="impactNote" rows={3} maxLength={2000} value={v.impactNote} onChange={(e) => set("impactNote", e.target.value)} className="field text-[14px]" />
      </Field>
      <Field label="Résumé" htmlFor={`${id}-resume`}>
        <textarea id={`${id}-resume`} name="summary" rows={3} maxLength={2000} value={v.summary} onChange={(e) => set("summary", e.target.value)} className="field text-[14px]" />
      </Field>
      <div role="group" aria-labelledby={`${id}-publique`} className="flex flex-col gap-5 border-t border-line pt-5">
        <div>
          <h3 id={`${id}-publique`} className="text-[15px] font-semibold leading-[22px]">Page publique de l&apos;événement</h3>
          <p className="mt-1 text-[12.5px] leading-[19px] text-stone">Ces informations paraissent sur la page de l&apos;événement, visible sans compte.</p>
        </div>
        <PosterField id={id} current={event?.poster ?? null} value={poster} onChange={setPoster} />
        <fieldset className="flex flex-col gap-3">
          <legend className="mono-label mb-1.5">Intervenants</legend>
          {v.speakers.map((p, i) => (
            <div key={i} className="flex flex-col gap-2 border border-line p-3">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <input aria-label={`Nom de l'intervenant ${i + 1}`} maxLength={120} value={p.name} onChange={(e) => setSpeaker(i, { name: e.target.value })} className="field" placeholder="Nom" />
                <input aria-label={`Fonction de l'intervenant ${i + 1}`} maxLength={200} value={p.role} onChange={(e) => setSpeaker(i, { role: e.target.value })} className="field" placeholder="Fonction, sujet (facultatif)" />
                <button type="button" onClick={() => set("speakers", v.speakers.filter((_, x) => x !== i))} aria-label={`Retirer l'intervenant ${i + 1}`} className="inline-flex size-11 items-center justify-center border border-line text-ink-2 hover:border-err hover:text-err">
                  <X aria-hidden className="size-4" strokeWidth={1.6} />
                </button>
              </div>
              <label className="flex items-start gap-2.5 text-[13px] leading-[20px] text-ink-2">
                <input type="checkbox" className="mt-0.5 accent-[var(--blue)]" checked={p.consent} onChange={(e) => setSpeaker(i, { consent: e.target.checked })} />
                <span>Cette personne a donné son accord explicite pour que son nom et sa fonction soient publiés.</span>
              </label>
            </div>
          ))}
          <p className="text-[12.5px] leading-[19px] text-stone">Sans accord, l&apos;intervenant reste dans la fiche de travail et n&apos;apparaît pas sur la page publique.</p>
          <div>
            <button type="button" disabled={v.speakers.length >= 40} onClick={() => set("speakers", [...v.speakers, { name: "", role: "", consent: false }])} className={buttonClass.link2}>
              <Plus aria-hidden className="size-4" strokeWidth={1.8} /> Ajouter un intervenant
            </button>
          </div>
        </fieldset>
        <Field label="Informations pratiques" hint="Accès, inscription, public visé, matériel à prévoir (facultatif)." htmlFor={`${id}-pratique`}>
          <textarea id={`${id}-pratique`} name="practicalInfo" rows={3} maxLength={2000} value={v.practicalInfo} onChange={(e) => set("practicalInfo", e.target.value)} className="field text-[14px]" />
        </Field>
        <Field label="Lien d'information ou d'inscription" hint="Adresse web complète (facultatif)." htmlFor={`${id}-lien`}>
          <input id={`${id}-lien`} name="infoUrl" type="url" inputMode="url" maxLength={500} value={v.infoUrl} onChange={(e) => set("infoUrl", e.target.value)} className="field" placeholder="https://…" />
        </Field>
      </div>
      <FormError message={error} />
      <div className="flex flex-wrap gap-3 border-t border-line pt-5">
        <button type="submit" disabled={busy || v.title.trim().length < 3 || dateInvalid || timeInvalid} className={buttonClass.primary}>
          {busy ? "Enregistrement…" : event ? "Enregistrer les modifications" : "Créer l'événement"}
        </button>
        {event ? (
          <span className="ml-auto">
            <ConfirmDeleteButton
              url={`/api/events/${encodeURIComponent(event.id)}`}
              name={event.title}
              consequence="La fiche et son bilan seront supprimés de Repères. Les documents liés restent archivés, sans rattachement."
              redirectTo="/evenements"
              onDeleted={onDeleted}
            />
          </span>
        ) : null}
      </div>
    </form>
  );
}

/** Feuille de saisie d'un événement, ouverte par le bouton « Nouvel événement » ou par « Modifier ». */
export function EventFormSheet({ open, onClose, event, communities, today }: { open: boolean; onClose: () => void; event?: EventView | null; communities: CommunityOption[]; today: string }) {
  return (
    <AdminSheet open={open} onClose={onClose} scope="manager" communityIds={event?.communityIds} eyebrow={event ? "Événements · mise à jour" : "Événements"} title={event ? "Modifier l'événement" : "Nouvel événement"}>
      <EventForm key={event?.id ?? "nouveau"} event={event} communities={communities} today={today} onSaved={onClose} onDeleted={onClose} />
    </AdminSheet>
  );
}

/** Bouton d'en-tête : demande à l'explorateur d'ouvrir le formulaire de création. */
export function NewEventButton() {
  return (
    <AdminGate scope="manager">
      <button type="button" onClick={() => window.dispatchEvent(new Event(NEW_EVENT_EVENT))} className={buttonClass.primary}>
        <Plus aria-hidden className="size-4" strokeWidth={2} /> Nouvel événement
      </button>
    </AdminGate>
  );
}

/** Bouton « Modifier » autonome, pour la page d'un événement. */
export function EditEventButton({ event, communities, today }: { event: EventView; communities: CommunityOption[]; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <AdminGate scope="manager" communityIds={event.communityIds}>
        <button type="button" onClick={() => setOpen(true)} className={buttonClass.secondary}>
          <Pencil aria-hidden className="size-4" strokeWidth={1.6} /> Modifier
        </button>
      </AdminGate>
      <EventFormSheet open={open} onClose={() => setOpen(false)} event={event} communities={communities} today={today} />
    </>
  );
}

/** Écoute la demande d'ouverture du formulaire de création. */
export function useNewEventRequest(onRequest: () => void) {
  useEffect(() => {
    window.addEventListener(NEW_EVENT_EVENT, onRequest);
    return () => window.removeEventListener(NEW_EVENT_EVENT, onRequest);
  }, [onRequest]);
}
