import Link from "next/link";
import { Page, PageIntro, Panel } from "@/components/ui";
import { CONSENT_VERSION } from "@/lib/access/roles";
import { LOGIN_LOCK_MINUTES, LOGIN_MAX_FAILURES, SESSION_HOURS, SESSION_IDLE_MINUTES } from "@/lib/access/service";
import { BRAND, CONTACT } from "@/lib/brand";

export const metadata = { title: "Confidentialité et données personnelles" };

const text = "max-w-[72ch] text-[15px] leading-[25px] text-ink-2";
const list = `${text} flex flex-col gap-2`;

/** Information des personnes : qui voit quoi, quelles données sont traitées, sur quel accord, et comment exercer ses droits. */
export default function PrivacyPage() {
  return (
    <Page>
      <PageIntro
        eyebrow={`Confidentialité · version ${CONSENT_VERSION}`}
        title="Confidentialité et données personnelles"
        lead={`Ce que ${BRAND.name} enregistre, qui peut le consulter, et comment exercer vos droits auprès de l'${BRAND.institution}.`}
      />
      <div className="flex flex-col gap-12 pb-16">
        <Panel title="Qui voit quoi">
          <ul className={list}>
            <li><strong className="text-ink">Visiteur (sans compte)</strong> : la programmation publiée, la présentation des communautés partenaires, les effectifs relevés et les documents explicitement marqués « Public ». Aucune donnée personnelle, aucune convention, aucun document interne, aucune liste nominative.</li>
            <li><strong className="text-ink">Responsable de communauté</strong> : les communautés qui lui sont attribuées, leurs événements, leurs comptes rendus et leurs indicateurs. Ni les conventions, ni les documents confidentiels, ni les listes nominatives, ni les autres communautés.</li>
            <li><strong className="text-ink">Administration de l&apos;IFT</strong> : l&apos;ensemble du portail, dont les conventions, les documents confidentiels, les comptes et le journal d&apos;audit.</li>
          </ul>
          <p className={`${text} mt-4`}>Ces règles sont appliquées par le serveur à chaque requête : masquer un bouton ne tient jamais lieu de contrôle.</p>
        </Panel>

        <Panel title="Données enregistrées">
          <ul className={list}>
            <li><strong className="text-ink">Comptes</strong> : nom, adresse e-mail, rôle, communautés attribuées, date de dernière connexion. Le mot de passe n&apos;est jamais conservé : seule une empreinte non réversible (scrypt) l&apos;est.</li>
            <li><strong className="text-ink">Sessions</strong> : une empreinte du jeton de session, ses dates d&apos;ouverture et d&apos;expiration. Une session se ferme après {SESSION_IDLE_MINUTES / 60} heures d&apos;inactivité et au plus tard après {SESSION_HOURS} heures. Après {LOGIN_MAX_FAILURES} échecs de connexion, un compte est verrouillé {LOGIN_LOCK_MINUTES} minutes.</li>
            <li><strong className="text-ink">Journal d&apos;audit</strong> : identifiant du compte, rôle, action, ressource concernée, date, heure et résultat. Il ne contient ni mot de passe, ni contenu de document.</li>
            <li><strong className="text-ink">Référents des communautés</strong> : nom, fonction et coordonnées du référent, visibles de l&apos;administration et du responsable de la communauté seulement.</li>
            <li><strong className="text-ink">Feuilles de présence</strong> : nom, organisation et communauté des participants, lorsque la liste est importée. Elle n&apos;est lisible que par l&apos;administration ; seul l&apos;effectif est diffusé.</li>
          </ul>
        </Panel>

        <Panel title="Consentement">
          <ul className={list}>
            <li>Chaque titulaire d&apos;un compte donne son accord explicite, par une case non précochée, avant d&apos;exercer son rôle. L&apos;accord est horodaté ; il est redemandé si ce texte change.</li>
            <li>L&apos;import d&apos;une feuille de présence nominative exige que la personne qui l&apos;importe atteste que les participants ont été informés et ont consenti à l&apos;enregistrement de leur nom.</li>
            <li>Retirer son accord revient à demander la désactivation ou la suppression de son compte auprès de l&apos;administration.</li>
          </ul>
        </Panel>

        <Panel title="Assistant IA et Notion">
          <ul className={list}>
            <li>L&apos;assistant ne répond qu&apos;à partir des informations accessibles au rôle de la personne qui l&apos;interroge.</li>
            <li>Les conventions, les documents confidentiels et les coordonnées des référents ne sont jamais transmis au modèle de langage externe : les questions qui les concernent sont traitées par le moteur intégré au portail.</li>
            <li>L&apos;analyse d&apos;un document confidentiel par le modèle externe n&apos;est possible que sur autorisation explicite d&apos;un administrateur, accompagnée d&apos;une justification écrite, toutes deux consignées au journal.</li>
            <li>La synchronisation Notion ne porte que sur les fiches d&apos;événements et la présentation des communautés. Aucune convention, aucun document et aucune liste nominative n&apos;y sont envoyés.</li>
          </ul>
        </Panel>

        <Panel title="Vos droits">
          <p className={text}>
            Vous pouvez demander l&apos;accès à vos données, leur rectification ou leur suppression, ou vous opposer à leur traitement, en écrivant à{" "}
            <a href={`mailto:${CONTACT.email}`} className="font-semibold text-blue hover:text-blue-hover">{CONTACT.email}</a> ou à l&apos;adresse : {BRAND.institution}, {CONTACT.address}. Le titulaire d&apos;un compte retrouve ses informations sur la page{" "}
            <Link href="/compte" className="font-semibold text-blue hover:text-blue-hover">Mon compte</Link>.
          </p>
        </Panel>
      </div>
    </Page>
  );
}
