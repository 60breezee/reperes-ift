import Link from "next/link";
import type { AskResult } from "@/lib/types";

const TYPE_LABEL = { evenement: "Fiche", communaute: "Communauté", document: "Document", espace: "Espace", convention: "Convention", indicateur: "Indicateur" } as const;

/** Réponse sourcée : citations en exposant, sources cliquables. */
export function AnswerBody({ result, idPrefix, onNavigate, compact = false }: { result: AskResult & { warning?: string }; idPrefix: string; onNavigate?: () => void; compact?: boolean }) {
  const count = result.citations.length;
  const parts = result.answer.split(/(\[\d+\])/g);
  return (
    <div>
      <p className={`whitespace-pre-line text-ink-2 ${compact ? "text-[14.5px] leading-[23px]" : "text-[16px] leading-[27px]"}`}>
        {parts.map((p, i) => {
          const n = Number(p.match(/^\[(\d+)\]$/)?.[1]);
          if (!(n >= 1 && n <= count)) return <span key={i}>{p}</span>;
          // Renvois contigus : une virgule les sépare pour qu'ils ne se lisent pas comme un seul nombre (2,3 et non 23).
          const afterMarker = i >= 2 && parts[i - 1] === "" && /^\[\d+\]$/.test(parts[i - 2]);
          return (
            <a key={i} href={`#${idPrefix}-${n}`} className="mx-px align-super tabular-nums text-[10.5px] font-medium text-blue">
              {afterMarker ? "," : ""}
              {n}
            </a>
          );
        })}
      </p>
      {count ? (
        <ol className="mt-4 border-t border-line">
          {result.citations.map((c, i) => (
            <li key={`${c.type}-${c.id}`} id={`${idPrefix}-${i + 1}`} className="scroll-mt-24 border-b border-line">
              <Link href={c.href} onClick={onNavigate} className="group flex gap-3 py-2.5 text-[13.5px] leading-[20px] transition-colors hover:text-blue">
                <span className="w-[112px] shrink-0 tabular-nums text-[11px] leading-[20px] text-stone">
                  {i + 1} · {TYPE_LABEL[c.type]}
                </span>
                <span className="min-w-0">
                  <span className="block">{c.title}</span>
                  {compact ? null : <span className="mt-0.5 block text-[13px] text-stone">{c.extrait}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : null}
      {result.warning ? <p className="mt-3 text-[12.5px] text-warn">{result.warning}</p> : null}
    </div>
  );
}
