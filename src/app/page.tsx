import Image from "next/image";
import Link from "next/link";
import { ArrowRight, FilePlus2, FileSignature, CalendarPlus, RefreshCw } from "lucide-react";
import { OpenMemoryButton } from "@/components/open-memory-button";
import { Stat, StatGrid, Status, buttonClass } from "@/components/ui";
import { CONVENTION_ALERT_WINDOW_DAYS } from "@/lib/alerts";
import { CONTACT, PHOTOS } from "@/lib/brand";
import { formatDate, todayIso } from "@/lib/dates";
import { OFFICIAL_SPACES, SPACES } from "@/lib/labels";
import { getRepository } from "@/lib/repository";
import { formatNumber } from "@/lib/text";
import { toEventViews } from "@/lib/views";

export const dynamic = "force-dynamic";

const quick = "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-card border border-line-strong bg-white px-4 text-[14px] font-semibold text-ink transition-[border-color,color,transform] duration-150 hover:border-blue hover:text-blue active:scale-[0.98]";

export default async function DashboardPage() {
  const repo = await getRepository();
  const today = todayIso();
  const [stats, events, communities, documents, alerts] = await Promise.all([
    repo.getStats(today),
    repo.listEvents({ sort: "date-asc", from: today }),
    repo.listCommunities(),
    repo.listDocuments(),
    repo.getConventionAlerts({ today }),
  ]);
  const upcoming = toEventViews(events.filter((e) => e.status !== "annule" && e.status !== "a-valider"), communities, documents, today).slice(0, 6);
  const allEvents = await repo.listEvents();
  const spaceCounts = Object.fromEntries(OFFICIAL_SPACES.map((s) => [s, allEvents.filter((e) => e.space === s && e.status !== "a-valider").length]));
  const todayLabel = formatDate(today);

  return (
    <div className="px-gutter pb-24">
      <div className="mx-auto w-full max-w-[1280px]">
        <header className="grid items-center gap-6 border-b border-line py-7 md:grid-cols-[minmax(0,1fr)_auto] md:py-8">
          <div className="min-w-0">
            <p className="mono-label">Institut français du Togo · Espace administrateur</p>
            <h1 className="mt-2.5 text-balance text-[28px] font-bold leading-[36px] tracking-[-0.02em] md:text-[34px] md:leading-[42px]">Portail des communautés</h1>
            <p className="mt-2 max-w-[640px] text-[15px] leading-[24px] text-ink-2">
              Communautés tech de Lomé, événements, conventions et impact auprès de la jeunesse. Situation au {todayLabel}.
            </p>
          </div>
          <div className="relative hidden h-[104px] w-[280px] overflow-hidden rounded-card border border-line md:block">
            <Image src={PHOTOS.sceneLarge.src} alt={PHOTOS.sceneLarge.alt} fill priority sizes="280px" className="photo object-cover" />
          </div>
        </header>

        <StatGrid label="Indicateurs de suivi" className="mt-8 grid-cols-2 lg:grid-cols-5 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
          <Stat label="Communautés recensées" value={stats.communitiesTotal} detail="organisations partenaires" href="/communautes" />
          <Stat
            label="Événements historisés"
            value={stats.eventsTotal}
            detail={`${stats.eventsUpcoming} à venir${stats.eventsToValidate ? ` · ${stats.eventsToValidate} à valider` : ""}`}
            href="/evenements"
          />
          <Stat
            label="Conventions suivies"
            value={stats.conventionsTotal}
            detail={stats.conventionAlerts ? `${stats.conventionAlerts} échéance${stats.conventionAlerts > 1 ? "s" : ""} sous ${CONVENTION_ALERT_WINDOW_DAYS} j` : stats.conventionsTotal ? "aucune échéance proche" : "Aucune convention saisie"}
            tone={stats.conventionAlerts ? "warn" : "neutral"}
            href="/conventions"
          />
          <Stat
            label="Comptes rendus archivés"
            value={stats.reportsTotal}
            detail={`${stats.eventsDocumented} / ${stats.eventsTotal} événements documentés`}
            href="/impact"
          />
          <Stat
            label="Participants cumulés"
            value={formatNumber(stats.attendeesTotal)}
            detail={stats.eventsWithAttendance ? `sur ${stats.eventsWithAttendance} événement${stats.eventsWithAttendance > 1 ? "s" : ""} relevé${stats.eventsWithAttendance > 1 ? "s" : ""}` : "Aucun relevé saisi"}
            href="/impact"
          />
        </StatGrid>

        <section aria-label="Actions rapides" className="mt-6 flex flex-wrap gap-3">
          <Link href="/evenements?nouveau=1" className={buttonClass.primary}><CalendarPlus aria-hidden className="size-4" strokeWidth={1.8} /> Ajouter un événement</Link>
          <Link href="/conventions?nouvelle=1" className={quick}><FileSignature aria-hidden className="size-4" strokeWidth={1.6} /> Enregistrer une convention</Link>
          <Link href="/impact?depot=1" className={quick}><FilePlus2 aria-hidden className="size-4" strokeWidth={1.6} /> Déposer un compte rendu</Link>
          <OpenMemoryButton className={quick} />
          <Link href="/notion" className={quick}><RefreshCw aria-hidden className="size-4" strokeWidth={1.6} /> Synchroniser Notion</Link>
        </section>

        <div className="mt-14 grid gap-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-16">
          <section aria-labelledby="rdv" className="min-w-0">
            <div className="flex items-baseline justify-between gap-4 pb-4">
              <h2 id="rdv" className="text-[20px] font-bold leading-[28px] tracking-[-0.01em]">Prochains rendez-vous</h2>
              <Link href="/evenements" className="text-[13.5px] font-semibold text-blue hover:text-blue-hover">Tous les événements</Link>
            </div>
            {upcoming.length ? (
              <ul className="border-t border-line">
                {upcoming.map((e) => (
                  <li key={e.id}>
                    <Link href={`/evenements/${e.slug}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line py-3.5 transition-colors hover:bg-surface md:grid-cols-[176px_minmax(0,1fr)_auto] md:px-2">
                      <span className="whitespace-nowrap font-mono text-[12px] font-medium uppercase tracking-[0.02em] text-blue">{e.dateTag}</span>
                      <span className="order-3 col-span-2 min-w-0 md:order-none md:col-span-1">
                        <span className="block truncate text-[15px] font-semibold leading-[22px] group-hover:text-blue">{e.title}</span>
                        {e.place || e.communities.length ? <span className="block truncate text-[13px] text-stone">{[e.place, e.communities.map((c) => c.name).join(", ")].filter(Boolean).join(" · ")}</span> : null}
                      </span>
                      <Status tone={e.archive.tone}>{e.archive.label}</Status>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border border-dashed border-line-strong px-6 py-10 text-center text-[15px] text-stone">Aucun rendez-vous à venir n’est enregistré.</p>
            )}
          </section>

          <section aria-labelledby="veille" className="min-w-0">
            <h2 id="veille" className="pb-4 text-[20px] font-bold leading-[28px] tracking-[-0.01em]">Veille</h2>
            <ul className="border-t border-line text-[14px] leading-[21px]">
              {alerts.length ? (
                alerts.map((a) => (
                  <li key={a.conventionId} className="border-b border-line py-3">
                    <Link href={`/conventions#${a.conventionId}`} className="font-semibold hover:text-blue">{a.conventionTitle}</Link>
                    <p className={a.severity === "critique" ? "text-err" : "text-warn"}>{a.communityName} · {a.message}</p>
                  </li>
                ))
              ) : (
                <li className="border-b border-line py-3 text-ink-2">
                  {stats.conventionsTotal ? `Aucune convention n’arrive à échéance sous ${CONVENTION_ALERT_WINDOW_DAYS} jours.` : "Aucune convention n’est encore enregistrée."}{" "}
                  <Link href="/conventions" className="font-semibold text-blue hover:text-blue-hover">Conventions</Link>
                </li>
              )}
              <li className="border-b border-line py-3 text-ink-2">
                {stats.eventsToValidate ? (
                  <>
                    <Link href="/evenements?statut=a-valider" className="font-semibold text-warn hover:underline">{stats.eventsToValidate} fiche{stats.eventsToValidate > 1 ? "s" : ""} à valider</Link>, créée{stats.eventsToValidate > 1 ? "s" : ""} depuis un document déposé.
                  </>
                ) : (
                  "Aucune fiche en attente de validation."
                )}
              </li>
              <li className="border-b border-line py-3 text-ink-2">
                {stats.eventsTotal - stats.eventsDocumented > 0 && stats.eventsPast > 0
                  ? `${stats.eventsDocumented} événement${stats.eventsDocumented > 1 ? "s" : ""} documenté${stats.eventsDocumented > 1 ? "s" : ""} sur ${stats.eventsTotal} (${stats.documentedRate} %).`
                  : `Taux de documentation : ${stats.documentedRate} %.`}{" "}
                <Link href="/impact?depot=1" className="font-semibold text-blue hover:text-blue-hover">Déposer un compte rendu</Link>
              </li>
            </ul>
          </section>
        </div>

        <section aria-labelledby="espaces" className="mt-16">
          <div className="flex flex-col gap-2 pb-4 md:flex-row md:items-baseline md:justify-between">
            <h2 id="espaces" className="text-[20px] font-bold leading-[28px] tracking-[-0.01em]">Référentiel des espaces de l’IFT</h2>
            <p className="text-[13.5px] text-ink-2">
              Réservation : <a href={`mailto:${CONTACT.bookingEmail}`} className="font-semibold text-blue hover:underline">{CONTACT.bookingEmail}</a>
            </p>
          </div>
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[560px] text-left text-[14px]">
              <thead className="border-b border-line font-mono text-[10.5px] uppercase tracking-[0.08em] text-stone">
                <tr>
                  <th className="py-2.5 pr-4 font-normal">Espace</th>
                  <th className="py-2.5 pr-4 font-normal">Surface et capacité</th>
                  <th className="py-2.5 text-right font-normal">Événements</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {OFFICIAL_SPACES.map((s) => (
                  <tr key={s}>
                    <td className="py-3 pr-4 font-semibold">{SPACES[s].label}</td>
                    <td className="py-3 pr-4 text-ink-2">{SPACES[s].detail}</td>
                    <td className="py-3 text-right tabular-nums">
                      {spaceCounts[s] ? (
                        <Link href={`/evenements?espace=${s}`} className="inline-flex items-center gap-1.5 font-semibold text-blue hover:text-blue-hover">
                          {spaceCounts[s]} <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.8} />
                        </Link>
                      ) : (
                        <span className="text-stone">0</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
