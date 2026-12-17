import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, CircleCheck, FileCheck, FileText, FileUp, Plus, RefreshCw, UserCheck, Users } from "lucide-react";
import { LiveNumber, LiveStatus, MonthChart, ProgressBar, UpcomingList } from "@/components/dashboard";
import { Reveal } from "@/components/reveal";
import { CONVENTION_ALERT_WINDOW_DAYS } from "@/lib/alerts";
import { PHOTOS } from "@/lib/brand";
import { dashboardTasks, monthlyActivity, recentActivity } from "@/lib/dashboard";
import { formatDate, formatTime, todayIso } from "@/lib/dates";
import { OFFICIAL_SPACES, SPACES } from "@/lib/labels";
import { isAdmin } from "@/lib/access/policy";
import { ROLE_LABELS } from "@/lib/access/roles";
import { pendingStepOf } from "@/lib/access/service";
import { authorizePage, getAccess, getScopedData } from "@/lib/auth";
import { formatNumber } from "@/lib/text";
import { isTechCommunity, techCommunityIds, techFirst } from "@/lib/tech";
import { toEventViews } from "@/lib/views";
import { AdminGate } from "@/components/admin";
import { Restricted } from "@/components/restricted";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tableau de bord", robots: { index: false, follow: false } };

/** Capacités abrégées pour la carte « Référentiel », issues des mêmes données vérifiées que SPACES. */
const SPACE_SHORT: Record<string, string> = {
  "scene-jimi-hope": "800 assis / 1 000 debout",
  jardins: "1 200 m² · jusqu'à 800 pl.",
  mediatheque: "165 m² · jusqu'à 60 pers.",
  "salle-conference": "69 m² · 90 pl.",
  "salle-bleue": "30 pl.",
  "petite-salle": "20 pl.",
};

const card = "overflow-hidden rounded-[2px] border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,.03),0_10px_24px_-18px_rgba(15,23,42,.14)]";
const icon = "size-[15px]";

