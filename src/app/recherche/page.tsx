import { AskPanel } from "@/components/ask-panel";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Recherche dans les archives" };

export default function SearchPage() {
  return (
    <div className="max-w-[820px]">
      <PageHeader
        title="Recherche dans les archives"
        description="Posez une question sur les événements, les communautés et les conventions de l'IFT. Chaque réponse cite ses sources."
      />
      <AskPanel />
    </div>
  );
}
