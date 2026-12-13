import { redirect } from "next/navigation";
import { ConnexionForm } from "@/components/connexion-form";
import { Page, PageIntro } from "@/components/ui";
import { isAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connexion administrateur" };

export default async function ConnexionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { retour } = await searchParams;
  const target = typeof retour === "string" && retour.startsWith("/") && !retour.startsWith("//") ? retour : "/";
  if (await isAdmin()) redirect(target);
  return (
    <Page>
      <PageIntro
        eyebrow="Espace administrateur"
        title="Connexion"
        lead="La consultation du portail est libre. Créer, modifier, supprimer, importer ou générer un bilan est réservé à l'équipe de l'Institut Français du Togo."
      />
      <div className="max-w-[520px] pb-16">
        <ConnexionForm target={target} />
      </div>
    </Page>
  );
}
