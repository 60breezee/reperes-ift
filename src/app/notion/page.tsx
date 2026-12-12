import { NotionConnectForm, NotionSyncButtons } from "@/components/notion-panel";
import { Badge, Empty, PageHeader, Panel } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { SYNC_STATUS } from "@/lib/labels";
import { describeNotionError, NOTION_VERSION } from "@/lib/notion/client";
import { getActiveNotion } from "@/lib/notion/server";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connecteur Notion" };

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
  const health = !active ? { tone: "info" as const, label: "Mode démonstration" } : error ? { tone: "err" as const, label: "Connexion interrompue" } : { tone: "ok" as const, label: "Connecté" };

  return (
    <>
      <PageHeader
        title="Connecteur Notion"
        description={`Import des fiches depuis la base Événements et export des bilans en blocs Notion. API Notion ${NOTION_VERSION}.`}
        actions={<Badge tone={health.tone}>{health.label}</Badge>}
      />
      {error ? <p className="mb-6 rounded-panel bg-err-soft px-4 py-3 text-err">{error}</p> : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Synchronisation">
            {!active ? (
              <p className="border-b border-line px-5 py-3 text-[13px] text-fg-2">
                Aucune clé Notion configurée : les synchronisations sont simulées et journalisées, sans envoi de données.
              </p>
            ) : null}
            <NotionSyncButtons />
          </Panel>
          {connection ? (
            <Panel title={`Correspondance des propriétés — ${connection.dataSourceTitle}`}>
              <table className="w-full text-left text-[13px]">
                <thead className="bg-surface-2 text-fg-2">
                  <tr>
                    <th className="px-5 py-2 font-medium">Champ Repères</th>
                    <th className="px-3 py-2 font-medium">Propriété Notion</th>
                    <th className="px-5 py-2 font-medium">État</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {connection.mapping.map((m) => (
                    <tr key={m.field}>
                      <td className="px-5 py-2">{FIELD_LABELS[m.field]}</td>
                      <td className="px-3 py-2 font-mono">{m.notionName ? `${m.notionName} (${m.notionType})` : "—"}</td>
                      <td className="px-5 py-2">{m.notionName ? <Badge tone="ok">Mappée</Badge> : <Badge tone="neutral">À configurer</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          ) : null}
          <Panel title="Journal des synchronisations">
            {logs.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead className="bg-surface-2 text-fg-2">
                    <tr>
                      <th className="px-5 py-2 font-medium">Date</th>
                      <th className="px-3 py-2 font-medium">Sens</th>
                      <th className="px-3 py-2 font-medium">Élément</th>
                      <th className="px-3 py-2 font-medium">Détail</th>
                      <th className="px-5 py-2 font-medium">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-5 py-2 font-mono whitespace-nowrap">{formatDateTime(l.timestamp)}</td>
                        <td className="px-3 py-2">{l.direction === "import" ? "Notion → Repères" : "Repères → Notion"}</td>
                        <td className="px-3 py-2">{l.target}</td>
                        <td className="px-3 py-2 text-fg-2">{l.detail}</td>
                        <td className="px-5 py-2">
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
            <p className="border-b border-line px-5 py-3 text-[13px] text-fg-2">
              Espace de travail : {connection.workspaceName ?? "—"} · intégration : {connection.integrationName ?? "—"}
            </p>
          ) : null}
          <NotionConnectForm connected={Boolean(active)} source={active?.config.source ?? null} />
        </Panel>
      </div>
    </>
  );
}
