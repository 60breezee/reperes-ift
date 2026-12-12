import Link from "next/link";
import { Page, PageIntro, buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <Page>
      <PageIntro
        eyebrow="Page introuvable"
        title={<>Cette page n’est pas <em className="not-italic text-blue">au programme</em></>}
        lead="Elle n’existe pas ou a été retirée. Retrouvez la programmation de l’IFT dans l’agenda."
        actions={<Link href="/evenements" className={buttonClass.link}>Ouvrir l’agenda</Link>}
      />
    </Page>
  );
}
