import type { ReactNode } from "react";
import type { Tone } from "@/lib/labels";

const TONES: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  err: "bg-err-soft text-err",
  info: "bg-accent-soft text-accent",
  neutral: "bg-surface-2 text-fg-2",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium ${TONES[tone]}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="font-serif text-[32px] leading-[38px] tracking-[-0.02em] text-balance md:text-[38px] md:leading-[42px]">{title}</h1>
        {description ? <p className="mt-2 max-w-[68ch] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-panel border border-line bg-surface ${className}`}>
      {title ? (
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
          <h2 className="font-serif text-base font-medium">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-8 text-center text-muted">{children}</p>;
}

export const buttonClass = {
  primary:
    "inline-flex h-9 items-center justify-center gap-2 rounded-control bg-accent px-4 font-medium text-white transition-[background-color,transform] duration-150 hover:bg-accent-hover active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60",
  secondary:
    "inline-flex h-9 items-center justify-center gap-2 rounded-control border border-line-strong bg-surface px-4 font-medium text-fg transition-[background-color,transform] duration-150 hover:bg-surface-2 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60",
  field:
    "h-9 w-full rounded-control border border-line-strong bg-surface px-3 text-fg placeholder:text-muted focus-visible:border-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20",
};
