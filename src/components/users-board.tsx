"use client";

import { KeyRound, LogOut, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ACCOUNT_ROLES, PASSWORD_MIN_LENGTH, ROLE_LABELS, type AccountRole } from "@/lib/access/roles";
import { formatDateTime } from "@/lib/dates";
import type { PublicUser } from "@/lib/repository/access-types";
import { AdminSheet } from "./admin";
import { ConfirmDeleteButton } from "./confirm-delete";
import { Field, FormError, sendJson } from "./forms/fields";
import { Status, buttonClass } from "./ui";

type CommunityRef = { id: string; name: string };

const PASSWORD_HINT = `Provisoire, ${PASSWORD_MIN_LENGTH} caractères au moins. Transmettez-le au titulaire par un canal sûr : il devra le remplacer à sa première connexion.`;

function CommunityChoice({ communities, value, onChange }: { communities: CommunityRef[]; value: string[]; onChange: (ids: string[]) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mono-label mb-1.5">Communautés attribuées</legend>
      <div className="grid max-h-52 gap-x-4 gap-y-1 overflow-y-auto border border-line p-3 sm:grid-cols-2">
        {communities.map((c) => (
          <label key={c.id} className="flex items-start gap-2.5 py-1 text-[13.5px] leading-[20px] text-ink-2">
            <input type="checkbox" className="mt-0.5 accent-[var(--blue)]" checked={value.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((x) => x !== c.id))} />
            <span className="min-w-0">{c.name}</span>
          </label>
        ))}
      </div>
      <p className="text-[12.5px] leading-[18px] text-stone">Le responsable ne voit et ne modifie que ces communautés et leurs événements.</p>
    </fieldset>
  );
}

function RoleSelect({ id, value, onChange }: { id: string; value: AccountRole; onChange: (role: AccountRole) => void }) {
  return (
    <select id={id} name="role" value={value} onChange={(e) => onChange(e.target.value as AccountRole)} className="field">
      {ACCOUNT_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
    </select>
  );
}

function CreateUserForm({ communities, onSaved }: { communities: CommunityRef[]; onSaved: () => void }) {
  const router = useRouter();
  const id = useId();
  const [v, setV] = useState({ name: "", email: "", role: "COMMUNITY_MANAGER" as AccountRole, communityIds: [] as string[], password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const incomplete = v.name.trim().length < 2 || !v.email.trim() || v.password.length < PASSWORD_MIN_LENGTH || (v.role === "COMMUNITY_MANAGER" && !v.communityIds.length);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await sendJson("/api/users", "POST", { name: v.name.trim(), email: v.email.trim(), role: v.role, communityIds: v.role === "COMMUNITY_MANAGER" ? v.communityIds : [], password: v.password });
      router.refresh();
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label="Créer un compte" autoComplete="off">
      <Field label="Nom" htmlFor={`${id}-nom`}>
        <input id={`${id}-nom`} name="name" required minLength={2} maxLength={120} value={v.name} onChange={(e) => setV((s) => ({ ...s, name: e.target.value }))} className="field" />
      </Field>
      <Field label="Adresse e-mail" hint="Identifiant de connexion du titulaire." htmlFor={`${id}-email`}>
        <input id={`${id}-email`} name="email" type="email" required maxLength={254} autoComplete="off" value={v.email} onChange={(e) => setV((s) => ({ ...s, email: e.target.value }))} className="field" />
      </Field>
      <Field label="Rôle" htmlFor={`${id}-role`}>
        <RoleSelect id={`${id}-role`} value={v.role} onChange={(role) => setV((s) => ({ ...s, role }))} />
      </Field>
      {v.role === "COMMUNITY_MANAGER" ? <CommunityChoice communities={communities} value={v.communityIds} onChange={(communityIds) => setV((s) => ({ ...s, communityIds }))} /> : null}
      <Field label="Mot de passe provisoire" hint={PASSWORD_HINT} htmlFor={`${id}-mdp`}>
        <input id={`${id}-mdp`} name="password" type="text" required minLength={PASSWORD_MIN_LENGTH} maxLength={200} autoComplete="off" value={v.password} onChange={(e) => setV((s) => ({ ...s, password: e.target.value }))} className="field" />
      </Field>
      <FormError message={error} />
      <div className="border-t border-line pt-5">
        <button type="submit" disabled={busy || incomplete} className={buttonClass.primary}>{busy ? "Création…" : "Créer le compte"}</button>
      </div>
    </form>
  );
}

function EditUserForm({ user, self, communities, onSaved }: { user: PublicUser; self: boolean; communities: CommunityRef[]; onSaved: () => void }) {
  const router = useRouter();
  const id = useId();
  const [v, setV] = useState({ name: user.name, role: user.role, communityIds: user.communityIds, active: user.active, password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function patch(body: Record<string, unknown>, success: string | null) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await sendJson(`/api/users/${encodeURIComponent(user.id)}`, "PATCH", body);
      router.refresh();
      if (success) setNotice(success);
      else onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void patch({ name: v.name.trim(), role: v.role, communityIds: v.role === "COMMUNITY_MANAGER" ? v.communityIds : [], active: v.active }, null);
        }}
        className="flex flex-col gap-5"
        aria-label="Modifier le compte"
      >
        <p className="break-all text-[14px] text-ink-2">{user.email}</p>
        <Field label="Nom" htmlFor={`${id}-nom`}>
          <input id={`${id}-nom`} name="name" required minLength={2} maxLength={120} value={v.name} onChange={(e) => setV((s) => ({ ...s, name: e.target.value }))} className="field" />
        </Field>
        <Field label="Rôle" hint={self ? "Vous ne pouvez pas retirer vos propres droits d'administration." : "Un changement de rôle ferme les sessions ouvertes du compte."} htmlFor={`${id}-role`}>
          <RoleSelect id={`${id}-role`} value={v.role} onChange={(role) => setV((s) => ({ ...s, role }))} />
        </Field>
        {v.role === "COMMUNITY_MANAGER" ? <CommunityChoice communities={communities} value={v.communityIds} onChange={(communityIds) => setV((s) => ({ ...s, communityIds }))} /> : null}
        <label className="flex items-start gap-2.5 text-[13.5px] leading-[20px] text-ink-2">
          <input name="active" type="checkbox" className="mt-0.5 accent-[var(--blue)]" checked={v.active} disabled={self} onChange={(e) => setV((s) => ({ ...s, active: e.target.checked }))} />
          Compte actif. Désactiver un compte ferme ses sessions et interdit toute nouvelle connexion, sans effacer son historique.
        </label>
        <div>
          <button type="submit" disabled={busy || v.name.trim().length < 2 || (v.role === "COMMUNITY_MANAGER" && !v.communityIds.length)} className={buttonClass.primary}>
            {busy ? "Enregistrement…" : "Enregistrer les modifications"}
          </button>
        </div>
      </form>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void patch({ password: v.password }, "Mot de passe provisoire enregistré : les sessions du compte sont fermées.").then(() => setV((s) => ({ ...s, password: "" })));
        }}
        className="flex flex-col gap-4 border-t border-line pt-6"
        aria-label="Réinitialiser le mot de passe"
        autoComplete="off"
      >
        <Field label="Nouveau mot de passe provisoire" hint={PASSWORD_HINT} htmlFor={`${id}-mdp`}>
          <input id={`${id}-mdp`} name="password" type="text" minLength={PASSWORD_MIN_LENGTH} maxLength={200} autoComplete="off" value={v.password} onChange={(e) => setV((s) => ({ ...s, password: e.target.value }))} className="field" />
        </Field>
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={busy || v.password.length < PASSWORD_MIN_LENGTH} className={buttonClass.secondary}>
            <KeyRound aria-hidden className="size-4" strokeWidth={1.6} /> Réinitialiser le mot de passe
          </button>
          <button type="button" disabled={busy} onClick={() => void patch({ revokeSessions: true }, "Sessions du compte fermées.")} className={buttonClass.secondary}>
            <LogOut aria-hidden className="size-4" strokeWidth={1.6} /> Fermer ses sessions
          </button>
        </div>
      </form>

      <FormError message={error} />
      {notice ? <p role="status" className="border-l-2 border-ok pl-3 text-[13.5px] text-ok">{notice}</p> : null}

      {self ? null : (
        <div className="border-t border-line pt-6">
          <ConfirmDeleteButton
            url={`/api/users/${encodeURIComponent(user.id)}`}
            name={user.name}
            consequence="Le compte et ses sessions seront supprimés. Les entrées du journal d'audit qui le concernent sont conservées."
            onDeleted={onSaved}
          />
        </div>
      )}
    </div>
  );
}

