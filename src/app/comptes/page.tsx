import { Restricted } from "@/components/restricted";
import { Page, PageIntro } from "@/components/ui";
import { UsersBoard } from "@/components/users-board";
import { audit, authorizePage, getAccess } from "@/lib/auth";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "Comptes", robots: { index: false, follow: false } };

/** Gestion des comptes : réservée à ADMIN_IFT. */
export default async function UsersPage() {
  const target = { action: "user.list", resourceType: "user" };
  const { actor, granted } = await authorizePage("users:manage", target);
  if (!granted) {
    return (
      <Restricted
        actor={actor}
        eyebrow="Comptes"
        title="Gestion des comptes"
        lead="La création des comptes, l'attribution des rôles et des communautés sont réservées à l'administration de l'Institut Français du Togo."
        path="/comptes"
      />
    );
  }
  const [users, communities] = await Promise.all([(await getAccess()).listUsers(), (await getRepository()).listCommunities()]);
  await audit(actor, { ...target, detail: { total: users.length, via: "page" } });
  const options = communities.map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const sorted = [...users].sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name, "fr"));
  return (
    <Page>
      <PageIntro
        eyebrow={`Comptes · ${users.length} compte${users.length > 1 ? "s" : ""}`}
        title="Comptes et rôles"
        lead="Chaque personne dispose d'un compte individuel. L'administration de l'IFT accède à tout ; un responsable de communauté, aux seules communautés qui lui sont attribuées. Les mots de passe ne sont jamais lisibles : seule leur empreinte est conservée."
      />
      <UsersBoard users={sorted} communities={options} selfId={actor.userId} />
    </Page>
  );
}
