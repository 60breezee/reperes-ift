import Link from "next/link";
import { Restricted } from "@/components/restricted";
import { Empty, Page, PageIntro, Status, buttonClass } from "@/components/ui";
import { AUDIT_ACTIONS, AUDIT_OUTCOME, AUDIT_RESOURCES, auditActionLabel } from "@/lib/access/audit-labels";
import { ROLE_LABELS } from "@/lib/access/roles";
import { audit, authorizePage, getAccess } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import type { AuditOutcome } from "@/lib/repository/access-types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Journal d'audit", robots: { index: false, follow: false } };

const PAGE_SIZE = 100;

/** Journal d'audit : lecture seule, réservé à ADMIN_IFT. Aucune entrée ne peut être modifiée ni supprimée. */
export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const target = { action: "audit.read", resourceType: "audit" };
  const { actor, granted } = await authorizePage("audit:read", target);
  if (!granted) {
    return (
      <Restricted
        actor={actor}
        eyebrow="Journal"
        title="Journal d'audit"
        lead="Le journal des connexions et des opérations sensibles est réservé à l'administration de l'Institut Français du Togo."
        path="/journal"
      />
    );
  }
  const raw = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const filters = {
    action: raw.action && AUDIT_ACTIONS.includes(raw.action) ? raw.action : undefined,
    outcome: raw.resultat && raw.resultat in AUDIT_OUTCOME ? (raw.resultat as AuditOutcome) : undefined,
    resourceType: raw.ressource && raw.ressource in AUDIT_RESOURCES ? raw.ressource : undefined,
    userId: raw.compte?.slice(0, 80) || undefined,
    before: raw.avant && !Number.isNaN(Date.parse(raw.avant)) ? new Date(raw.avant).toISOString() : undefined,
  };
  const access = await getAccess();
  const [entries, users] = await Promise.all([access.listAudit({ ...filters, limit: PAGE_SIZE }), access.listUsers()]);
  await audit(actor, { ...target, detail: { via: "page" } });
  const userById = new Map(users.map((u) => [u.id, u]));
  const query = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const all = { action: filters.action, resultat: filters.outcome, ressource: filters.resourceType, compte: filters.userId, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) params.set(k, v);
    const s = params.toString();
    return s ? `/journal?${s}` : "/journal";
  };
  const filtered = Boolean(filters.action || filters.outcome || filters.resourceType || filters.userId || filters.before);
  const last = entries.at(-1);

  return (
    <Page>
      <PageIntro
        eyebrow="Journal · lecture seule"
        title="Journal d'audit"
        lead="Connexions, consultations de conventions, créations, modifications, suppressions et refus d'accès. Les entrées sont ajoutées par le serveur : aucune ne peut être modifiée ni supprimée depuis le portail."
      />

      <form method="get" action="/journal" className="grid gap-4 border-b border-line pb-6 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto] lg:items-end" aria-label="Filtrer le journal">
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="mono-label">Action</span>
          <select name="action" defaultValue={filters.action ?? ""} className="field">
            <option value="">Toutes les actions</option>
            {AUDIT_ACTIONS.map((a) => <option key={a} value={a}>{auditActionLabel(a)}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="mono-label">Ressource</span>
          <select name="ressource" defaultValue={filters.resourceType ?? ""} className="field">
            <option value="">Toutes</option>
            {Object.entries(AUDIT_RESOURCES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="mono-label">Résultat</span>
          <select name="resultat" defaultValue={filters.outcome ?? ""} className="field">
            <option value="">Tous</option>
            {(Object.keys(AUDIT_OUTCOME) as AuditOutcome[]).map((o) => <option key={o} value={o}>{AUDIT_OUTCOME[o].label}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="mono-label">Compte</span>
          <select name="compte" defaultValue={filters.userId ?? ""} className="field">
            <option value="">Tous</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <div className="flex gap-3">
          <button type="submit" className={buttonClass.primary}>Filtrer</button>
          {filtered ? <Link href="/journal" className={buttonClass.secondary}>Tout afficher</Link> : null}
        </div>
      </form>

      {entries.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13.5px]">
            <thead className="border-b border-line tabular-nums text-[10.5px] uppercase tracking-[0.08em] text-stone">
              <tr>
                <th className="py-2.5 pr-4 font-normal">Date et heure</th>
                <th className="py-2.5 pr-4 font-normal">Compte</th>
                <th className="py-2.5 pr-4 font-normal">Action</th>
                <th className="py-2.5 pr-4 font-normal">Ressource</th>
                <th className="py-2.5 font-normal">Résultat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {entries.map((e) => {
                const user = e.userId ? userById.get(e.userId) : undefined;
                const system = !e.userId && e.action === "user.bootstrap";
                const detail = e.detail ? Object.entries(e.detail).map(([k, v]) => `${k} : ${v === true ? "oui" : v === false ? "non" : (v ?? "—")}`).join(" · ") : "";
                return (
                  <tr key={e.id} className="align-top">
                    <td className="whitespace-nowrap py-3 pr-4 tabular-nums text-[12.5px] text-ink-2">{formatDateTime(e.at)}</td>
                    <td className="py-3 pr-4">
                      <span className="block font-semibold">{user ? user.name : e.userId ? "Compte supprimé" : system ? "Serveur" : "Visiteur"}</span>
                      <span className="block text-[12px] text-stone">{system ? "Opération automatique" : ROLE_LABELS[e.role]}</span>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="block">{auditActionLabel(e.action)}</span>
                      {detail ? <span className="block max-w-[46ch] text-[12px] leading-[17px] text-stone">{detail}</span> : null}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="block">{AUDIT_RESOURCES[e.resourceType] ?? e.resourceType}</span>
                      {e.resourceId ? <span className="block break-all tabular-nums text-[12px] text-stone">{e.resourceId}</span> : null}
                    </td>
                    <td className="py-3"><Status tone={AUDIT_OUTCOME[e.outcome].tone}>{AUDIT_OUTCOME[e.outcome].label}</Status></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-8"><Empty>Aucune entrée ne correspond à ces critères.</Empty></div>
      )}

      <div className="mb-16 mt-6 flex flex-wrap items-center gap-4 text-[13px] text-stone">
        <span>{entries.length} entrée{entries.length > 1 ? "s" : ""} affichée{entries.length > 1 ? "s" : ""}, de la plus récente à la plus ancienne.</span>
        {last && entries.length === PAGE_SIZE ? <Link href={query({ avant: last.at })} className="font-semibold text-blue hover:text-blue-hover">Entrées plus anciennes</Link> : null}
      </div>
    </Page>
  );
}
