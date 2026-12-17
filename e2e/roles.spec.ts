import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN, E2E_MANAGER, type E2EAccount } from "./accounts";
import { login, loginThroughForm } from "./helpers";

const RESERVED = ["/conventions", "/notion", "/comptes", "/journal"];
const CONVENTION = "Convention confidentielle des essais de rôles";

async function expectRestricted(page: Page, route: string, message: RegExp) {
  const res = await page.goto(route);
  expect(res?.status(), route).toBe(200);
  await expect(page.getByTestId("acces-reserve"), route).toContainText(message);
}

/** Contrôle d'accès par rôle, vu depuis le navigateur : visiteur, responsable de communauté, administration. */
test.describe("accès par rôle", () => {
  test.describe.configure({ mode: "serial" });
  let conventionId = "";

  test.beforeAll(async ({ browser }, info) => {
    if (info.project.name !== "bureau-1440") return;
    const page = await browser.newPage({ baseURL: info.project.use.baseURL });
    const csrf = await login(page);
    const created = await page.request.post("/api/conventions", {
      headers: csrf,
      data: { communityId: E2E_MANAGER.communityId, title: CONVENTION, status: "signee", signedAt: "2026-11-02", endDate: "2027-01-10", summary: "Clause réservée à la direction." },
    });
    expect(created.status()).toBe(201);
    conventionId = (await created.json()).convention.id;
    await page.close();
  });

  test.afterAll(async ({ browser }, info) => {
    if (!conventionId) return;
    const page = await browser.newPage({ baseURL: info.project.use.baseURL });
    const csrf = await login(page);
    await page.request.delete(`/api/conventions/${conventionId}`, { headers: csrf });
    await page.close();
  });

  test("un visiteur ne voit ni les conventions, ni les rubriques réservées", async ({ page }, info) => {
    test.skip(info.project.name !== "bureau-1440", "données de l'essai créées une seule fois");
    await page.goto("/");
    const nav = page.getByRole("navigation").first();
    await expect(nav.getByRole("link", { name: "Événements" })).toBeVisible();
    for (const label of ["Conventions", "Notion", "Tableau de bord"]) await expect(nav.getByRole("link", { name: label, exact: true })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Administration du portail" })).toHaveCount(0);

    for (const route of RESERVED) {
      await expectRestricted(page, route, /Connectez-vous avec un compte autorisé/);
      await expect(page.getByRole("link", { name: "Se connecter" })).toHaveAttribute("href", `/connexion?retour=${encodeURIComponent(route)}`);
      await expect(page.locator("body")).not.toContainText(CONVENTION);
    }
    await page.goto("/compte");
    await expect(page).toHaveURL(/\/connexion\?retour=(%2F|\/)compte$/);

    // La fiche de la communauté, le tableau de bord et l'assistant ne laissent rien paraître de la convention.
    for (const route of ["/", "/gestion", "/a-propos", "/communautes", "/communautes/les-pros-de-la-tech", "/impact"]) {
      await page.goto(route);
      const html = await page.content();
      expect(html, route).not.toContain(CONVENTION);
      expect(html, route).not.toContain("Clause réservée");
      expect(html, route).not.toContain(conventionId);
    }
    await page.goto("/recherche");
    await page.getByPlaceholder("Programmation, espaces, organisations partenaires…").fill("Où en sont les conventions ?");
    await page.getByRole("button", { name: "Interroger" }).click();
    await expect(page.getByText("Les conventions sont réservées à l'administration de l'IFT")).toBeVisible();
    await expect(page.locator("body")).not.toContainText(CONVENTION);

    for (const url of ["/api/conventions", `/api/conventions/${conventionId}`, "/api/alerts/conventions"]) expect((await page.request.get(url)).status(), url).toBe(401);
    const stats = (await (await page.request.get("/api/stats")).json()).stats as Record<string, unknown>;
    expect(Object.keys(stats).filter((k) => /convention/i.test(k))).toEqual([]);
  });

  test("un responsable ne voit que sa communauté, jamais les conventions", async ({ page }, info) => {
    test.skip(info.project.name !== "bureau-1440", "données de l'essai créées une seule fois");
    await loginThroughForm(page, E2E_MANAGER);
    await expect(page.getByRole("button", { name: /Déconnexion|Se déconnecter/ })).toBeVisible();
    const nav = page.getByRole("navigation").first();
    for (const label of ["Conventions", "Notion"]) await expect(nav.getByRole("link", { name: label, exact: true })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Administration du portail" })).toHaveCount(0);

    for (const route of RESERVED) {
      await expectRestricted(page, route, /Votre compte \(Responsable de communauté\) n'a pas accès/);
      await expect(page.locator("body")).not.toContainText(CONVENTION);
    }
    for (const url of ["/api/conventions", `/api/conventions/${conventionId}`, "/api/alerts/conventions", "/api/users", "/api/audit", "/api/notion/status"]) {
      expect((await page.request.get(url)).status(), url).toBe(403);
    }

    await page.goto("/communautes");
    await expect(page.locator("a.community-card")).toHaveCount(1);
    await expect(page.locator("a.community-card")).toContainText("Les Pros de la Tech");
    await page.goto("/communautes/les-pros-de-la-tech");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Les Pros de la Tech");
    expect(await page.content()).not.toContain(CONVENTION);

    const others = ((await (await page.request.get("/api/communities")).json()).communities as { id: string }[]).map((c) => c.id);
    expect(others).toEqual([E2E_MANAGER.communityId]);
    await expectRestricted(page, "/communautes/notion-togo", /n'a pas accès/);
    await expect(page.locator("body")).not.toContainText("Première communauté Notion");
    expect((await page.request.get("/api/communities/com-notion-togo")).status()).toBe(403);

    const events = (await (await page.request.get("/api/events")).json()).events as { communityIds: string[] }[];
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.communityIds.includes(E2E_MANAGER.communityId))).toBe(true);
  });

  test("l'administration consulte les conventions, les comptes et le journal", async ({ page }, info) => {
    test.skip(info.project.name !== "bureau-1440", "données de l'essai créées une seule fois");
    await loginThroughForm(page);
    await expect(page.getByRole("button", { name: /Déconnexion|Se déconnecter/ })).toBeVisible();
    const nav = page.getByRole("navigation").first();
    for (const label of ["Conventions", "Notion"]) await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
    const administration = page.getByRole("navigation", { name: "Administration du portail" });
    await expect(administration.getByRole("link", { name: "Comptes et rôles" })).toHaveAttribute("href", "/comptes");
    await expect(administration.getByRole("link", { name: "Journal d'audit" })).toHaveAttribute("href", "/journal");
    // L'en-tête de l'administration tient dans la largeur de l'écran.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

    await page.goto("/conventions");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Suivi des conventions signées");
    await expect(page.getByText(CONVENTION).first()).toBeVisible();
    await page.goto("/communautes/les-pros-de-la-tech");
    await expect(page.getByRole("link", { name: CONVENTION })).toBeVisible();

    await page.goto("/comptes");
    await expect(page.getByRole("heading", { level: 2, name: E2E_ADMIN.name })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: E2E_MANAGER.name })).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/scrypt|passwordHash/);

    // Les refus opposés au visiteur et au responsable figurent au journal, avec leur auteur.
    await page.goto("/journal?resultat=refuse&ressource=convention");
    const rows = page.locator("tbody tr");
    await expect(rows.filter({ hasText: E2E_MANAGER.name }).filter({ hasText: "Refusé" }).first()).toBeVisible();
    await expect(rows.filter({ hasText: "Visiteur" }).filter({ hasText: "Refusé" }).first()).toBeVisible();
    await page.goto("/journal?ressource=convention&resultat=succes");
    await expect(rows.filter({ hasText: E2E_ADMIN.name }).filter({ hasText: conventionId }).first()).toBeVisible();
    // Lecture seule : aucune action d'écriture n'est proposée sur le journal.
    await expect(page.getByRole("button", { name: /Supprimer|Modifier|Effacer|Vider/ })).toHaveCount(0);
    for (const method of ["POST", "PUT", "PATCH", "DELETE"] as const) expect((await page.request.fetch("/api/audit", { method })).status(), method).toBe(405);
  });

  test("un nouveau compte donne son accord et choisit son mot de passe avant tout accès", async ({ page }, info) => {
    test.skip(info.project.name !== "bureau-1440", "écriture testée une seule fois");
    const account: E2EAccount = {
      email: `nouveau.${Date.now()}@exemple.tg`,
      name: "Nouvelle Administratrice",
      initialPassword: "Provisoire-Nouveau-2026",
      password: "Une phrase rien que pour moi",
    };

    // L'administration crée le compte depuis la page « Comptes ».
    await loginThroughForm(page);
    await expect(page.getByRole("button", { name: /Déconnexion|Se déconnecter/ })).toBeVisible();
    await page.goto("/comptes");
    await page.getByRole("button", { name: "Créer un compte" }).click();
    const sheet = page.getByRole("dialog", { name: "Créer un compte" });
    await sheet.getByLabel("Nom").fill(account.name);
    await sheet.getByLabel("Adresse e-mail").fill(account.email);
    await sheet.getByLabel("Rôle").selectOption("ADMIN_IFT");
    await sheet.getByLabel("Mot de passe provisoire").fill(account.initialPassword);
    await sheet.getByRole("button", { name: "Créer le compte" }).click();
    await expect(sheet).toBeHidden();
    const row = page.locator("li").filter({ hasText: account.email });
    await expect(row).toContainText("Accord en attente");
    await page.getByRole("button", { name: /Déconnexion|Se déconnecter/ }).click();
    await expect(page.getByTestId("acces-reserve")).toBeVisible();

    // Première connexion : le compte est tenu hors de tout accès tant qu'il n'est pas activé.
    await loginThroughForm(page, account, account.initialPassword);
    await expect(page).toHaveURL(/\/compte$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Activer votre compte");
    expect((await page.request.get("/api/conventions")).status()).toBe(403);
    await expectRestricted(page, "/conventions", /Terminez d'abord l'activation de votre compte/);
    await expect(page.getByRole("status").getByRole("link", { name: "Activer mon compte" })).toBeVisible();
    await page.getByTestId("acces-reserve").getByRole("link", { name: "Activer mon compte" }).click();

    const consent = page.getByRole("form", { name: "Conditions d'utilisation du compte" });
    await expect(consent.getByRole("button", { name: "Donner mon accord" })).toBeDisabled();
    await consent.getByRole("checkbox").check();
    await consent.getByRole("button", { name: "Donner mon accord" }).click();

    const password = page.getByRole("form", { name: "Changer de mot de passe" });
    await password.getByLabel("Mot de passe provisoire").fill(account.initialPassword);
    await password.getByLabel("Nouveau mot de passe", { exact: true }).fill(account.password);
    await password.getByLabel("Confirmer le nouveau mot de passe").fill("une autre saisie");
    await expect(password.getByRole("alert")).toContainText("Les deux saisies diffèrent.");
    await password.getByLabel("Confirmer le nouveau mot de passe").fill(account.password);
    await password.getByRole("button", { name: "Changer de mot de passe" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon compte");
    expect((await page.request.get("/api/conventions")).status()).toBe(200);

    // Déconnexion : la session est réellement fermée, l'ancien mot de passe ne fonctionne plus.
    await page.getByRole("button", { name: /Déconnexion|Se déconnecter/ }).click();
    await expect.poll(async () => (await page.request.get("/api/conventions")).status()).toBe(401);
    await loginThroughForm(page, account, account.initialPassword);
    await expect(page.getByRole("form", { name: "Connexion au portail" }).getByRole("alert")).toContainText("Adresse e-mail ou mot de passe incorrect");
    await loginThroughForm(page, account);
    await expect(page.getByRole("button", { name: /Déconnexion|Se déconnecter/ })).toBeVisible();

    // Nettoyage par l'administration : le compte d'essai est supprimé, sa session tombe avec lui.
    const admin = await page.context().browser()!.newPage({ baseURL: info.project.use.baseURL });
    const csrf = await login(admin);
    const users = (await (await admin.request.get("/api/users")).json()).users as { id: string; email: string }[];
    const created = users.find((u) => u.email === account.email)!;
    expect((await admin.request.delete(`/api/users/${created.id}`, { headers: csrf })).status()).toBe(200);
    await admin.close();
    expect((await page.request.get("/api/conventions")).status()).toBe(401);
  });
});
