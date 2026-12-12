"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { formatNumber } from "@/lib/text";
import { buttonClass } from "./ui";

export interface NotionBase {
  label: string;
  count: number;
}

const timeFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Lome" });

/** Bande « Notion, en miroir » : état des bases et synchronisation en un clic. */
export function NotionBand({ bases, live, lastSync }: { bases: NotionBase[]; live: boolean; lastSync: string | null }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "run" | "done" | "error">("idle");
  const [line, setLine] = useState(
    lastSync ? `${live ? "Synchronisation bidirectionnelle" : "Mode démonstration"} · dernière le ${timeFmt.format(new Date(lastSync))}` : live ? "Synchronisation bidirectionnelle · jamais lancée" : "Mode démonstration · aucun espace Notion connecté",
  );

  async function sync() {
    setState("run");
    try {
      const res = await fetch("/api/notion/import", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Synchronisation impossible.");
      setState("done");
      setLine(data.mode === "live" ? `À l'instant · ${data.log.detail}` : `À l'instant · ${data.log.detail}`);
      router.refresh();
    } catch (error) {
      setState("error");
      setLine(error instanceof Error ? error.message : "Synchronisation impossible.");
    }
  }

  return (
    <section id="notion" aria-labelledby="notion-titre" className="mx-gutter mt-24 grid scroll-mt-6 gap-8 rounded-media bg-surface px-6 py-8 md:mt-[110px] md:px-12 md:py-11 xl:grid-cols-[350px_minmax(0,1fr)_auto] xl:items-center xl:gap-12">
      <div className="min-w-0">
        <p className="mono-label">Connecteur</p>
        <h2 id="notion-titre" className="mt-2 font-serif text-[38px] font-light leading-[42px] md:text-[44px] md:leading-[46px]">Notion, en miroir</h2>
        <p role="status" aria-live="polite" className={`mt-2 text-[14px] leading-[21px] ${state === "error" ? "text-err" : "text-stone"}`}>{line}</p>
      </div>
      <dl className="grid grid-cols-2 border-line-strong md:grid-cols-4 md:border-l">
        {bases.map((b, i) => (
          <div key={b.label} className={`min-w-0 border-line-strong px-0 py-3 md:border-r md:px-6 md:py-1 ${i % 2 ? "border-l pl-5 md:pl-6" : ""} ${i > 1 ? "border-t md:border-t-0" : ""}`}>
            <dd className="font-serif text-[40px] font-light leading-[44px]">{formatNumber(b.count)}</dd>
            <dt className="text-[13px] text-ink-2">{b.label}</dt>
            <dd className={`mt-1 font-mono text-[11px] uppercase tracking-[0.06em] ${state === "run" ? "text-stone" : state === "error" ? "text-err" : live ? "text-ok" : "text-warn"}`}>
              {state === "run" ? "En cours…" : state === "error" ? "Échec" : live ? "À jour" : "Démo"}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col items-start gap-3">
        <button type="button" onClick={sync} disabled={state === "run"} className={buttonClass.ink}>
          <RefreshCw aria-hidden className={`size-4 ${state === "run" ? "spin" : ""}`} strokeWidth={1.4} />
          Synchroniser
        </button>
        <Link href="/notion" className="text-[13px] text-ink-2 underline decoration-line-strong underline-offset-4 hover:decoration-ink">
          {live ? "Gérer la connexion" : "Connecter mon espace Notion"}
        </Link>
      </div>
    </section>
  );
}
