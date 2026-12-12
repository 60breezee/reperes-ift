import type { EventReport } from "@/lib/types";

const SECTIONS: [keyof EventReport, string][] = [
  ["pointsForts", "Points forts"],
  ["axesAmelioration", "Axes d'amélioration"],
  ["retombeesPartenaires", "Retombées pour les partenaires"],
  ["recommandations", "Recommandations"],
];

export function ReportView({ report }: { report: EventReport }) {
  return (
    <div className="flex flex-col gap-8">
      <p className="max-w-[68ch] font-serif text-[21px] leading-[30px] text-ink">{report.syntheseExecutive}</p>
      <dl className="grid grid-cols-2 border-t border-line md:grid-cols-3">
        {report.chiffresCles.map((k) => (
          <div key={k.libelle} className="min-w-0 border-b border-line py-3 pr-4">
            <dt className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-stone">{k.libelle}</dt>
            <dd className="mt-1 font-serif text-[26px] leading-[30px] tabular-nums">{k.valeur}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-8 md:grid-cols-2">
        {SECTIONS.map(([key, title]) => {
          const items = report[key] as string[];
          return items.length ? (
            <div key={key} className="min-w-0">
              <h3 className="mono-label mb-2">{title}</h3>
              <ul className="flex flex-col gap-1.5 text-[14.5px] leading-[23px] text-ink-2">
                {items.map((t) => (
                  <li key={t} className="flex gap-2"><span aria-hidden className="text-stone">—</span><span className="min-w-0">{t}</span></li>
                ))}
              </ul>
            </div>
          ) : null;
        })}
      </div>
    </div>
  );
}
