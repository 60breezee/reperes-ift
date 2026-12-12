import { IngestionForm } from "@/components/extraction";
import { NotionConnectForm, NotionSyncButtons } from "@/components/notion-panel";
import { Badge, Empty, Page, PageHeader, Panel } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { SYNC_STATUS } from "@/lib/labels";
import { describeNotionError } from "@/lib/notion/client";
import { getActiveNotion } from "@/lib/notion/server";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Espace équipe" };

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
  let error: string | null = null;
  if (active) {
    try {
      connection = await active.service.testConnection(active.databaseId);
    } catch (e) {
      error = describeNotionError(e);
    }
  }
  const health = !active ? { tone: "info" as const, label: "Non connecté" } : error ? { tone: "err" as const, label: "Connexion interrompue" } : { tone: "ok" as const, label: "Connecté" };

  return (
    <Page>
      <PageHeader
        eyebrow="Espace équipe"
        title={<>Synchronisation et <em className="not-italic text-blue">documents</em></>}
        description="Réservé à l'équipe de l'Institut Français du Togo : synchronisation avec la base Notion des événements et dépôt de documents à archiver."
        actions={<Badge tone={health.tone}>{health.label}</Badge>}
      />
      {error ? <p className="mb-8 border-l-2 border-err pl-4 text-err">{error}</p> : null}
      <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-12">
          <Panel title="Synchronisation">
            {active ? (
              <NotionSyncButtons />
            ) : (
              <p className="border-b border-line py-3 text-[13px] text-ink-2">
                Notion n&apos;est pas connecté. Renseignez la connexion pour importer les fiches de la base Événements.
              </p>
            )}
          </Panel>
          {connection ? (
            <Panel title={`Correspondance des propriétés — ${connection.dataSourceTitle}`}>
              <table className="w-full text-left text-[13px]">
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
                      <td className="px-3 py-2 font-mono">{m.notionName ? `${m.notionName} (${m.notionType})` : "—"}</td>
                      <td className="py-2">{m.notionName ? <Badge tone="ok">Mappée</Badge> : <Badge tone="neutral">À configurer</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          ) : null}
          <Panel title="Dépôt d'un document">
            <p className="mb-4 max-w-[62ch] text-[14.5px] leading-[23px] text-ink-2">
              Programme, convention ou compte rendu : le texte est analysé et archivé, puis une fiche « À valider » peut être créée.
            </p>
            <IngestionForm />
          </Panel>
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
