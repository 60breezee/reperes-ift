import Link from "next/link";
import { Page, PageIntro, buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <Page>
      <PageIntro
        eyebrow="Cote introuvable"
        title={<>Cette fiche n’est pas <em className="font-normal italic">au catalogue</em></>}
        lead="Elle n’existe pas ou a été retirée des archives. Retrouvez-la depuis le catalogue raisonné."
        actions={<Link href="/evenements" className={buttonClass.link}>Ouvrir les archives</Link>}
      />
    </Page>
  );
}
