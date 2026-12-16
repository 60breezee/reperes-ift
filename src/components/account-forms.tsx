"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { PASSWORD_MIN_LENGTH } from "@/lib/access/roles";
import { Field, FormError, sendJson } from "./forms/fields";
import { buttonClass } from "./ui";

/** Consentement explicite du titulaire : case à cocher non précochée, accord horodaté côté serveur. */
export function ConsentForm() {
  const router = useRouter();
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await sendJson("/api/auth/consent", "POST", { accept });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label="Conditions d'utilisation du compte">
      <ul className="flex flex-col gap-2 text-[14.5px] leading-[23px] text-ink-2">
        <li>— Votre nom, votre adresse e-mail et votre rôle sont enregistrés pour vous donner accès au portail.</li>
        <li>— Vos connexions et vos actions sensibles (consultation d&apos;une convention, création, modification, suppression) sont consignées dans un journal d&apos;audit lu par l&apos;administration de l&apos;IFT.</li>
        <li>— Votre compte est personnel : son mot de passe ne se partage pas.</li>
        <li>— Les informations confidentielles consultées ne sont ni copiées ni diffusées hors de l&apos;Institut.</li>
      </ul>
      <label className="flex items-start gap-2.5 text-[14.5px] leading-[22px] text-ink">
        <input name="accept" type="checkbox" className="mt-1 accent-[var(--blue)]" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
        <span>
          J&apos;ai lu la page <Link href="/confidentialite" className="font-semibold text-blue underline underline-offset-2">Confidentialité et données personnelles</Link> et j&apos;accepte ce traitement de mes données.
        </span>
      </label>
      <FormError message={error} />
      <div>
        <button type="submit" disabled={busy || !accept} className={buttonClass.primary}>{busy ? "Enregistrement…" : "Donner mon accord"}</button>
      </div>
    </form>
  );
}

/** Changement du mot de passe par le titulaire ; ses autres sessions sont fermées. */
export function PasswordForm({ provisional }: { provisional: boolean }) {
  const router = useRouter();
  const id = useId();
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const mismatch = v.confirm.length > 0 && v.confirm !== v.next;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (v.next !== v.confirm) return setError("Les deux saisies du nouveau mot de passe diffèrent.");
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await sendJson("/api/auth/password", "POST", { current: v.current, next: v.next });
      setV({ current: "", next: "", confirm: "" });
      setDone(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex max-w-[520px] flex-col gap-5" aria-label="Changer de mot de passe">
      <Field label={provisional ? "Mot de passe provisoire" : "Mot de passe actuel"} htmlFor={`${id}-actuel`}>
        <input id={`${id}-actuel`} name="current" type="password" required autoComplete="current-password" value={v.current} onChange={(e) => setV((s) => ({ ...s, current: e.target.value }))} className="field" />
      </Field>
      <Field label="Nouveau mot de passe" hint={`${PASSWORD_MIN_LENGTH} caractères au moins, différent de votre nom et de votre adresse e-mail. Une phrase de plusieurs mots convient très bien.`} htmlFor={`${id}-nouveau`}>
        <input id={`${id}-nouveau`} name="next" type="password" required minLength={PASSWORD_MIN_LENGTH} maxLength={200} autoComplete="new-password" value={v.next} onChange={(e) => setV((s) => ({ ...s, next: e.target.value }))} className="field" />
      </Field>
      <Field label="Confirmer le nouveau mot de passe" htmlFor={`${id}-confirmer`}>
        <input id={`${id}-confirmer`} name="confirm" type="password" required autoComplete="new-password" aria-invalid={mismatch || undefined} value={v.confirm} onChange={(e) => setV((s) => ({ ...s, confirm: e.target.value }))} className="field" />
        {mismatch ? <p role="alert" className="text-[12.5px] text-err">Les deux saisies diffèrent.</p> : null}
      </Field>
      <FormError message={error} />
      {done ? <p role="status" className="border-l-2 border-ok pl-3 text-[13.5px] text-ok">Mot de passe modifié. Vos autres sessions ont été fermées.</p> : null}
      <div>
        <button type="submit" disabled={busy || !v.current || v.next.length < PASSWORD_MIN_LENGTH || v.next !== v.confirm} className={buttonClass.primary}>
          {busy ? "Enregistrement…" : "Changer de mot de passe"}
        </button>
      </div>
    </form>
  );
}