/** Comptes du portail : création, rôle, communautés attribuées, activation, mot de passe provisoire, sessions. */
export function UsersBoard({ users, communities, selfId }: { users: PublicUser[]; communities: CommunityRef[]; selfId: string | null }) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PublicUser | null>(null);
  const names = new Map(communities.map((c) => [c.id, c.name]));

  return (
    <>
      <div className="flex justify-end border-b border-line pb-3">
        <button type="button" onClick={() => setCreating(true)} className={buttonClass.primary}>
          <Plus aria-hidden className="size-4" strokeWidth={2} /> Créer un compte
        </button>
      </div>
      <ul className="mb-16">
        {users.map((u) => {
          const waiting = !u.consentAt ? "Accord en attente" : u.mustChangePassword ? "Mot de passe provisoire" : null;
          return (
            <li key={u.id} className="grid gap-3 border-b border-line py-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-8">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <Status tone={u.role === "ADMIN_IFT" ? "info" : "neutral"}>{ROLE_LABELS[u.role]}</Status>
                  {u.active ? null : <Status tone="err">Désactivé</Status>}
                  {u.active && waiting ? <Status tone="warn">{waiting}</Status> : null}
                  {u.id === selfId ? <Status tone="ok">Votre compte</Status> : null}
                </div>
                <h2 className="mt-1.5 text-[18px] font-bold leading-[26px]">{u.name}</h2>
                <p className="break-all text-[14px] text-ink-2">{u.email}</p>
                {u.role === "COMMUNITY_MANAGER" ? (
                  <p className="mt-1 text-[13.5px] leading-[21px] text-ink-2">
                    Communautés : {u.communityIds.map((c) => names.get(c) ?? "communauté retirée").join(", ") || "aucune"}
                  </p>
                ) : null}
                <p className="mt-1 text-[12.5px] text-stone">
                  Créé le {formatDateTime(u.createdAt)} · {u.lastLoginAt ? `dernière connexion le ${formatDateTime(u.lastLoginAt)}` : "jamais connecté"}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(u)} className={`${buttonClass.secondary} self-start md:self-auto`}>
                <Pencil aria-hidden className="size-4" strokeWidth={1.6} /> Gérer
              </button>
            </li>
          );
        })}
      </ul>

      <AdminSheet open={creating} onClose={() => setCreating(false)} eyebrow="Comptes" title="Créer un compte">
        <CreateUserForm communities={communities} onSaved={() => setCreating(false)} />
      </AdminSheet>
      <AdminSheet open={editing !== null} onClose={() => setEditing(null)} eyebrow="Comptes · gestion" title={editing?.name ?? "Compte"}>
        {editing ? <EditUserForm key={editing.id} user={editing} self={editing.id === selfId} communities={communities} onSaved={() => setEditing(null)} /> : null}
      </AdminSheet>
    </>
  );
}
