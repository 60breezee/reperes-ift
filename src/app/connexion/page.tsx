import { redirect } from "next/navigation";
import { ConnexionForm } from "@/components/connexion-form";
import { Page, PageIntro } from "@/components/ui";
import { getSessionInfo } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connexion" };

export default async function ConnexionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { retour } = await searchParams;
  // Retour vers une page du portail uniquement : ni adresse externe, ni « //hôte », ni barre oblique inversée.
  // Sans page demandée, la connexion mène au tableau de bord de l'espace de gestion.
  const target = typeof retour === "string" && /^\/(?![/\\])[^\\\s]*$/.test(retour) ? retour : "/gestion";
  const session = await getSessionInfo();
  if (session.user) redirect(session.pending ? "/compte" : target);
  return (
    <Page>
      <PageIntro
        eyebrow="Espace réservé"
        title="Connexion"
        lead="La consultation des informations publiques est libre. Les conventions, les documents internes et toute modification sont réservés aux comptes attribués par l'Institut Français du Togo : administration et responsables de communauté."
      />
      <div className="max-w-[520px] pb-16">
        <ConnexionForm target={target} />
      </div>
    </Page>
  );
}
