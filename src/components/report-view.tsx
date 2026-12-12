import type { EventReport } from "@/lib/types";

const SECTIONS: [keyof EventReport, string][] = [
  ["pointsForts", "Points forts"],
  ["axesAmelioration", "Axes d'amélioration"],
  ["retombeesPartenaires", "Retombées pour les partenaires"],
  ["recommandations", "Recommandations"],
];

export function ReportView({ report }: { report: EventReport }) {
  return (
    <div className="flex flex-col gap-6 px-5 py-5">
      <p className="max-w-[68ch] font-serif text-[17px] leading-7">{report.syntheseExecutive}</p>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line md:grid-cols-3">
        {report.chiffresCles.map((k) => (
          <div key={k.libelle} className="bg-surface px-4 py-3">
            <dt className="text-[13px] text-fg-2">{k.libelle}</dt>
            <dd className="mt-1 font-serif text-xl tabular-nums">{k.valeur}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-6 md:grid-cols-2">
        {SECTIONS.map(([key, title]) => {
          const items = report[key] as string[];
          return items.length ? (
            <div key={key}>
              <h3 className="mb-2 font-serif text-base font-medium">{title}</h3>
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-fg-2">
                {items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          ) : null;
        })}
      </div>
    </div>
  );
}
