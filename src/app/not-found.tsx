import Link from "next/link";
import { Page, PageIntro, buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <Page>
      <PageIntro
        eyebrow="Page introuvable"
        title="Cette page n’existe pas"
        lead="Elle a peut-être été retirée. Revenez au tableau de bord du portail."
        actions={<Link href="/" className={buttonClass.link}>Tableau de bord</Link>}
      />
    </Page>
  );
}
