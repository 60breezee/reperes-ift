import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_MANAGER } from "./accounts";
import { expectNoBannedText, login } from "./helpers";

const COMMUNITY = { id: "com-figma-lome", slug: "friends-of-figma-lome" };
const REFERENT = { name: "Référente Des Essais", role: "Coordinatrice", email: "referente.essais@exemple.tg" };
const EVENT_TITLE = "Atelier d'essai du tableau de bord vivant";

async function asAdmin<T>(browser: Browser, baseURL: string | undefined, run: (page: Page, csrf: { "X-CSRF-Token": string }) => Promise<T>): Promise<T> {
  const page = await browser.newPage({ baseURL });
  try {
    return await run(page, await login(page));
  } finally {
    await page.close();
  }
}

/** Espace de gestion : tableau de bord vivant et suivi interne des communautés (référent). */
test.describe("espace de gestion", () => {
  test.describe.configure({ mode: "serial" });

  test("le menu présente les rubriques dans l'ordre prévu pour chaque rôle", async ({ page }) => {
    const menu = page.getByRole("navigation", { name: /^Navigation principale/ }).getByRole("link");
    await page.goto("/");
    await expect(menu).toHaveText(["Communautés", "Événements", "Impact", "À propos"]);
    await login(page, E2E_MANAGER);
    await page.goto("/gestion");
    await expect(menu).toHaveText(["Tableau de bord", "Communautés", "Événements", "Impact", "À propos"]);
    await login(page);
    await page.goto("/gestion");
    await expect(menu).toHaveText(["Tableau de bord", "Communautés", "Événements", "Conventions", "Impact", "Notion", "À propos"]);
  });

  test("le tableau de bord de l'administration se met à jour sans rechargement", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "bureau-1440", "données de l'essai créées une seule fois");
    await login(page);
    await page.goto("/gestion");
    await expect(page.getByRole("status").filter({ hasText: "En direct" })).toContainText(/mis à jour à \d{2}:\d{2}/);
    await expect(page.getByRole("heading", { level: 2, name: "À traiter" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Rythme des événements" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Événements enregistrés par mois" }).getByRole("listitem")).toHaveCount(6);
    await expect(page.getByRole("heading", { level: 2, name: "Activité récente" })).toBeVisible();
    await expectNoBannedText(page);

    const total = page.locator('main a[href="/evenements"] [data-value]');
    const before = Number(await total.getAttribute("data-value"));
    await page.evaluate(() => Object.assign(window, { __sameDocument: true }));

    // Une fiche créée ailleurs (autre onglet, autre administrateur) apparaît à l'actualisation.
    const created = await asAdmin(browser, info.project.use.baseURL, async (admin, csrf) => {
      const res = await admin.request.post("/api/events", {
        headers: csrf,
        data: { title: EVENT_TITLE, category: "numerique", startDate: "2027-01-20", endDate: "2027-01-20", space: "salle-conference", venue: "", status: "planifie", summary: "", notes: "", communityIds: [] },
      });
      expect(res.status()).toBe(201);
      return (await res.json()).event as { id: string; slug: string };
    });
    try {
      await page.getByRole("button", { name: "Actualiser" }).click();
      await expect(total).toHaveAttribute("data-value", String(before + 1));
      await expect(total).toHaveText(String(before + 1));
      const feed = page.getByRole("list", { name: "Dernières opérations consignées" });
      await expect(feed.getByText("Création d'un événement").first()).toBeVisible();
      await expect(feed.getByRole("link", { name: EVENT_TITLE }).first()).toHaveAttribute("href", `/evenements/${created.slug}`);
      expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
    } finally {
      await asAdmin(browser, info.project.use.baseURL, async (admin, csrf) => {
        await admin.request.delete(`/api/events/${created.id}`, { headers: csrf });
      });
    }
  });

  test("le tableau de bord d'un responsable ne montre ni conventions, ni journal, ni comptes", async ({ page }) => {
    await login(page, E2E_MANAGER);
    await page.goto("/gestion");
    await expect(page.getByRole("heading", { level: 2, name: "À traiter" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Rythme des événements" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Activité récente" })).toHaveCount(0);
    const main = page.getByRole("main");
    await expect(main.getByText(/convention/i)).toHaveCount(0);
    await expect(main.getByText(/compte en attente|comptes en attente/)).toHaveCount(0);
    await expect(main.locator('a[href="/journal"], a[href="/comptes"], a[href="/conventions"]')).toHaveCount(0);
  });

  test("l'administration saisit le référent d'une communauté, qui reste invisible du public", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "bureau-1440", "données de l'essai créées une seule fois");
    await login(page);
    await page.goto(`/communautes/${COMMUNITY.slug}`);
    await page.getByRole("button", { name: "Modifier" }).click();
    const form = page.getByRole("form", { name: "Modifier la communauté" });
    await expect(form.getByRole("group", { name: "Suivi interne" })).toBeVisible();
    await form.getByLabel("Nom du référent (facultatif)").fill(REFERENT.name);
    await form.getByLabel("Fonction du référent (facultatif)").fill(REFERENT.role);
    await form.getByLabel("Adresse e-mail du référent (facultatif)").fill(REFERENT.email);
    await form.getByLabel("Nombre de membres (facultatif)").fill("48");
    await form.getByLabel("Suivi du partenariat (facultatif)").selectOption("actif");
    await form.getByRole("button", { name: "Enregistrer les modifications" }).click();
    try {
      await expect(page.getByText(`${REFERENT.name}, ${REFERENT.role}`)).toBeVisible();
      await expect(page.getByRole("link", { name: REFERENT.email })).toHaveAttribute("href", `mailto:${REFERENT.email}`);
      await expect(page.getByText("Membres déclarés")).toBeVisible();
      await expect(page.getByText("Suivi : Actif")).toBeVisible();

      const visitor = await browser.newPage({ baseURL: info.project.use.baseURL });
      try {
        for (const route of [`/communautes/${COMMUNITY.slug}`, "/communautes", `/api/communities/${COMMUNITY.id}`]) {
          const res = await visitor.goto(route);
          expect(res?.status(), route).toBe(200);
          const html = await visitor.content();
          expect(html, route).not.toContain(REFERENT.name);
          expect(html, route).not.toContain(REFERENT.email);
          expect(html, route).not.toContain("Membres déclarés");
          expect(html, route).not.toContain("Suivi : Actif");
        }
      } finally {
        await visitor.close();
      }
    } finally {
      await asAdmin(browser, info.project.use.baseURL, async (admin, csrf) => {
        await admin.request.patch(`/api/communities/${COMMUNITY.id}`, { headers: csrf, data: { contactName: null, contactRole: null, contactEmail: null, memberCount: null, partnershipStatus: null } });
      });
    }
  });
});
