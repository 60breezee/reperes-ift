import { Calendar } from "lucide-react";
import { buttonClass } from "./ui";

/** Lien vers le flux de tous les événements. */
export function SubscribeCalendarLink({ className = buttonClass.link2 }: { className?: string }) {
  return (
    <a href="/agenda.ics" className={className}>
      <Calendar aria-hidden className="size-4" strokeWidth={1.6} />
      S’abonner au calendrier
    </a>
  );
}

/** Fichier iCal de la fiche. */
export function AddToCalendarLink({ slug, className = buttonClass.link2 }: { slug: string; className?: string }) {
  return (
    <a href={`/evenements/${encodeURIComponent(slug)}/agenda.ics`} className={className}>
      <Calendar aria-hidden className="size-4" strokeWidth={1.6} />
      Ajouter à mon agenda
    </a>
  );
}