function Kpi({ label, value, icon: Icon, href, children }: { label: string; value: number; icon: typeof Users; href: string; children: React.ReactNode }) {
  const empty = value === 0;
  return (
    <Link href={href} className={`${card} group flex min-h-[132px] min-w-0 flex-col px-4 pb-4 pt-[18px] transition-transform duration-200 hover:-translate-y-0.5 sm:px-5`}>
      <span className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-[#475569]">{label}</span>
        <span className="grid size-[30px] shrink-0 place-items-center rounded-[2px] bg-[#EEF2FA] text-blue"><Icon aria-hidden className={icon} strokeWidth={1.75} /></span>
      </span>
      <span className="mt-auto flex flex-col items-start gap-1.5">
        <LiveNumber value={value} className={`-mx-1 px-1 text-[34px] font-bold leading-[40px] tracking-[-0.035em] tabular-nums sm:text-[38px] ${empty ? "text-[#64748B]" : "text-ink"}`} />
        <span className="flex flex-wrap gap-1.5 text-[12px] leading-[16px] text-[#64748B]">{children}</span>
      </span>
    </Link>
  );
}

const pill = "whitespace-nowrap rounded-[2px] bg-[#EEF2FA] px-1.5 py-0.5 text-[10.5px] font-semibold text-blue";

/** Tableau de bord de l'espace de gestion : réservé aux comptes, la vitrine publique est à la racine du site. */
export default async function DashboardPage() {
  const { actor, granted } = await authorizePage("dashboard:read", { action: "dashboard.read", resourceType: "dashboard" });
  if (!granted) {
    return (
      <Restricted
        actor={actor}
        eyebrow="Espace de gestion"
        title="Tableau de bord"
        lead="Le suivi des communautés, des événements et de l'impact est réservé à l'équipe de l'Institut Français du Togo et aux responsables de communauté."
        path="/gestion"
      />
    );
  }
  // Chaque rôle voit le tableau de bord de son périmètre : aucun chiffre de convention hors administration.
  const data = await getScopedData(actor);
  const admin = isAdmin(data.actor);
  const now = new Date();
  const today = todayIso(now);
  const access = admin ? await getAccess() : null;
  const [stats, allEvents, communities, documents, users, auditEntries] = await Promise.all([
    data.getStats(today),
    data.listEvents({ sort: "date-asc" }),
    data.listCommunities(),
    data.listDocuments(),
    access ? access.listUsers() : [],
    // Extrait du journal pour le fil d'activité : seuls les écritures, les échecs et les refus y sont repris.
    access ? access.listAudit({ limit: 200 }) : [],
  ]);
  const events = allEvents.filter((e) => e.endDate >= today);
  const tasks = dashboardTasks({
    events: allEvents,
    documents,
    today,
    canValidate: admin,
    conventionAlerts: stats.conventionAlerts,
    pendingAccounts: users.filter((u) => u.active && pendingStepOf(u)).length,
  });
  const months = monthlyActivity(allEvents, today);
  const activity = recentActivity(
    auditEntries,
    {
      users: new Map(users.map((u) => [u.id, u.name])),
      events: new Map(allEvents.map((e) => [e.id, { title: e.title, slug: e.slug }])),
      communities: new Map(communities.map((c) => [c.id, { name: c.name, slug: c.slug }])),
    },
    now,
  );
  const conventionsDetail = stats.conventionAlerts
    ? `${stats.conventionAlerts} échéance${stats.conventionAlerts > 1 ? "s" : ""} sous ${CONVENTION_ALERT_WINDOW_DAYS} j`
    : stats.conventionsTotal
      ? "Aucune échéance proche"
      : "Aucune convention saisie";
  // Rendez-vous tech d'abord (numérique ou communauté tech), puis le reste de la programmation, chacun par date.
  const techIds = techCommunityIds(communities);
  const upcomingEvents = techFirst(events.filter((e) => e.status !== "annule" && e.status !== "a-valider"), techIds);
  const upcoming = toEventViews(upcomingEvents, communities, documents, today).slice(0, 5);
  const techCommunities = communities.filter(isTechCommunity).length;
  const techUpcoming = upcomingEvents.filter((e) => e.category === "numerique" || e.communityIds.some((id) => techIds.has(id))).length;
  const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

  return (
    <div className="bg-[#F8F9FC] px-5 pb-14 pt-6 md:px-10">
      <div className="mx-auto grid w-full max-w-[1360px] gap-[18px]">
        {/* Rangée haute : héro (7) + indicateurs (5) */}
        <section aria-label="Présentation et indicateurs" className="grid gap-[18px] xl:grid-cols-12 xl:grid-rows-[minmax(318px,auto)]">
          <Reveal className="xl:col-span-7">
            <div className="relative grid h-full overflow-hidden rounded-[2px] bg-[linear-gradient(135deg,#3D62B0_0%,#3558A2_42%,#243F7A_100%)] text-white shadow-[0_14px_30px_-18px_rgba(36,63,122,.55)] md:grid-cols-[minmax(0,1fr)_292px]">
              <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.06)_1px,transparent_1px)] bg-[size:36px_36px] [mask-image:linear-gradient(110deg,#000_0%,transparent_70%)]" />
              <div className="relative flex flex-col p-6 md:py-[30px] md:pl-8 md:pr-2.5">
                <p className="tabular-nums text-[10.5px] font-medium uppercase leading-[16px] tracking-[0.12em] text-white/80 sm:text-[11px]">
                  Institut Français du Togo · {admin ? "Espace administrateur" : `Espace ${ROLE_LABELS.COMMUNITY_MANAGER.toLowerCase()}`}
                </p>
                <h1 className="mt-3.5 text-balance text-[30px] font-bold leading-[36px] tracking-[-0.03em] md:text-[38px] md:leading-[44px]">Tableau de bord</h1>
                <p className="mt-2.5 max-w-[380px] text-[15px] leading-[23px] text-white/85">
                  {admin ? "Communautés tech de Lomé, événements, conventions et impact jeunesse." : "Communautés tech de Lomé, événements et impact jeunesse."}
                </p>
                <p className="mt-3 text-[12px] leading-[16px] text-white/75 tabular-nums">Situation au {formatDate(today)}</p>
                <LiveStatus updatedAt={formatTime(now)} />
                <div className="mt-6 flex flex-wrap gap-2.5 md:mt-auto md:pt-5">
                  <AdminGate scope="manager">
                  <Link href="/evenements?nouveau=1" className="inline-flex h-10 items-center gap-[7px] whitespace-nowrap rounded-[2px] bg-white px-4 text-[13.5px] font-semibold text-[#243F7A] transition-transform duration-150 hover:-translate-y-px active:scale-[0.98]">
                    <Plus aria-hidden className="size-4" strokeWidth={1.9} /> Nouvel événement
                  </Link>
                  </AdminGate>
                  <AdminGate scope="manager">
                  <Link href="/impact?depot=1" className="inline-flex h-10 items-center gap-[7px] whitespace-nowrap rounded-[2px] border border-white/30 bg-white/10 px-4 text-[13.5px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-white/20 active:scale-[0.98]">
                    <FileUp aria-hidden className="size-4" strokeWidth={1.75} /> Déposer un compte rendu
                  </Link>
                  </AdminGate>
                </div>
              </div>
              <div className="relative m-4 mt-0 h-[200px] overflow-hidden rounded-[2px] border border-white/30 shadow-[0_10px_24px_-10px_rgba(0,0,0,.35)] md:m-4 md:ml-0 md:h-auto">
                <Image src={PHOTOS.scene.src} alt={PHOTOS.scene.alt} fill priority sizes="(min-width: 768px) 292px, 100vw" className="photo object-cover [object-position:center_58%]" />
                <span className="absolute bottom-2.5 left-2.5 inline-flex h-[26px] items-center rounded-[2px] bg-[rgba(15,23,42,.55)] px-2.5 text-[11.5px] font-semibold text-white backdrop-blur-[6px]">Scène Jimi Hope</span>
              </div>
            </div>
          </Reveal>

          <div className="grid grid-cols-2 gap-[18px] xl:col-span-5 xl:grid-rows-2">
            <Kpi label="Communautés tech" value={techCommunities} icon={Users} href="/communautes">sur {formatNumber(stats.communitiesTotal)} organisations partenaires</Kpi>
            <Kpi label="Événements" value={stats.eventsTotal} icon={CalendarDays} href="/evenements">
              <span className={pill}>{stats.eventsUpcoming} à venir</span>
              {techUpcoming ? <span className={pill}>{techUpcoming} tech à venir</span> : null}
              {stats.eventsToValidate ? <span className={pill}>{stats.eventsToValidate} à valider</span> : null}
            </Kpi>
            {stats.conventionsTotal !== undefined ? (
              <Kpi label="Conventions suivies" value={stats.conventionsTotal} icon={FileCheck} href="/conventions">
                {stats.conventionAlerts ? <span className="font-semibold text-warn">{conventionsDetail}</span> : conventionsDetail}
              </Kpi>
            ) : (
              <Kpi label="Événements passés" value={stats.eventsPast} icon={FileCheck} href="/evenements?programme=tout">
                {`sur ${stats.eventsTotal} ${plural(stats.eventsTotal, "fiche", "fiches")}`}
              </Kpi>
            )}
            <Kpi label="Participants relevés" value={stats.attendeesTotal} icon={UserCheck} href="/impact">
              {stats.eventsWithAttendance ? `sur ${stats.eventsWithAttendance} ${plural(stats.eventsWithAttendance, "événement", "événements")}` : "Aucun relevé saisi"}
            </Kpi>
          </div>
        </section>

        {/* Rangée vivante : à traiter + rythme des événements + activité récente (administration) */}
        <section aria-label="À traiter et activité" className="grid gap-[18px] md:grid-cols-2 xl:grid-cols-12">
          <Reveal className={admin ? "md:col-span-2 xl:col-span-5" : "xl:col-span-7"}>
            <div className={`${card} flex h-full flex-col`}>
              <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-[18px]">
                <h2 className="text-[16px] font-bold tracking-[-0.01em]">À traiter</h2>
                {tasks.length ? <span className={pill}>{tasks.length} {plural(tasks.length, "point", "points")}</span> : null}
              </div>
              {tasks.length ? (
                <ul className="flex flex-1 flex-col px-2.5 pb-3">
                  {tasks.map((t) => (
                    <li key={t.key} className="border-t border-[#F1F4F8] first:border-t-0">
                      <Link href={t.href} className="group flex items-center gap-3 rounded-[2px] px-2.5 py-2.5 transition-colors hover:bg-[#F8F9FC]">
                        <span className={`grid h-[34px] min-w-[34px] shrink-0 place-items-center rounded-[2px] px-1.5 text-[15px] font-bold tabular-nums ${t.tone === "warn" ? "bg-[#FFF4E5] text-warn" : "bg-[#EEF2FA] text-blue"}`}>{formatNumber(t.count)}</span>
                        <span className="min-w-0 flex-1">
                          <b className="block text-[13.5px] font-semibold leading-[19px]">{t.label}</b>
                          <span className="mt-px block text-[12px] leading-[16px] text-[#64748B]">{t.detail}</span>
                        </span>
                        <ArrowRight aria-hidden className="size-4 shrink-0 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-blue" strokeWidth={1.75} />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mx-5 mb-5 flex flex-1 items-center justify-center gap-2 rounded-[2px] border border-dashed border-[#DCE2EC] px-5 py-8 text-center text-[14px] text-[#64748B]">
                  <CircleCheck aria-hidden className="size-4 shrink-0 text-blue" strokeWidth={1.75} /> Tout est à jour : aucune fiche n&apos;attend d&apos;action.
                </p>
              )}
            </div>
          </Reveal>

          <Reveal className={admin ? "xl:col-span-4" : "xl:col-span-5"} delay={0.06}>
            <div className={`${card} flex h-full flex-col`}>
              <div className="px-5 pb-1 pt-[18px]">
                <h2 className="text-[16px] font-bold tracking-[-0.01em]">Rythme des événements</h2>
                <p className="mt-1 text-[12px] leading-[16px] text-[#64748B]">Événements enregistrés par mois, hors brouillons, fiches à valider et annulations.</p>
              </div>
              <MonthChart months={months} />
            </div>
          </Reveal>

          {admin ? (
            <Reveal className="xl:col-span-3" delay={0.12}>
              <div className={`${card} flex h-full flex-col`}>
                <div className="flex items-center justify-between px-[18px] pb-2 pt-[18px]">
                  <h2 className="text-[15px] font-bold tracking-[-0.01em]">Activité récente</h2>
                  <Link href="/journal" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-blue hover:text-blue-hover">
                    Journal <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.75} />
                  </Link>
                </div>
                {activity.length ? (
                  <ol aria-label="Dernières opérations consignées" className="flex flex-1 flex-col px-[18px] pb-3">
                    {activity.map((a) => (
                      <li key={a.id} className="relative border-t border-[#F1F4F8] py-2 pl-4 first:border-t-0">
                        <i aria-hidden className={`absolute left-0 top-[15px] size-[7px] rounded-full ${a.refused ? "bg-warn" : "bg-blue"}`} />
                        <span className="block text-[12.5px] font-semibold leading-[18px]">
                          {a.what}
                          {a.refused ? <span className="font-normal text-warn"> · refusé</span> : null}
                        </span>
                        {a.subject && a.href ? <Link href={a.href} className="block truncate text-[12px] leading-[16px] text-blue hover:text-blue-hover">{a.subject}</Link> : null}
                        <span className="block text-[11.5px] leading-[16px] text-[#64748B] tabular-nums">{a.who} · <time dateTime={a.at}>{a.when}</time></span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mx-[18px] mb-5 rounded-[2px] border border-dashed border-[#DCE2EC] px-4 py-8 text-center text-[13px] text-[#64748B]">Aucune opération récente n&apos;est consignée.</p>
                )}
              </div>
            </Reveal>
          ) : null}
        </section>

        {/* Rangée basse : rendez-vous (5) + suivi (4) + espaces (3) */}
        <section aria-label="Suivi et référentiel" className="grid gap-[18px] md:grid-cols-2 xl:grid-cols-12">
          <Reveal className="md:col-span-2 xl:col-span-5">
            <div className={`${card} flex h-full flex-col`}>
              <div className="flex items-center justify-between px-5 pb-3 pt-[18px]">
                <h2 className="text-[16px] font-bold tracking-[-0.01em]">Prochains rendez-vous</h2>
                <Link href="/evenements" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-blue hover:text-blue-hover">
                  Voir tout <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.75} />
                </Link>
              </div>
              {upcoming.length ? (
                <UpcomingList events={upcoming} today={today} />
              ) : (
                <p className="mx-5 mb-5 rounded-[2px] border border-dashed border-[#DCE2EC] px-5 py-8 text-center text-[14px] text-[#64748B]">Aucun rendez-vous à venir n&apos;est enregistré.</p>
              )}
            </div>
          </Reveal>

          <Reveal className="xl:col-span-4" delay={0.06}>
            <div className={`${card} flex h-full flex-col`}>
              <div className="px-5 pb-3 pt-[18px]"><h2 className="text-[16px] font-bold tracking-[-0.01em]">Suivi &amp; impact jeunesse</h2></div>
              <div className="flex flex-1 flex-col gap-[18px] px-5 pt-1.5">
                {stats.documentedRate !== undefined && stats.eventsDocumented !== undefined ? (
                  <div>
                    <div className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="font-medium text-[#475569]">Documentation</span>
                      <b className="text-[12px] font-semibold tabular-nums">{stats.eventsDocumented} / {stats.eventsTotal} événements · {stats.documentedRate} %</b>
                    </div>
                    <ProgressBar percent={stats.documentedRate} label="Part des événements documentés par un compte rendu" />
                  </div>
                ) : null}
                <ul className="flex flex-1 flex-col justify-between border-t border-[#F1F4F8] pt-1">
                  {[
                    ...(stats.reportsTotal !== undefined && stats.eventsDocumented !== undefined
                      ? [{ icon: FileText, label: "Comptes rendus archivés", detail: `${stats.eventsDocumented} ${plural(stats.eventsDocumented, "événement documenté", "événements documentés")} sur ${stats.eventsTotal}`, value: stats.reportsTotal, href: "/impact" }]
                      : [{ icon: CalendarDays, label: "Événements passés", detail: `${stats.eventsUpcoming} à venir`, value: stats.eventsPast, href: "/evenements?programme=tout" }]),
                    { icon: UserCheck, label: "Participants cumulés", detail: stats.eventsWithAttendance ? `sur ${stats.eventsWithAttendance} ${plural(stats.eventsWithAttendance, "événement relevé", "événements relevés")}` : "Aucun relevé saisi", value: stats.attendeesTotal, href: "/impact" },
                    ...(stats.conventionsTotal !== undefined
                      ? [{ icon: FileCheck, label: "Conventions suivies", detail: conventionsDetail, value: stats.conventionsTotal, href: "/conventions" }]
                      : [{ icon: Users, label: "Organisations partenaires", detail: `${techCommunities} ${plural(techCommunities, "communauté tech", "communautés tech")}`, value: stats.communitiesTotal, href: "/communautes" }]),
                  ].map((r) => (
                    <li key={r.label} className="border-t border-[#F1F4F8] first:border-t-0">
                      <Link href={r.href} className="flex items-center gap-3 py-2.5">
                        <span className="grid size-[34px] shrink-0 place-items-center rounded-[2px] bg-[#EEF2FA] text-blue"><r.icon aria-hidden className="size-4" strokeWidth={1.75} /></span>
                        <span className="min-w-0 flex-1">
                          <b className="block text-[13.5px] font-semibold leading-[19px]">{r.label}</b>
                          <span className="mt-px block text-[12px] leading-[16px] text-[#64748B]">{r.detail}</span>
                        </span>
                        <em className={`text-[20px] font-bold not-italic tabular-nums ${r.value ? "text-ink" : "text-[#64748B]"}`}>{formatNumber(r.value)}</em>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid grid-cols-1 gap-2.5 px-5 pb-5 pt-4 sm:grid-cols-2">
                <AdminGate>
                <Link href="/conventions?nouvelle=1" className="inline-flex h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] bg-blue px-2 text-[12.5px] font-semibold text-white transition-[background-color,transform] hover:bg-blue-hover active:scale-[0.98]">
                  <FileCheck aria-hidden className="size-3.5" strokeWidth={1.75} /> Enregistrer une convention
                </Link>
                </AdminGate>
                <AdminGate>
                <Link href="/notion" className="inline-flex h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#DCE2EC] bg-white px-2 text-[12.5px] font-semibold text-ink transition-[border-color,color,transform] hover:border-blue hover:text-blue active:scale-[0.98]">
                  <RefreshCw aria-hidden className="size-3.5" strokeWidth={1.75} /> Synchroniser Notion
                </Link>
                </AdminGate>
              </div>
            </div>
          </Reveal>

          <Reveal className="xl:col-span-3" delay={0.12}>
            <div className={`${card} flex h-full flex-col`}>
              <div className="relative h-[92px] shrink-0 bg-[#EEF2FA]">
                <Image src={PHOTOS.jardins.src} alt={PHOTOS.jardins.alt} fill sizes="(min-width: 1280px) 340px, 100vw" className="photo object-cover [object-position:center_55%]" />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[rgba(15,23,42,.55)] to-transparent to-60%" />
                <span className="absolute bottom-2.5 left-3 text-[12px] font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,.5)]">Jardins de l&apos;IFT</span>
              </div>
              <div className="px-[18px] pb-1.5 pt-3.5"><h2 className="text-[15px] font-bold tracking-[-0.01em]">Référentiel des 6 espaces IFT</h2></div>
              <ul className="flex flex-1 flex-col justify-between px-[18px] pb-3">
                {OFFICIAL_SPACES.map((s) => (
                  <li key={s} className="border-t border-[#F1F4F8] first:border-t-0">
                    <Link href={`/evenements?espace=${s}`} className="flex items-baseline justify-between gap-3 py-[7px] hover:text-blue">
                      <b className="whitespace-nowrap text-[13px] font-semibold">{SPACES[s].label}</b>
                      <span className="text-right text-[11.5px] leading-[16px] text-ink-2 tabular-nums">{SPACE_SHORT[s]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </section>
      </div>
    </div>
  );
}
