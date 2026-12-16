import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { ROLE_LABELS, type Actor } from "@/lib/access/roles";
import { Page, PageIntro, buttonClass } from "./ui";

/**
 * Page affichée à la place d'un contenu hors du périmètre du demandeur. Aucune donnée de la
 * ressource n'est rendue : seul l'intitulé de la rubrique est repris.
 */
export function Restricted({
  actor,
  eyebrow,
  title,
  lead,
  path,
  exit = { href: "/", label: "Tableau de bord" },
}: {
  actor: Actor;
  eyebrow: string;
  title: string;
  lead: string;
  /** Adresse de la page demandée : la connexion y ramène. */
  path: string;
  exit?: { href: string; label: string };
}) {
  const anonymous = !actor.userId;
  return (
    <Page>
      <PageIntro eyebrow={`${eyebrow} · accès réservé`} title={title} lead={lead} />
      <div className="mb-16 flex max-w-[640px] flex-col gap-5 border-l-2 border-blue pl-5" data-testid="acces-reserve">
        <p className="flex items-start gap-3 text-[15px] leading-[24px] text-ink-2">
          <LockKeyhole aria-hidden className="mt-1 size-4 shrink-0 text-blue" strokeWidth={1.8} />
          <span>
            {anonymous
              ? "Connectez-vous avec un compte autorisé pour consulter cette rubrique."
              : actor.pending
                ? "Terminez d'abord l'activation de votre compte."
                : `Votre compte (${ROLE_LABELS[actor.role]}) n'a pas accès à cette rubrique.`}
          </span>
        </p>
        <div className="flex flex-wrap gap-3">
          {anonymous ? (
            <Link href={`/connexion?retour=${encodeURIComponent(path)}`} className={buttonClass.primary}>Se connecter</Link>
          ) : actor.pending ? (
            <Link href="/compte" className={buttonClass.primary}>Activer mon compte</Link>
          ) : null}
          <Link href={exit.href} className={buttonClass.secondary}>{exit.label}</Link>
        </div>
      </div>
    </Page>
  );
}
