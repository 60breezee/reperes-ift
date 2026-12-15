import type { ReactNode } from "react";
import type { Tone } from "@/lib/labels";
import { Reveal } from "./reveal";

const TONE_TEXT: Record<Tone, string> = {
  ok: "text-ok",
  warn: "text-warn",
  err: "text-err",
  info: "text-blue",
  neutral: "text-stone",
};

/** Statut : petites capitales, couleur sémantique, sans fond. */
export function Status({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums text-[10.5px] uppercase leading-4 tracking-[0.08em] ${TONE_TEXT[tone]}`}>
      <span aria-hidden className="size-1.5 bg-current" />
      {children}
    </span>
  );
}

/** Conservé pour compatibilité : même rendu que Status. */
export const Badge = Status;

/** Étiquette de discipline : fond bleu très pâle, texte bleu, angles droits. */
export function Tag({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-6 items-center whitespace-nowrap rounded-card bg-blue-soft px-2 tabular-nums text-[10.5px] uppercase tracking-[0.08em] text-blue">{children}</span>;
}

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`mono-label ${className}`}>{children}</p>;
}

/** En-tête de page : rubrique, titre, chapeau, actions. */
export function PageIntro({ eyebrow, title, lead, actions }: { eyebrow: string; title: ReactNode; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-6 pb-12 pt-12 md:pb-16 md:pt-16 lg:flex-row lg:items-end lg:justify-between">
      <Reveal className="min-w-0 max-w-[780px]">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-4 text-balance text-[34px] font-bold leading-[42px] tracking-[-0.02em] text-ink md:text-[46px] md:leading-[56px]">{title}</h1>
        {lead ? <p className="mt-5 max-w-[600px] text-[16.5px] leading-[28px] text-ink-2">{lead}</p> : null}
      </Reveal>
      {actions ? <div className="flex flex-wrap items-center gap-x-6 gap-y-3">{actions}</div> : null}
    </header>
  );
}

/** Titre de section. */
export function SectionHead({ eyebrow, title, lead, aside, id }: { eyebrow?: string; title: ReactNode; lead?: ReactNode; aside?: ReactNode; id?: string }) {
  return (
    <Reveal className="flex flex-col gap-5 pb-10 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 max-w-[720px]">
        {eyebrow ? <Eyebrow className="mb-3">{eyebrow}</Eyebrow> : null}
        <h2 id={id} className="scroll-mt-24 text-balance text-[28px] font-bold leading-[36px] tracking-[-0.02em] text-ink md:text-[36px] md:leading-[44px]">{title}</h2>
        {lead ? <p className="mt-3 text-[16px] leading-[27px] text-ink-2">{lead}</p> : null}
      </div>
      {aside ? <div className="min-w-0">{aside}</div> : null}
    </Reveal>
  );
}

/** Bloc à filet supérieur. */
export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 ${className}`}>
      {title ? (
        <div className="flex items-baseline justify-between gap-4 pb-4">
          <h2 className="text-[20px] font-bold leading-[28px] tracking-[-0.01em]">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Grille d'indicateurs à filets d'un pixel. */
export function StatGrid({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <section aria-label={label} className={`grid gap-px border border-line bg-line ${className}`}>
      {children}
    </section>
  );
}

/** Indicateur : libellé, valeur (chiffres tabulaires), précision. */
export function Stat({ label, value, detail, href, tone = "neutral" }: { label: string; value: ReactNode; detail?: ReactNode; href?: string; tone?: "neutral" | "warn" }) {
  const body = (
    <>
      <span className="mono-label block">{label}</span>
      <span className="mt-3 block text-[34px] font-bold leading-[38px] tracking-[-0.02em] text-blue tabular-nums">{value}</span>
      {detail ? <span className={`mt-1.5 block text-[13px] leading-[19px] ${tone === "warn" ? "text-warn" : "text-ink-2"}`}>{detail}</span> : null}
    </>
  );
  return href ? (
    <a href={href} className="block min-w-0 bg-white px-5 py-5 transition-colors hover:bg-surface">{body}</a>
  ) : (
    <div className="min-w-0 bg-white px-5 py-5">{body}</div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="border border-dashed border-line-strong px-6 py-10 text-center text-[15px] text-stone">{children}</p>;
}

/** Métadonnée de fiche : libellé mono + valeur. */
export function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 border-b border-line py-3 pr-3">
      <span className="block tabular-nums text-[10.5px] uppercase tracking-[0.08em] text-stone">{label}</span>
      <span className="mt-0.5 block text-[14px] font-semibold leading-[22px] text-ink">{children}</span>
    </div>
  );
}

/** Bande pleine largeur, blanche ou gris très pâle, aux marges verticales généreuses. */
export function Band({ tone = "white", children, className = "", id, label }: { tone?: "white" | "grey"; children: ReactNode; className?: string; id?: string; label?: string }) {
  return (
    <section id={id} aria-label={label} className={`scroll-mt-20 px-gutter py-16 md:py-24 ${tone === "grey" ? "bg-surface" : "bg-paper"} ${className}`}>
      <div className="mx-auto w-full max-w-[1280px]">{children}</div>
    </section>
  );
}

/** Conteneur de page. */
export function Page({ children }: { children: ReactNode; narrow?: boolean }) {
  return (
    <div className="px-gutter pb-24">
      <div className="mx-auto w-full max-w-[1280px]">{children}</div>
    </div>
  );
}

/** En-tête de page simplifié. */
export function PageHeader({ eyebrow = "Repères · IFT", title, description, actions }: { eyebrow?: string; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return <PageIntro eyebrow={eyebrow} title={title} lead={description} actions={actions} />;
}

export const buttonClass = {
  /** Action principale : rectangle bleu plein. */
  primary:
    "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-card bg-blue px-5 text-[14px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-blue-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55",
  /** Bouton en contour. */
  secondary:
    "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-card border border-line-strong bg-white px-5 text-[14px] font-semibold text-ink transition-[border-color,color,transform] duration-150 hover:border-blue hover:text-blue active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55",
  /** Contour bleu (Synchroniser). */
  ink:
    "inline-flex h-11 items-center justify-center gap-2.5 whitespace-nowrap rounded-card border border-blue bg-white px-5 text-[14px] font-semibold text-blue transition-[background-color,color,transform] duration-150 hover:bg-blue hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55",
  /** Lien d'action bleu avec flèche. */
  link: "group inline-flex items-center gap-2 text-[15px] font-semibold text-blue transition-colors hover:text-blue-hover",
  /** Lien secondaire souligné. */
  link2: "inline-flex items-center gap-2 border-b border-line-strong pb-[2px] text-[14.5px] font-medium text-ink transition-colors hover:border-blue hover:text-blue",
  field: "field",
};
