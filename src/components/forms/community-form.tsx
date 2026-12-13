"use client";

import { AdminSheet } from "../admin";
import { Pencil, Plus } from "lucide-react";
import { AdminGate } from "../admin";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { Community } from "@/lib/types";
import { buttonClass } from "../ui";
import { Field, FormError, sendJson } from "./fields";

/** Ajout ou mise à jour d'une communauté : nom, secteur, description et lien facultatif. */
export function CommunityForm({ community, onSaved }: { community?: Community; onSaved: (c: Community) => void }) {
  const router = useRouter();
  const id = useId();
  const [v, setV] = useState(() =>
    community
      ? { name: community.name, domain: community.domain, description: community.description, website: community.website ?? "" }
      : { name: "", domain: "", description: "", website: "" },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof v, value: string) => setV((s) => ({ ...s, [k]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { name: v.name.trim(), domain: v.domain.trim(), description: v.description.trim(), website: v.website.trim() || null };
      const res = community
        ? await sendJson<{ community: Community }>(`/api/communities/${encodeURIComponent(community.id)}`, "PATCH", body)
        : await sendJson<{ community: Community }>("/api/communities", "POST", body);
      router.refresh();
      onSaved(res.community);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label={community ? "Modifier la communauté" : "Ajouter une communauté"}>
      <Field label="Nom" htmlFor={`${id}-nom`}>
        <input id={`${id}-nom`} name="name" required minLength={2} maxLength={160} value={v.name} onChange={(e) => set("name", e.target.value)} className="field" />
      </Field>
      <Field label="Type ou secteur" hint="Ex. Numérique, Design, Culture. Les domaines numérique, design, données ou IA sont comptés comme communautés tech." htmlFor={`${id}-secteur`}>
        <input id={`${id}-secteur`} name="domain" required minLength={2} maxLength={120} value={v.domain} onChange={(e) => set("domain", e.target.value)} className="field" />
      </Field>
      <Field label="Description" htmlFor={`${id}-desc`}>
        <textarea id={`${id}-desc`} name="description" rows={4} maxLength={2000} value={v.description} onChange={(e) => set("description", e.target.value)} className="field text-[14px]" />
      </Field>
      <Field label="Site ou page publique (facultatif)" htmlFor={`${id}-lien`}>
        <input id={`${id}-lien`} name="website" type="url" value={v.website} onChange={(e) => set("website", e.target.value)} className="field" placeholder="https://" />
      </Field>
      <FormError message={error} />
      <div className="border-t border-line pt-5">
        <button type="submit" disabled={busy || v.name.trim().length < 2 || v.domain.trim().length < 2} className={buttonClass.primary}>
          {busy ? "Enregistrement…" : community ? "Enregistrer les modifications" : "Ajouter la communauté"}
        </button>
      </div>
    </form>
  );
}

export function NewCommunityButton({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <>
      <AdminGate>
        <button type="button" onClick={() => setOpen(true)} className={buttonClass.primary}>
          <Plus aria-hidden className="size-4" strokeWidth={2} /> Ajouter une communauté
        </button>
      </AdminGate>
      <AdminSheet open={open} onClose={() => setOpen(false)} eyebrow="Communautés" title="Ajouter une communauté">
        <CommunityForm onSaved={() => setOpen(false)} />
      </AdminSheet>
    </>
  );
}

export function EditCommunityButton({ community }: { community: Community }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <AdminGate>
        <button type="button" onClick={() => setOpen(true)} className={buttonClass.secondary}>
          <Pencil aria-hidden className="size-4" strokeWidth={1.6} /> Modifier
        </button>
      </AdminGate>
      <AdminSheet open={open} onClose={() => setOpen(false)} eyebrow="Communautés · mise à jour" title="Modifier la communauté">
        <CommunityForm community={community} onSaved={() => setOpen(false)} />
      </AdminSheet>
    </>
  );
}
