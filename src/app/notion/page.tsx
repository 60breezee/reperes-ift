import Link from "next/link";
import { Suspense } from "react";
import { NotionConnectForm, NotionImportPanel } from "@/components/notion-panel";
import { Badge, Empty, Page, PageHeader, Panel } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { SYNC_STATUS } from "@/lib/labels";
import { describeNotionError } from "@/lib/notion/client";
import { previewNotionImport, type ImportPreview } from "@/lib/notion/sync";
import { getActiveNotion, testConnectionCached } from "@/lib/notion/server";
import { Restricted } from "@/components/restricted";
import { authorizePage, getScopedData } from "@/lib/auth";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notion", robots: { index: false, follow: false } };

const FIELD_LABELS: Record<string, string> = {
  title: "Titre",
  date: "Dates",
  category: "Catégorie",
  status: "Statut",
  space: "Espace IFT",
  expected: "Public attendu",
  actual: "Participants",
  reference: "Référence Repères",
  summary: "Résumé",
};

const SKELETON = "animate-pulse rounded-[2px] border border-line bg-white";

/** Connexion et fiches Notion : chargées après l'affichage de la page (appels à l'API Notion). */
async function NotionLive({ active }: { active: Awaited<ReturnType<typeof getActiveNotion>> }) {
  const repo = await getRepository();
  let connection: Awaited<ReturnType<typeof testConnectionCached>> | null = null;
  let preview: ImportPreview | null = null;
  let error: string | null = null;
  if (active) {
    try {
      connection = await testConnectionCached(active);
      preview = await previewNotionImport(repo, active);
    } catch (e) {
      error = describeNotionError(e);
    }
  }
  const health = !active ? { tone: "info" as const, label: "Non connecté" } : error ? { tone: "err" as const, label: "Connexion interrompue" } : { tone: "ok" as const, label: "Connecté" };
  const dot = health.tone === "ok" ? "bg-ok" : health.tone === "err" ? "bg-err" : "bg-stone";

  return (
    <div className="flex min-w-0 flex-col gap-12">
      <section aria-labelledby="fiches-notion" className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <h2 id="fiches-notion" className="text-[20px] font-bold leading-[28px] tracking-[-0.01em]">Fiches de la base Notion</h2>
          <span className={`inline-flex h-8 items-center gap-2 rounded-[2px] border px-3 text-[13.5px] font-semibold ${health.tone === "ok" ? "border-ok/40 bg-ok/5 text-ok" : health.tone === "err" ? "border-err/40 bg-err/5 text-err" : "border-line bg-white text-ink-2"}`}>
            <span aria-hidden className={`size-2 rounded-full ${dot}`} />
            {health.label}
          </span>
        </div>
        {error ? <p className="mb-6 border-l-2 border-err pl-4 text-err">{error}</p> : null}
        {!active ? (
          <p className="rounded-[2px] border border-line bg-white p-6 text-[14.5px] leading-[23px] text-ink-2">
            Notion n&apos;est pas connecté. Renseignez la connexion (colonne de droite) pour afficher les fiches de votre base Événements et les importer.
          </p>
        ) : preview ? (
          <div className="flex flex-col gap-5">
            <p className="text-[14px] text-ink-2">
              Base « {preview.dataSourceTitle} »{connection?.workspaceName ? " · espace de travail " + connection.workspaceName : ""}
            </p>
            <NotionImportPanel preview={preview} />
          </div>
        ) : (
          <p className="rounded-[2px] border border-err/30 bg-err/5 p-6 text-[14.5px] leading-[23px] text-err">
            Les fiches de Notion ne peuvent pas être lues pour le moment. Vérifiez la connexion, puis actualisez la page.
          </p>
        )}
      </section>
      {connection ? (
        <details className="group rounded-[2px] border border-line bg-white">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
            Réglages avancés : correspondance des champs
            <span aria-hidden className="text-stone transition-transform group-open:rotate-180">⌄</span>
          </summary>
          <div className="border-t border-line px-5 pb-5 pt-4">
            <p className="mb-4 text-[13.5px] leading-[21px] text-ink-2">
              Repères relie automatiquement chaque information à la colonne Notion du même nom : il n&apos;y a rien à modifier tant que l&apos;état indique « Reliée ».
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-[13px]">
                <thead className="border-b border-line tabular-nums text-[10.5px] uppercase tracking-[0.08em] text-stone">
                  <tr>
                    <th className="py-2 font-normal">Information Repères</th>
                    <th className="px-3 py-2 font-normal">Colonne Notion</th>
                    <th className="py-2 font-normal">État</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {connection.mapping
                    .filter((m) => m.field in FIELD_LABELS)
                    .map((m) => (
                      <tr key={m.field}>
                        <td className="py-2">{FIELD_LABELS[m.field]}</td>
                        <td className="px-3 py-2">{m.notionName ?? "—"}</td>
                        <td className="py-2">{m.notionName ? <Badge tone="ok">Reliée</Badge> : <Badge tone="neutral">Colonne absente</Badge>}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      ) : null}
    </div>
  );
}

function NotionSkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-5" aria-busy="true" aria-label="Chargement des fiches Notion">
      <div className="flex items-center justify-between pb-4">
        <h2 className="text-[20px] font-bold leading-[28px] tracking-[-0.01em]">Fiches de la base Notion</h2>
        <span className="text-[13.5px] text-stone">Lecture de Notion…</span>
      </div>
      <div className={`${SKELETON} h-[92px]`} />
      <div className={`${SKELETON} h-[240px]`} />
    </div>
  );
}

export default async function NotionPage() {
  const { actor, granted } = await authorizePage("notion:manage", { action: "notion.status", resourceType: "notion" });
  if (!granted) {
    return (
      <Restricted
        actor={actor}
        eyebrow="Notion"
        title="Synchronisation Notion"
        lead="La connexion à Notion, l'import et l'export des fiches sont réservés à l'administration de l'Institut Français du Togo."
        path="/notion"
      />
    );
  }
  const [active, logs] = await Promise.all([getActiveNotion(), (await getScopedData(actor)).listSyncLogs(30)]);

  return (
    <Page>
      <PageHeader
        eyebrow="Notion"
        title="Synchronisation Notion"
        description="Retrouvez ici les fiches de votre base Notion et importez-les dans Repères en un clic. Les fiches déjà importées ne sont jamais dupliquées."
      />
      <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-12">
          <Suspense fallback={<NotionSkeleton />}>
            <NotionLive active={active} />
          </Suspense>
          <p className="border-l-2 border-blue pl-4 text-[14.5px] leading-[23px] text-ink-2">
            Comptes rendus et documents se déposent dans{" "}
            <Link href="/impact?depot=1" className="font-semibold text-blue hover:text-blue-hover">Impact &amp; comptes rendus</Link>.
          </p>
          <Panel title="Journal des synchronisations">
            {logs.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead className="border-b border-line tabular-nums text-[10.5px] uppercase tracking-[0.08em] text-stone">
                    <tr>
                      <th className="py-2 font-normal">Date</th>
                      <th className="px-3 py-2 font-normal">Sens</th>
                      <th className="px-3 py-2 font-normal">Élément</th>
                      <th className="px-3 py-2 font-normal">Détail</th>
                      <th className="py-2 font-normal">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 tabular-nums whitespace-nowrap">{formatDateTime(l.timestamp)}</td>
                        <td className="px-3 py-2">{l.direction === "import" ? "Notion → Repères" : "Repères → Notion"}</td>
                        <td className="px-3 py-2">{l.target}</td>
                        <td className="px-3 py-2 text-ink-2">{l.detail}</td>
                        <td className="py-2">
                          <Badge tone={SYNC_STATUS[l.status].tone}>{SYNC_STATUS[l.status].label}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>Aucune synchronisation pour l&apos;instant.</Empty>
            )}
          </Panel>
        </div>
        <Panel title="Connexion">
          <NotionConnectForm connected={Boolean(active)} source={active?.config.source ?? null} />
        </Panel>
      </div>
    </Page>
  );
}
