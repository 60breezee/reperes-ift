"use client";

import { Pencil, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { COMMUNITY_LINK_LABELS, PARTNERSHIP_STATUS } from "@/lib/labels";
import { COMMUNITY_LINK_KINDS, type Community, type CommunityLink, type CommunityLinkKind, type PartnershipStatus } from "@/lib/types";
import { AdminGate, AdminSheet } from "../admin";
import { buttonClass } from "../ui";
import { Field, FormError, sendJson } from "./fields";

const splitList = (text: string, separator: RegExp) => [...new Set(text.split(separator).map((x) => x.trim()).filter(Boolean))];

function initialState(community?: Community) {
  return {
    name: community?.name ?? "",
    domain: community?.domain ?? "",
    description: community?.description ?? "",
    website: community?.website ?? "",
    themes: (community?.themes ?? []).join(", "),
    publicEmail: community?.publicEmail ?? "",
    links: (community?.links ?? []).map((l) => ({ ...l })) as CommunityLink[],
    highlights: (community?.highlights ?? []).join("\n"),
    iftPartner: community?.iftPartner === true,
    contactName: community?.contactName ?? "",
    contactRole: community?.contactRole ?? "",
    contactEmail: community?.contactEmail ?? "",
    memberCount: typeof community?.memberCount === "number" ? String(community.memberCount) : "",
    partnershipStatus: (community?.partnershipStatus ?? "") as PartnershipStatus | "",
  };
}

/**
 * Ajout ou mise à jour d'une communauté. La partie « Présentation publique » alimente l'annuaire
 * et la fiche visibles de tous : elle est saisie par l'administration, qui en valide ainsi le contenu.
 * La partie « Suivi interne » (référent, effectif, état du partenariat) n'est jamais publiée.
 */
export function CommunityForm({ community, onSaved }: { community?: Community; onSaved: (c: Community) => void }) {
  const router = useRouter();
  const id = useId();
  const [v, setV] = useState(() => initialState(community));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((s) => ({ ...s, [k]: value }));
  const setLink = (i: number, patch: Partial<CommunityLink>) => set("links", v.links.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const themes = splitList(v.themes, /[,;\n]/);
      const highlights = splitList(v.highlights, /\n/);
      const links = v.links.map((l) => ({ kind: l.kind, url: l.url.trim() })).filter((l) => l.url);
      const body = {
        name: v.name.trim(),
        domain: v.domain.trim(),
        description: v.description.trim(),
        website: v.website.trim() || null,
        themes: themes.length ? themes : null,
        publicEmail: v.publicEmail.trim() || null,
        links: links.length ? links : null,
        highlights: highlights.length ? highlights : null,
        iftPartner: v.iftPartner,
        contactName: v.contactName.trim() || null,
        contactRole: v.contactRole.trim() || null,
        contactEmail: v.contactEmail.trim() || null,
        memberCount: v.memberCount.trim() === "" ? null : Number(v.memberCount),
        partnershipStatus: v.partnershipStatus || null,
      };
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

      <div role="group" aria-labelledby={`${id}-public`} className="flex flex-col gap-5 border-t border-line pt-5">
        <h3 id={`${id}-public`} className="text-[15px] font-bold leading-[22px] text-ink">Présentation publique</h3>
        <p className="-mt-3 text-[12.5px] leading-[18px] text-stone">Ces informations paraissent dans l&apos;annuaire et sur la fiche, visibles de tous. N&apos;y portez que ce que la communauté publie elle-même : aucune coordonnée personnelle.</p>
        <Field label="Technologies et thématiques (facultatif)" hint="Séparées par des virgules. Elles servent de filtres dans l'annuaire. Ex. No-code, Design, IA générative." htmlFor={`${id}-themes`}>
          <input id={`${id}-themes`} name="themes" maxLength={500} value={v.themes} onChange={(e) => set("themes", e.target.value)} className="field" />
        </Field>
        <Field label="Site ou page publique (facultatif)" htmlFor={`${id}-lien`}>
          <input id={`${id}-lien`} name="website" type="url" value={v.website} onChange={(e) => set("website", e.target.value)} className="field" placeholder="https://" />
        </Field>
        <Field label="Adresse de contact publique (facultatif)" hint="Adresse générique de la communauté, distincte de celle de son référent." htmlFor={`${id}-mail`}>
          <input id={`${id}-mail`} name="publicEmail" type="email" maxLength={200} value={v.publicEmail} onChange={(e) => set("publicEmail", e.target.value)} className="field" />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="mono-label">Réseaux sociaux (facultatif)</span>
          {v.links.map((link, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)_auto] items-center gap-2">
              <select aria-label={`Réseau ${i + 1}`} value={link.kind} onChange={(e) => setLink(i, { kind: e.target.value as CommunityLinkKind })} className="field">
                {COMMUNITY_LINK_KINDS.map((k) => <option key={k} value={k}>{COMMUNITY_LINK_LABELS[k]}</option>)}
              </select>
              <input aria-label={`Adresse du réseau ${i + 1}`} type="url" required value={link.url} onChange={(e) => setLink(i, { url: e.target.value })} className="field" placeholder="https://" />
              <button type="button" aria-label={`Retirer le réseau ${i + 1}`} onClick={() => set("links", v.links.filter((_, j) => j !== i))} className="grid size-11 place-items-center rounded-card border border-line text-ink-2 transition-colors hover:border-err hover:text-err">
                <X aria-hidden className="size-4" strokeWidth={1.8} />
              </button>
            </div>
          ))}
          {v.links.length < 10 ? (
            <button type="button" onClick={() => set("links", [...v.links, { kind: "linkedin", url: "" }])} className="inline-flex h-10 items-center gap-2 self-start text-[13.5px] font-semibold text-blue hover:text-blue-hover">
              <Plus aria-hidden className="size-4" strokeWidth={2} /> Ajouter un réseau
            </button>
          ) : null}
        </div>
        <Field label="Réalisations et collaborations confirmées (facultatif)" hint="Une par ligne. N'indiquez que des faits confirmés." htmlFor={`${id}-faits`}>
          <textarea id={`${id}-faits`} name="highlights" rows={4} maxLength={4000} value={v.highlights} onChange={(e) => set("highlights", e.target.value)} className="field text-[14px]" />
        </Field>
        <label className="flex items-start gap-2.5 text-[13.5px] leading-[20px] text-ink-2">
          <input type="checkbox" name="iftPartner" className="mt-0.5 accent-[var(--blue)]" checked={v.iftPartner} onChange={(e) => set("iftPartner", e.target.checked)} />
          <span>
            <strong className="text-ink">Partenariat avec l&apos;IFT officiellement validé.</strong> Cochée, la mention « Partenaire de l&apos;IFT » paraît sur la fiche publique ; sinon, aucun statut de partenariat n&apos;est affiché au public.
          </span>
        </label>
      </div>

      <div role="group" aria-labelledby={`${id}-interne`} className="flex flex-col gap-5 border-t border-line pt-5">
        <h3 id={`${id}-interne`} className="text-[15px] font-bold leading-[22px] text-ink">Suivi interne</h3>
        <p className="-mt-3 text-[12.5px] leading-[18px] text-stone">
          Réservé à l&apos;administration de l&apos;IFT et au responsable de la communauté : ces informations ne paraissent ni dans l&apos;annuaire ni sur la fiche publique. N&apos;enregistrez le référent qu&apos;avec son accord, et seulement ses coordonnées professionnelles.
        </p>
        <Field label="Nom du référent (facultatif)" htmlFor={`${id}-referent`}>
          <input id={`${id}-referent`} name="contactName" maxLength={120} autoComplete="off" value={v.contactName} onChange={(e) => set("contactName", e.target.value)} className="field" />
        </Field>
        <Field label="Fonction du référent (facultatif)" hint="Ex. Présidente, Coordinateur." htmlFor={`${id}-fonction`}>
          <input id={`${id}-fonction`} name="contactRole" maxLength={120} autoComplete="off" value={v.contactRole} onChange={(e) => set("contactRole", e.target.value)} className="field" />
        </Field>
        <Field label="Adresse e-mail du référent (facultatif)" htmlFor={`${id}-referent-mail`}>
          <input id={`${id}-referent-mail`} name="contactEmail" type="email" maxLength={200} autoComplete="off" value={v.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} className="field" />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nombre de membres (facultatif)" hint="Effectif déclaré par la communauté." htmlFor={`${id}-membres`}>
            <input id={`${id}-membres`} name="memberCount" type="number" inputMode="numeric" min={0} step={1} value={v.memberCount} onChange={(e) => set("memberCount", e.target.value)} className="field" />
          </Field>
          <Field label="Suivi du partenariat (facultatif)" htmlFor={`${id}-suivi`}>
            <select id={`${id}-suivi`} name="partnershipStatus" value={v.partnershipStatus} onChange={(e) => set("partnershipStatus", e.target.value as PartnershipStatus | "")} className="field">
              <option value="">Non renseigné</option>
              {(Object.keys(PARTNERSHIP_STATUS) as PartnershipStatus[]).map((k) => <option key={k} value={k}>{PARTNERSHIP_STATUS[k].label}</option>)}
            </select>
          </Field>
        </div>
      </div>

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
