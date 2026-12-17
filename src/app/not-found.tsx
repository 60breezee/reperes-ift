import Link from "next/link";
import { Page, PageIntro, buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <Page>
      <PageIntro
        eyebrow="Page introuvable"
        title="Cette page n’existe pas"
        lead="Elle a peut-être été retirée. Revenez à l’accueil du portail."
        actions={<Link href="/" className={buttonClass.link}>Accueil</Link>}
      />
    </Page>
  );
}
