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
            <li><strong className="text-ink">Visiteur (sans compte)</strong> : la programmation publiée, la présentation publique des communautés (domaines, thématiques, contacts et réseaux que la communauté destine au public), les effectifs relevés et les documents explicitement marqués « Public ». Aucune convention, aucun document interne, aucune liste nominative, aucune coordonnée privée ; le nom d&apos;un intervenant n&apos;y paraît qu&apos;avec son accord.</li>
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
            <li><strong className="text-ink">Présentation publique des communautés</strong> : thématiques, site, adresse de contact et réseaux sociaux de la structure, saisis par l&apos;administration de l&apos;IFT après validation. Il s&apos;agit de coordonnées d&apos;organisation, non de personnes. La mention « Partenaire de l&apos;IFT » n&apos;apparaît que pour un partenariat officiellement validé.</li>
            <li><strong className="text-ink">Intervenants</strong> : nom et fonction des personnes qui interviennent lors d&apos;un événement. Ils restent dans la fiche de travail tant que la personne n&apos;a pas donné son accord à leur publication.</li>
            <li><strong className="text-ink">Feuilles de présence</strong> : nom, organisation et communauté des participants, lorsque la liste est importée. Elle n&apos;est lisible que par l&apos;administration ; seul l&apos;effectif est diffusé.</li>
          </ul>
        </Panel>

        <Panel title="Consentement">
          <ul className={list}>
            <li>Chaque titulaire d&apos;un compte donne son accord explicite, par une case non précochée, avant d&apos;exercer son rôle. L&apos;accord est horodaté ; il est redemandé si ce texte change.</li>
            <li>L&apos;import d&apos;une feuille de présence nominative exige que la personne qui l&apos;importe atteste que les participants ont été informés et ont consenti à l&apos;enregistrement de leur nom.</li>
            <li>Le nom et la fonction d&apos;un intervenant ne sont publiés sur la page d&apos;un événement que si la personne y a consenti explicitement ; l&apos;accord est enregistré intervenant par intervenant, et le journal en garde la trace (des effectifs, jamais des noms). Sur simple demande, le nom est retiré de la page publique ou supprimé de la fiche.</li>
            <li>Retirer son accord revient à demander la désactivation ou la suppression de son compte auprès de l&apos;administration.</li>
          </ul>
        </Panel>

        <Panel title="Assistant IA et Notion">
          <ul className={list}>
            <li>L&apos;assistant ne répond qu&apos;à partir des informations accessibles au rôle de la personne qui l&apos;interroge.</li>
            <li>Les conventions, les documents confidentiels et les coordonnées des référents ne sont jamais transmis au modèle de langage externe : les questions qui les concernent sont traitées par le moteur intégré au portail.</li>
            <li>L&apos;analyse d&apos;un document confidentiel par le modèle externe n&apos;est possible que sur autorisation explicite d&apos;un administrateur, accompagnée d&apos;une justification écrite, toutes deux consignées au journal.</li>
            <li>La synchronisation Notion ne porte que sur les fiches d&apos;événements et la présentation des communautés. Aucune convention, aucun document, aucune liste nominative et aucun nom d&apos;intervenant n&apos;y sont envoyés.</li>
            <li>Les noms des intervenants et les contacts des communautés ne sont pas transmis au modèle de langage externe.</li>
          </ul>
        </Panel>

        <Panel title="Durée de conservation">
          <ul className={list}>
            <li>Les fiches d&apos;événements et la présentation des communautés constituent la mémoire du portail : elles sont conservées tant que l&apos;IFT les tient à jour, et supprimées ou corrigées sur demande de la communauté concernée.</li>
            <li>Les noms des intervenants et les listes nominatives peuvent être retirés à tout moment par l&apos;administration ; seul l&apos;effectif est alors conservé.</li>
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
