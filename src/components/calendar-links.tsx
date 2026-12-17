import { Calendar, Share2 } from "lucide-react";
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

/** Texte d'un partage : titre, date, lieu, puis l'adresse de la page publique. */
export function shareText({ title, date, time, place, url }: { title: string; date: string; time?: string; place?: string; url: string }): string {
  const when = [date, time].filter(Boolean).join(", ");
  return [title, [when, place].filter(Boolean).join(" · "), url].filter(Boolean).join("\n");
}

/** Ouvre WhatsApp avec le message prêt à envoyer ; rien n'est transmis tant que la personne n'a pas choisi un destinataire. */
export function ShareWhatsAppLink({ text, className = buttonClass.link2 }: { text: string; className?: string }) {
  return (
    <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={className}>
      <Share2 aria-hidden className="size-4" strokeWidth={1.6} />
      Partager sur WhatsApp
    </a>
  );
}
