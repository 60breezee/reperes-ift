"use client";

import { AdminSheet, notifyLoginRequired } from "./admin";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { FileUp, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState } from "react";
import { getExpiringConventions } from "@/lib/alerts";
import { apiFetch } from "@/lib/client-api";
import { formatDate } from "@/lib/dates";
import { CONVENTION_STATUS, CONVENTION_STATUSES } from "@/lib/labels";
import { EASE_OUT } from "@/lib/motion";
import type { ConventionDraft } from "@/lib/convention-proposal";
import type { Convention, ConventionStatus } from "@/lib/types";
import { Field, FormError, sendJson } from "./forms/fields";
import { Status, buttonClass } from "./ui";

type CommunityRef = { id: string; name: string; slug: string };

function ConventionForm({ communities, onSaved }: { communities: CommunityRef[]; onSaved: () => void }) {
  const router = useRouter();
  const id = useId();
  const [v, setV] = useState({ communityId: "", title: "", signedAt: "", endDate: "", status: "signee" as ConventionStatus, summary: "" });
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [external, setExternal] = useState({ authorized: false, justification: "" });
  const externalReady = external.authorized && external.justification.trim().length >= 10;
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((s) => ({ ...s, [k]: value }));

  async function readConvention(file: File) {
    setError(null);
    setNotice(null);
    if (file.size > 4 * 1024 * 1024) {
      setError("Fichier trop volumineux : 4 Mo au maximum.");
      return;
    }
    setReading(true);
    try {
      const form = new FormData();
      form.append("fichier", file);
      const extracted = await apiFetch("/api/documents/extract-text", { method: "POST", body: form });
      const fileData = (await extracted.json().catch(() => ({}))) as { text?: string; error?: string };
      if (extracted.status === 401) notifyLoginRequired();
      if (!extracted.ok || !fileData.text) throw new Error(fileData.error ?? "Lecture du fichier impossible.");
      const proposed = await sendJson<{ fields: ConventionDraft; filled: boolean; warning?: string }>("/api/conventions/propose", "POST", {
        text: fileData.text,
        ...(externalReady ? { externalAi: { authorized: true, justification: external.justification.trim() } } : {}),
      });
      if (proposed.warning || !proposed.filled) {
        setNotice(proposed.warning ?? "Aucun champ reconnu dans ce document. Renseignez la fiche à la main.");
        return;
      }
      setV((s) => ({
        ...s,
        communityId: proposed.fields.communityId || s.communityId,
        title: proposed.fields.title || s.title,
        signedAt: proposed.fields.signedAt || s.signedAt,
        endDate: proposed.fields.endDate || s.endDate,
        status: proposed.fields.status || s.status,
        summary: proposed.fields.summary || s.summary,
      }));
      setNotice("Relisez les champs proposés à partir du document. Corrigez-les si besoin : rien n’est enregistré avant confirmation.");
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
      await sendJson("/api/conventions", "POST", {
        communityId: v.communityId,
        title: v.title.trim(),
        signedAt: v.signedAt || null,
        endDate: v.endDate || null,
        status: v.status,
        summary: v.summary.trim(),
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
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label="Enregistrer une convention">
      <div className="flex flex-col gap-1.5">
        <span className="mono-label">Document de convention</span>
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            id={`${id}-fichier`}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void readConvention(file);
            }}
          />
          <label htmlFor={`${id}-fichier`} className={`${buttonClass.secondary} cursor-pointer${reading ? " pointer-events-none opacity-60" : ""}`}>
            {reading ? <LoaderCircle aria-hidden className="spin size-4" strokeWidth={1.8} /> : <FileUp aria-hidden className="size-4" strokeWidth={1.6} />}
            {reading ? "Lecture…" : "Choisir un fichier"}
          </label>
          <span className="text-[12.5px] text-stone">PDF ou Word · 4 Mo au maximum</span>
        </div>
        <p className="text-[12.5px] leading-[18px] text-stone">Les champs reconnus sont proposés pour relecture. La fiche n’est enregistrée qu’après confirmation.</p>
        <label className="flex items-start gap-2.5 text-[13px] leading-[19px] text-ink-2">
          <input
            className="mt-0.5 accent-[var(--blue)]"
            type="checkbox"
            checked={external.authorized}
            onChange={(e) => setExternal((s) => ({ ...s, authorized: e.target.checked }))}
          />
          <span>J’autorise l’envoi du texte de cette convention au modèle de langage externe pour préremplir la fiche. Sans cette autorisation, le document ne quitte pas le portail et la fiche se renseigne à la main.</span>
        </label>
        {external.authorized ? (
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="mono-label">Justification de l’envoi</span>
            <input
              name="justification"
              maxLength={300}
              value={external.justification}
              onChange={(e) => setExternal((s) => ({ ...s, justification: e.target.value }))}
              className="field"
              placeholder="Ex. Saisie d’une convention de 30 pages, accord de la direction"
            />
            <span className="text-[12.5px] leading-[18px] text-stone">10 caractères au moins. L’autorisation et sa justification sont consignées au journal d’audit.</span>
          </label>
        ) : null}
        {notice ? <p role="status" className="border-l-2 border-blue pl-3 text-[13px] leading-[19px] text-ink-2">{notice}</p> : null}
      </div>
      <Field label="Communauté partenaire" htmlFor={`${id}-com`}>
        <select id={`${id}-com`} name="communityId" required value={v.communityId} onChange={(e) => set("communityId", e.target.value)} className="field">
          <option value="">Choisir une communauté…</option>
          {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <Field label="Titre ou objet" htmlFor={`${id}-titre`}>
        <input id={`${id}-titre`} name="title" required minLength={3} maxLength={200} value={v.title} onChange={(e) => set("title", e.target.value)} className="field" placeholder="Ex. Convention de mise à disposition de la salle de conférence" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Date de signature" htmlFor={`${id}-sign`}>
          <input id={`${id}-sign`} name="signedAt" type="date" value={v.signedAt} onChange={(e) => set("signedAt", e.target.value)} className="field" />
        </Field>
        <Field label="Date d'échéance" htmlFor={`${id}-fin`}>
          <input id={`${id}-fin`} name="endDate" type="date" min={v.signedAt || undefined} value={v.endDate} onChange={(e) => set("endDate", e.target.value)} className="field" />
        </Field>
      </div>
      <Field label="Statut" htmlFor={`${id}-statut`}>
        <select id={`${id}-statut`} name="status" value={v.status} onChange={(e) => set("status", e.target.value as ConventionStatus)} className="field">
          {CONVENTION_STATUSES.map((s) => <option key={s} value={s}>{CONVENTION_STATUS[s].label}</option>)}
        </select>
      </Field>
      <Field label="Résumé et engagements" htmlFor={`${id}-resume`}>
        <textarea id={`${id}-resume`} name="summary" rows={4} maxLength={4000} value={v.summary} onChange={(e) => set("summary", e.target.value)} className="field text-[14px]" />
      </Field>
      <FormError message={error} />
      <div className="border-t border-line pt-5">
        <button type="submit" disabled={busy || !v.communityId || v.title.trim().length < 3} className={buttonClass.primary}>
          {busy ? "Enregistrement…" : "Enregistrer la convention"}
        </button>
      </div>
    </form>
  );
}

function StatusSwitch({ convention }: { convention: Convention }) {
  const router = useRouter();
  const [pending, setPending] = useState<ConventionStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = pending ?? convention.status;
  async function change(status: ConventionStatus) {
    if (status === convention.status) return;
    setPending(status);
    setError(null);
    try {
      await sendJson(`/api/conventions/${encodeURIComponent(convention.id)}`, "PATCH", { status });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mise à jour impossible.");
    } finally {
      setPending(null);
    }
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div role="radiogroup" aria-label={`Statut de « ${convention.title} »`} className="flex flex-wrap border border-line">
        {CONVENTION_STATUSES.map((s) => {
          const active = s === current;
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={pending !== null}
              onClick={() => void change(s)}
              className={`h-9 flex-1 whitespace-nowrap px-3 text-[12.5px] font-semibold transition-colors ${active ? "bg-blue text-white" : "bg-white text-ink-2 hover:text-blue"}`}
            >
              {CONVENTION_STATUS[s].label}
            </button>
          );
        })}
      </div>
      {error ? <p role="alert" className="text-[12.5px] text-err">{error}</p> : null}
    </div>
  );
}

const FILTERS: (ConventionStatus | "")[] = ["", ...CONVENTION_STATUSES];

export function ConventionsBoard({ conventions, communities, today, openNew = false }: { conventions: Convention[]; communities: CommunityRef[]; today: string; openNew?: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<ConventionStatus | "">("");
  const [creating, setCreating] = useState(openNew);
  const byId = useMemo(() => new Map(communities.map((c) => [c.id, c])), [communities]);
  const alerts = useMemo(() => new Map(getExpiringConventions(conventions, communities, { today }).map((a) => [a.conventionId, a])), [conventions, communities, today]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f, f ? conventions.filter((c) => c.status === f).length : conventions.length])), [conventions]);
  const shown = filter ? conventions.filter((c) => c.status === filter) : conventions;

  const close = () => {
    setCreating(false);
    if (new URL(window.location.href).searchParams.has("nouvelle")) window.history.replaceState(null, "", "/conventions");
  };

  async function remove(c: Convention) {
    if (!window.confirm(`Retirer la convention « ${c.title} » du suivi ?`)) return;
    await sendJson(`/api/conventions/${encodeURIComponent(c.id)}`, "DELETE");
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-col gap-5 border-b border-line pb-3 md:flex-row md:items-end md:justify-between">
        <div role="tablist" aria-label="Filtrer par statut" className="flex gap-6 overflow-x-auto text-[14px] font-medium text-ink-2">
          {FILTERS.map((f) => {
            const active = f === filter;
            return (
              <button key={f || "toutes"} type="button" role="tab" aria-selected={active} onClick={() => setFilter(f)} className={`relative shrink-0 py-2 transition-colors hover:text-blue ${active ? "text-ink" : ""}`}>
                {f ? CONVENTION_STATUS[f].label : "Toutes"} <span className="tabular-nums text-[11px] text-stone">{counts[f]}</span>
                {active ? <motion.span layoutId="conv-filtre" transition={{ duration: 0.3, ease: EASE_OUT }} className="absolute inset-x-0 bottom-0 h-[2px] bg-blue" /> : null}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => setCreating(true)} className={`${buttonClass.primary} self-start md:self-auto`}>
          <Plus aria-hidden className="size-4" strokeWidth={2} /> Enregistrer une convention
        </button>
      </div>

      {conventions.length === 0 ? (
        <div className="mt-8 border border-dashed border-line-strong bg-white px-6 py-14 text-center">
          <p className="text-[17px] font-semibold text-ink">Aucune convention n’est enregistrée pour le moment.</p>
          <p className="mx-auto mt-2 max-w-[520px] text-[14.5px] leading-[23px] text-ink-2">
            Enregistrez chaque convention signée avec une communauté : son échéance sera suivie et signalée 60 jours avant son terme.
          </p>
          <button type="button" onClick={() => setCreating(true)} className={`${buttonClass.secondary} mt-6`}>Enregistrer la première convention</button>
        </div>
      ) : shown.length === 0 ? (
        <p className="mt-8 border border-dashed border-line-strong px-6 py-10 text-center text-[15px] text-stone">Aucune convention avec ce statut.</p>
      ) : (
        <ul className="mt-2">
          <AnimatePresence initial={false}>
            {shown.map((c) => {
              const community = byId.get(c.communityId);
              const alert = alerts.get(c.id);
              return (
                <motion.li
                  key={c.id}
                  id={c.id}
                  layout="position"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25, ease: EASE_OUT }}
                  className="scroll-mt-28 grid gap-4 border-b border-line py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-10"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <Status tone={CONVENTION_STATUS[c.status].tone}>{CONVENTION_STATUS[c.status].label}</Status>
                      {alert ? <Status tone={alert.severity === "critique" ? "err" : "warn"}>{alert.daysLeft >= 0 ? `Échéance J-${alert.daysLeft}` : "Échéance dépassée"}</Status> : null}
                      <span className="tabular-nums text-[11px] text-stone">{c.id}</span>
                    </div>
                    <h3 className="mt-2 text-[19px] font-bold leading-[27px]">{c.title}</h3>
                    <p className="mt-1 text-[14px] text-ink-2">
                      {community ? <Link href={`/communautes/${community.slug}`} className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:text-blue">{community.name}</Link> : "Communauté retirée"}
                      {c.signedAt ? ` · signée le ${formatDate(c.signedAt)}` : ""}
                      {c.endDate ? ` · échéance le ${formatDate(c.endDate)}` : ""}
                    </p>
                    {c.summary ? <p className="mt-3 max-w-[68ch] whitespace-pre-line text-[14.5px] leading-[23px] text-ink-2">{c.summary}</p> : null}
                  </div>
                  <div className="flex min-w-0 flex-col gap-3 lg:items-end">
                    <div className="w-full"><StatusSwitch convention={c} /></div>
                    <button type="button" onClick={() => void remove(c)} className="inline-flex items-center gap-1.5 self-start text-[13px] font-medium text-stone transition-colors hover:text-err lg:self-end">
                      <Trash2 aria-hidden className="size-3.5" strokeWidth={1.6} /> Retirer du suivi
                    </button>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      <AdminSheet open={creating} onClose={close} eyebrow="Conventions" title="Enregistrer une convention">
        <ConventionForm communities={communities} onSaved={close} />
      </AdminSheet>
    </>
  );
}
