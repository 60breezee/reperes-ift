import type { ReactNode } from "react";
import type { Tone } from "@/lib/labels";

const TONE_TEXT: Record<Tone, string> = {
  ok: "text-ok",
  warn: "text-warn",
  err: "text-err",
  info: "text-blue",
  neutral: "text-stone",
};

/** Statut au format cartel : petites capitales, couleur sémantique, sans fond. */
export function Status({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`whitespace-nowrap font-mono text-[10.5px] uppercase leading-4 tracking-[0.06em] ${TONE_TEXT[tone]}`}>{children}</span>
  );
}

/** Conservé pour compatibilité : même rendu que Status. */
export const Badge = Status;

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`mono-label ${className}`}>{children}</p>;
}

/** En-tête de page : rubrique, grand titre serif, chapeau, actions. */
export function PageIntro({ eyebrow, title, lead, actions }: { eyebrow: string; title: ReactNode; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-6 pb-10 pt-8 md:pb-14 md:pt-14 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0 max-w-[760px]">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-4 text-balance font-serif text-[46px] font-light leading-[46px] tracking-[-0.015em] md:text-[64px] md:leading-[62px]">{title}</h1>
        {lead ? <p className="mt-5 max-w-[560px] text-[16px] leading-[26px] text-ink-2">{lead}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-x-7 gap-y-3">{actions}</div> : null}
    </header>
  );
}

/** Titre de section avec filet supérieur. */
export function SectionHead({ eyebrow, title, aside, id }: { eyebrow?: string; title: ReactNode; aside?: ReactNode; id?: string }) {
  return (
    <div id={id} className="flex scroll-mt-6 flex-col gap-4 border-t border-line pb-6 pt-6 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow ? <Eyebrow className="mb-3">{eyebrow}</Eyebrow> : null}
        <h2 className="font-serif text-[34px] font-light leading-[38px] tracking-[-0.01em] md:text-[44px] md:leading-[44px]">{title}</h2>
      </div>
      {aside ? <div className="min-w-0">{aside}</div> : null}
    </div>
  );
}

/** Bloc à filets (remplace les panneaux à ombre). */
export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 border-t border-line ${className}`}>
      {title ? (
        <div className="flex items-baseline justify-between gap-4 py-4">
          <h2 className="font-serif text-[26px] font-light leading-[30px]">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="border-b border-line py-10 text-center font-serif text-[20px] italic text-stone">{children}</p>;
}

/** Métadonnée de fiche : libellé mono + valeur. */
export function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 border-b border-line py-3 pr-3">
      <span className="block font-mono text-[10.5px] uppercase tracking-[0.08em] text-stone">{label}</span>
      <span className="block text-[14px] font-medium leading-[22px]">{children}</span>
    </div>
  );
}

export const buttonClass = {
  /** Action principale bleue (export Notion, validation). */
  primary:
    "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-pill bg-blue px-5 text-[14px] text-white transition-[background-color,transform] duration-150 hover:bg-blue-hover active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55",
  /** Bouton en contour. */
  secondary:
    "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-line-strong px-5 text-[14px] text-ink transition-[border-color,transform] duration-150 hover:border-ink active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55",
  /** Contour encre, inversé au survol (Synchroniser). */
  ink:
    "inline-flex h-11 items-center justify-center gap-2.5 whitespace-nowrap rounded-pill border border-ink px-5 text-[14px] text-ink transition-[background-color,color,transform] duration-200 hover:bg-ink hover:text-paper-2 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55",
  /** Lien d'action bleu souligné. */
  link: "inline-flex items-center gap-2 border-b border-blue pb-[3px] text-[14.5px] text-blue transition-colors hover:text-blue-hover",
  /** Lien secondaire souligné d'un filet. */
  link2: "inline-flex items-center gap-2 border-b border-line-strong pb-[3px] text-[14.5px] text-ink transition-colors hover:border-ink",
  field: "field",
};

/** Conteneur de page aux marges éditoriales. */
export function Page({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return <div className={`px-gutter ${narrow ? "max-w-[1040px]" : ""}`}>{children}</div>;
}

/** En-tête de page simplifié (titre + chapeau). */
export function PageHeader({ eyebrow = "Repères · IFT", title, description, actions }: { eyebrow?: string; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return <PageIntro eyebrow={eyebrow} title={title} lead={description} actions={actions} />;
}
