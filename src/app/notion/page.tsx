import Link from "next/link";
import { NotionConnectForm, NotionImportPanel } from "@/components/notion-panel";
import { Badge, Empty, Page, PageHeader, Panel } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { SYNC_STATUS } from "@/lib/labels";
import { describeNotionError } from "@/lib/notion/client";
import { previewNotionImport, type ImportPreview } from "@/lib/notion/sync";
import { getActiveNotion } from "@/lib/notion/server";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notion" };

const FIELD_LABELS: Record<string, string> = {
  title: "Titre",
  date: "Dates",
  category: "Catégorie",
  status: "Statut",
  space: "Espace IFT",
  expected: "Public attendu",
  actual: "Participants",
  budget: "Budget",
  reference: "Référence Repères",
  summary: "Résumé",
};

export default async function NotionPage() {
  const repo = await getRepository();
  const [active, logs] = await Promise.all([getActiveNotion(), repo.listSyncLogs(30)]);
  let connection: Awaited<ReturnType<NonNullable<typeof active>["service"]["testConnection"]>> | null = null;
  let preview: ImportPreview | null = null;
  let error: string | null = null;
  if (active) {
    try {
      connection = await active.service.testConnection(active.databaseId);
      preview = await previewNotionImport(repo, active);
    } catch (e) {
      error = describeNotionError(e);
    }
  }
  const health = !active ? { tone: "info" as const, label: "Non connecté" } : error ? { tone: "err" as const, label: "Connexion interrompue" } : { tone: "ok" as const, label: "Connecté" };

  return (
    <Page>
      <PageHeader
        eyebrow="Notion"
        title="Synchronisation Notion"
        description="Retrouvez ici les fiches de votre base Notion et importez-les dans Repères en un clic. Les fiches déjà importées ne sont jamais dupliquées."
        actions={<Badge tone={health.tone}>{health.label}</Badge>}
      />
      {error ? <p className="mb-8 border-l-2 border-err pl-4 text-err">{error}</p> : null}
      <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-12">
          <Panel title="Fiches de la base Notion">
            {!active ? (
              <p className="rounded-2xl border border-line bg-white p-6 text-[14.5px] leading-[23px] text-ink-2">
                Notion n&apos;est pas connecté. Renseignez la connexion (colonne de droite) pour afficher les fiches de votre base Événements et les importer.
              </p>
            ) : preview ? (
              <div className="flex flex-col gap-5">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-2">
                  <span>
                    Connecté à la base « {preview.dataSourceTitle} »{connection?.workspaceName ? " · espace de travail " + connection.workspaceName : ""}
                  </span>
                </p>
                <NotionImportPanel preview={preview} />
              </div>
            ) : (
              <p className="rounded-2xl border border-err/30 bg-err/5 p-6 text-[14.5px] leading-[23px] text-err">
                Les fiches de Notion ne peuvent pas être lues pour le moment. Vérifiez la connexion, puis actualisez la page.
              </p>
            )}
          </Panel>
          {connection ? (
            <details className="group rounded-2xl border border-line bg-white">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                Réglages avancés : correspondance des champs
                <span aria-hidden className="text-stone transition-transform group-open:rotate-180">⌄</span>
              </summary>
              <div className="border-t border-line px-5 pb-5 pt-4">
                <p className="mb-4 text-[13.5px] leading-[21px] text-ink-2">
                  Repères associe automatiquement chaque champ à la propriété Notion du même nom : il n&apos;y a rien à modifier tant que l&apos;état indique « Mappée ».
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left text-[13px]">
                    <thead className="border-b border-line font-mono text-[10.5px] uppercase tracking-[0.08em] text-stone">
                      <tr>
                        <th className="py-2 font-normal">Champ Repères</th>
                        <th className="px-3 py-2 font-normal">Propriété Notion</th>
                        <th className="py-2 font-normal">État</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {connection.mapping.map((m) => (
                        <tr key={m.field}>
                          <td className="py-2">{FIELD_LABELS[m.field]}</td>
                          <td className="px-3 py-2 font-mono">{m.notionName ? m.notionName + " (" + m.notionType + ")" : "—"}</td>
                          <td className="py-2">{m.notionName ? <Badge tone="ok">Mappée</Badge> : <Badge tone="neutral">À configurer</Badge>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          ) : null}
          <p className="border-l-2 border-blue pl-4 text-[14.5px] leading-[23px] text-ink-2">
            Comptes rendus et documents se déposent dans{" "}
            <Link href="/impact?depot=1" className="font-semibold text-blue hover:text-blue-hover">Impact &amp; comptes rendus</Link>.
          </p>
          <Panel title="Journal des synchronisations">
            {logs.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead className="border-b border-line font-mono text-[10.5px] uppercase tracking-[0.08em] text-stone">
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
                        <td className="py-2 font-mono whitespace-nowrap">{formatDateTime(l.timestamp)}</td>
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
          {connection ? (
            <p className="border-b border-line py-3 text-[13px] text-ink-2">
              Espace de travail : {connection.workspaceName ?? "—"} · intégration : {connection.integrationName ?? "—"}
            </p>
          ) : null}
          <NotionConnectForm connected={Boolean(active)} source={active?.config.source ?? null} />
        </Panel>
      </div>
    </Page>
  );
}
