import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="py-20">
      <h1 className="font-serif text-[38px] leading-[42px] tracking-[-0.02em]">Page introuvable</h1>
      <p className="mt-3 max-w-[60ch] text-muted">Cette fiche n&apos;existe pas ou a été supprimée. Retrouvez-la depuis les archives.</p>
      <Link href="/evenements" className={`${buttonClass.primary} mt-6`}>
        Ouvrir les archives
      </Link>
    </div>
  );
}
