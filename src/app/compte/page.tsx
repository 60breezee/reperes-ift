import Link from "next/link";
import { redirect } from "next/navigation";
import { ConsentForm, PasswordForm } from "@/components/account-forms";
import { Meta, Page, PageIntro, Panel } from "@/components/ui";
import { ROLE_LABELS } from "@/lib/access/roles";
import { SESSION_HOURS, SESSION_IDLE_MINUTES } from "@/lib/access/service";
import { getSession } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mon compte", robots: { index: false, follow: false } };

/** Compte du titulaire : activation (accord, puis mot de passe personnel), identité, changement de mot de passe. */
export default async function AccountPage() {
  const { user, actor, session } = await getSession();
  if (!user) redirect("/connexion?retour=/compte");
  const communities = user.role === "COMMUNITY_MANAGER" ? (await (await getRepository()).listCommunities()).filter((c) => user.communityIds.includes(c.id)) : [];

  return (
    <Page>
      <PageIntro
        eyebrow={`Mon compte · ${ROLE_LABELS[user.role]}`}
        title={actor.pending ? "Activer votre compte" : "Mon compte"}
        lead={
          actor.pending === "consent"
            ? "Première étape sur deux : donnez votre accord au traitement des données de votre compte. Vos droits sont suspendus jusque-là."
            : actor.pending === "password"
              ? "Dernière étape : remplacez le mot de passe provisoire qui vous a été remis par un mot de passe que vous seul connaissez."
              : "Votre identité sur le portail, vos droits et le changement de votre mot de passe."
        }
      />

      <div className="grid grid-cols-2 border-t border-line md:grid-cols-4">
        <Meta label="Nom">{user.name}</Meta>
        <Meta label="Adresse e-mail"><span className="break-all">{user.email}</span></Meta>
        <Meta label="Rôle">{ROLE_LABELS[user.role]}</Meta>
        <Meta label="Session">{session ? `ouverte le ${formatDateTime(session.createdAt)}` : "—"}</Meta>
      </div>

      <div className="mt-12 flex flex-col gap-12 pb-16">
        {actor.pending === "consent" ? (
          <Panel title="Conditions d'utilisation de votre compte">
            <ConsentForm />
          </Panel>
        ) : null}

        {actor.pending === "password" ? (
          <Panel title="Choisir votre mot de passe">
            <PasswordForm provisional />
          </Panel>
        ) : null}

        {actor.pending ? null : (
          <>
            <Panel title="Vos droits">
              {user.role === "ADMIN_IFT" ? (
                <p className="max-w-[68ch] text-[15px] leading-[25px] text-ink-2">
                  Accès complet : toutes les communautés, les événements, les conventions, les documents confidentiels, l&apos;assistant et les bilans, la synchronisation Notion, la{" "}
                  <Link href="/comptes" className="font-semibold text-blue hover:text-blue-hover">gestion des comptes</Link> et le{" "}
                  <Link href="/journal" className="font-semibold text-blue hover:text-blue-hover">journal d&apos;audit</Link>.
                </p>
              ) : (
                <div className="flex max-w-[68ch] flex-col gap-3 text-[15px] leading-[25px] text-ink-2">
                  <p>Vous consultez et mettez à jour les communautés qui vous sont attribuées : leurs événements, leurs comptes rendus et leurs indicateurs. Les conventions et les documents confidentiels restent réservés à l&apos;administration de l&apos;IFT.</p>
                  {communities.length ? (
                    <ul className="border-t border-line">
                      {communities.map((c) => (
                        <li key={c.id} className="border-b border-line py-2.5">
                          <Link href={`/communautes/${c.slug}`} className="font-semibold text-ink hover:text-blue">{c.name}</Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="border-l-2 border-warn pl-4 text-warn">Aucune communauté n&apos;est encore attribuée à votre compte. Adressez-vous à l&apos;administration de l&apos;IFT.</p>
                  )}
                </div>
              )}
            </Panel>
            <Panel title="Changer de mot de passe">
              <PasswordForm provisional={false} />
            </Panel>
            <Panel title="Vos données">
              <p className="max-w-[68ch] text-[15px] leading-[25px] text-ink-2">
                Accord donné le {user.consentAt ? formatDateTime(user.consentAt) : "—"} (version {user.consentVersion ?? "—"}). Une session se ferme après {SESSION_IDLE_MINUTES / 60} heures d&apos;inactivité, et au plus tard après {SESSION_HOURS} heures. Pour rectifier ou faire supprimer vos données, voir la page{" "}
                <Link href="/confidentialite" className="font-semibold text-blue hover:text-blue-hover">Confidentialité et données personnelles</Link>.
              </p>
            </Panel>
          </>
        )}
      </div>
    </Page>
  );
}
