import { expect, test, type Browser, type Page } from "@playwright/test";
import { expectNoBannedText, login, loginThroughForm } from "./helpers";

const COMMUNITY = { id: "com-figma-lome", slug: "friends-of-figma-lome", name: "Friends of Figma Lomé" };
const EVENT = { id: "EVT-2026-0010", slug: "tech-meet-up-innover-avec-l-intelligence-artificielle" };
const PUBLIC_FIELDS = {
  themes: ["Design d'interface", "Prototypage"],
  publicEmail: "bonjour@communaute-essai.tg",
  links: [{ kind: "linkedin", url: "https://www.linkedin.com/company/communaute-essai" }],
  highlights: ["Collaboration confirmée pour les essais de la vitrine"],
  website: "https://communaute-essai.tg",
};
const CLEARED = { themes: null, publicEmail: null, links: null, highlights: null, website: null, iftPartner: null, contactName: null, contactEmail: null };

async function asAdmin<T>(browser: Browser, baseURL: string | undefined, run: (page: Page, csrf: { "X-CSRF-Token": string }) => Promise<T>): Promise<T> {
  const page = await browser.newPage({ baseURL });
  try {
    return await run(page, await login(page));
  } finally {
    await page.close();
  }
}

/** Vitrine publique : accueil, annuaire, fiches communautés et pages événement, vus sans compte. */
test.describe("vitrine publique", () => {
  test.describe.configure({ mode: "serial" });

  test.afterAll(async ({ browser }, info) => {
    if (info.project.name !== "bureau-1440") return;
    await asAdmin(browser, info.project.use.baseURL, async (page, csrf) => {
      await page.request.patch(`/api/communities/${COMMUNITY.id}`, { headers: csrf, data: CLEARED });
      await page.request.patch(`/api/events/${EVENT.id}`, { headers: csrf, data: { speakers: null, practicalInfo: null, infoUrl: null } });
    });
  });

  test("l'accueil présente l'écosystème, sans tableau de bord ni action de gestion", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("L’écosystème numérique du Togo prend forme ici.");
    await expect(page.getByRole("link", { name: "Explorer les communautés" })).toHaveAttribute("href", "/communautes");
    await expect(page.getByRole("link", { name: "Découvrir les événements" })).toHaveAttribute("href", "/evenements");
    await expect(page.getByRole("link", { name: "Accès équipe IFT" }).first()).toHaveAttribute("href", "/connexion");

    // Les chiffres sont ceux des fiches publiées : ils concordent avec l'API publique.
    const stats = (await (await page.request.get("/api/stats")).json()).stats as { communitiesTotal: number; eventsTotal: number };
    const figures = page.getByRole("region", { name: /en quelques chiffres/ });
    await expect(figures.locator("li", { hasText: "communautés recensées" })).toContainText(String(stats.communitiesTotal));
    await expect(figures.locator("li", { hasText: "événements enregistrés" })).toContainText(String(stats.eventsTotal));

    await expect(page.locator("a.community-card")).toHaveCount(6);
    await expect(page.locator("a.community-card").first()).toHaveAttribute("href", /^\/communautes\/.+/);
    await expect(page.getByRole("link", { name: /Tout l’annuaire/ })).toHaveAttribute("href", "/communautes");
    await expect(page.getByRole("link", { name: "Tout l’agenda" })).toHaveAttribute("href", "/evenements");

    // Rien de l'espace de gestion : ni indicateurs de pilotage, ni bouton d'écriture, ni rubrique réservée.
    await expect(page.getByRole("button", { name: /Nouvel événement|Synchroniser|Modifier|Supprimer/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^(Conventions|Notion|Tableau de bord|Comptes et rôles|Journal d'audit)$/ })).toHaveCount(0);
    await expectNoBannedText(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test("la recherche de l'accueil interroge la Mémoire avec les seules informations publiques", async ({ page }) => {
    await page.goto("/");
    const search = page.getByRole("search", { name: /Interroger la/ });
    await search.getByRole("searchbox").fill("Quelles communautés sont partenaires de l'IFT ?");
    await search.getByRole("button", { name: "Interroger" }).click();
    await expect(page).toHaveURL(/\/recherche\?q=/);
    await expect(page.getByText("Togo Créatif").first()).toBeVisible({ timeout: 15_000 });
  });

  test("la page À propos décrit le portail et renvoie vers l'Institut", async ({ page }) => {
    await page.goto("/a-propos");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Ce qui reste réservé" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /Site officiel/ })).toHaveAttribute("href", /^https:\/\/institutfrancais-togo\.com/);
    await expectNoBannedText(page);
  });

  test("l'annuaire se filtre par recherche, domaine et thématique", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "bureau-1440", "données de l'essai créées une seule fois");
    await asAdmin(browser, info.project.use.baseURL, async (admin, csrf) => {
      const res = await admin.request.patch(`/api/communities/${COMMUNITY.id}`, { headers: csrf, data: { ...PUBLIC_FIELDS, contactName: "Référente Privée", contactEmail: "referente.privee@exemple.tg" } });
      expect(res.status()).toBe(200);
    });

    await page.goto("/communautes");
    const cards = page.locator("a.community-card");
    const status = page.getByRole("status").filter({ hasText: /communauté/ });
    const total = await cards.count();
    expect(total).toBeGreaterThan(1);
    await expect(status).toHaveText(`${total} communautés`);

    // Domaine
    await page.getByRole("group", { name: "Domaine" }).getByRole("button", { name: /^Design/ }).click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText(COMMUNITY.name);
    await expect(page).toHaveURL(/domaine=Design/);
    await expect(status).toHaveText(`1 communauté sur ${total}`);
    await page.getByRole("button", { name: "Effacer les filtres" }).click();
    await expect(cards).toHaveCount(total);
    await expect(page).toHaveURL(/\/communautes$/);

    // Thématique, puis recherche libre (sans accent ni majuscule)
    await page.getByRole("group", { name: "Technologie ou thématique" }).getByRole("button", { name: /^Prototypage/ }).click();
    await expect(cards).toHaveCount(1);
    await expect(page).toHaveURL(/theme=Prototypage/);
    await page.getByRole("group", { name: "Technologie ou thématique" }).getByRole("button", { name: "Toutes" }).click();
    await page.getByRole("searchbox", { name: "Rechercher une communauté" }).fill("design d'INTERFACE");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText(COMMUNITY.name);

    // Le référent n'est pas un critère de recherche public.
    await page.getByRole("searchbox", { name: "Rechercher une communauté" }).fill("Référente Privée");
    await expect(cards).toHaveCount(0);
    await expect(page.getByText("Aucune communauté ne correspond à cette recherche.")).toBeVisible();
    await page.getByRole("button", { name: "Réinitialiser les filtres" }).click();
    await expect(cards).toHaveCount(total);

    // Une adresse filtrée s'ouvre directement sur le résultat.
    await page.goto("/communautes?theme=Prototypage");
    await expect(cards).toHaveCount(1);
    await expect(page.getByRole("group", { name: "Technologie ou thématique" }).getByRole("button", { name: /^Prototypage/ })).toHaveAttribute("aria-pressed", "true");
  });

  test("la fiche d'une communauté montre ses informations publiques, et le partenariat seulement s'il est validé", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "bureau-1440", "données de l'essai créées une seule fois");
    await page.goto(`/communautes/${COMMUNITY.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(COMMUNITY.name);
    for (const theme of PUBLIC_FIELDS.themes) await expect(page.getByRole("link", { name: theme, exact: true })).toHaveAttribute("href", `/communautes?theme=${encodeURIComponent(theme)}`);
    const contacts = page.locator("section", { has: page.getByRole("heading", { name: "Contacts et réseaux" }) });
    await expect(contacts.getByRole("link", { name: /Site/ })).toHaveAttribute("href", PUBLIC_FIELDS.website);
    await expect(contacts.getByRole("link", { name: PUBLIC_FIELDS.publicEmail })).toHaveAttribute("href", `mailto:${PUBLIC_FIELDS.publicEmail}`);
    const linkedin = contacts.getByRole("link", { name: /LinkedIn/ });
    await expect(linkedin).toHaveAttribute("href", PUBLIC_FIELDS.links[0].url);
    await expect(linkedin).toHaveAttribute("rel", /noopener/);
    await expect(page.getByRole("heading", { name: "Activités passées" })).toBeVisible();
    await expect(page.getByText(PUBLIC_FIELDS.highlights[0])).toBeVisible();

    // Ni référent, ni coordonnées privées, ni action de gestion.
    const html = await page.content();
    expect(html).not.toContain("Référente Privée");
    expect(html).not.toContain("referente.privee@exemple.tg");
    await expect(page.getByRole("button", { name: /Modifier|Supprimer/ })).toHaveCount(0);
    await expect(page.getByText("Partenaire de l'IFT")).toHaveCount(0);

    await asAdmin(browser, info.project.use.baseURL, async (admin, csrf) => {
      expect((await admin.request.patch(`/api/communities/${COMMUNITY.id}`, { headers: csrf, data: { iftPartner: true } })).status()).toBe(200);
    });
    await page.reload();
    await expect(page.getByText("Partenaire de l'IFT")).toBeVisible();
    await expectNoBannedText(page);
  });

  test("un intervenant ne paraît sur la page publique qu'avec son accord", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "bureau-1440", "écriture testée une seule fois");
    await loginThroughForm(page);
    await expect(page.getByRole("button", { name: /Déconnexion|Se déconnecter/ })).toBeVisible();
    await page.goto(`/evenements/${EVENT.slug}`);
    await page.getByRole("button", { name: "Modifier" }).click();
    const sheet = page.getByRole("dialog", { name: "Modifier l'événement" });
    const speakers = sheet.getByRole("group", { name: "Intervenants" });
    await sheet.getByRole("button", { name: "Ajouter un intervenant" }).click();
    await sheet.getByLabel("Nom de l'intervenant 1").fill("Première Intervenante");
    await sheet.getByLabel("Fonction de l'intervenant 1").fill("Conférence d'ouverture");
    // L'accord n'est jamais précoché.
    await expect(speakers.getByRole("checkbox").first()).not.toBeChecked();
    await speakers.getByRole("checkbox").first().check();
    await sheet.getByRole("button", { name: "Ajouter un intervenant" }).click();
    await sheet.getByLabel("Nom de l'intervenant 2").fill("Second Intervenant");
    await sheet.getByLabel("Informations pratiques").fill("Entrée libre, dans la limite des places disponibles.");
    await sheet.getByRole("button", { name: "Enregistrer les modifications" }).click();
    await expect(sheet).toBeHidden();

    // Fiche de travail : les deux intervenants, avec leur état de publication.
    const internal = page.locator("section", { has: page.getByRole("heading", { name: "Intervenants" }) });
    await expect(internal.locator("li", { hasText: "Première Intervenante" })).toContainText("Publié");
    await expect(internal.locator("li", { hasText: "Second Intervenant" })).toContainText("Non publié");

    // Page publique : un visiteur ne reçoit que la personne qui a donné son accord.
    const visitor = await browser.newPage({ baseURL: info.project.use.baseURL });
    await visitor.goto(`/evenements/${EVENT.slug}`);
    await expect(visitor.getByText("Première Intervenante")).toBeVisible();
    await expect(visitor.getByText("Conférence d'ouverture")).toBeVisible();
    await expect(visitor.getByText("Entrée libre, dans la limite des places disponibles.")).toBeVisible();
    expect(await visitor.content()).not.toContain("Second Intervenant");
    expect(JSON.stringify(await (await visitor.request.get(`/api/events/${EVENT.id}`)).json())).not.toContain("Second Intervenant");
    await expect(visitor.getByText("Publié", { exact: true })).toHaveCount(0);
    await expect(visitor.getByText(/accord à recueillir/)).toHaveCount(0);
    await visitor.close();

    // Le journal garde la trace de l'accord en effectifs, sans nom.
    const trail = JSON.stringify(await (await page.request.get("/api/audit?action=event.update")).json());
    expect(trail).toContain("accordPublication");
    expect(trail).not.toMatch(/Première Intervenante|Second Intervenant/);
  });

  test("la page d'un événement propose le calendrier et le partage WhatsApp, sans panneau de travail", async ({ page }) => {
    await page.goto(`/evenements/${EVENT.slug}`);
    const title = await page.getByRole("heading", { level: 1 }).innerText();
    await expect(page.getByRole("link", { name: "Ajouter à mon agenda" })).toHaveAttribute("href", `/evenements/${EVENT.slug}/agenda.ics`);
    const href = await page.getByRole("link", { name: "Partager sur WhatsApp" }).getAttribute("href");
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
    const message = decodeURIComponent(href!.split("?text=")[1]);
    expect(message).toContain(title);
    expect(message).toContain(`${new URL(page.url()).origin}/evenements/${EVENT.slug}`);

    await expect(page.getByRole("heading", { name: "Organisé avec" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Informations pratiques" })).toBeVisible();
    for (const name of ["Participants", "Bilan", "Notes de l'équipe"]) await expect(page.getByRole("heading", { level: 2, name, exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Importer|Générer|Modifier|Supprimer|Exporter/ })).toHaveCount(0);
    await expectNoBannedText(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });

  test("l'agenda public n'affiche pas la consigne de gestion", async ({ page }) => {
    await page.goto("/evenements");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Programmation passée et à venir de l’Institut Français du Togo. Dates, lieux et communautés organisatrices.")).toBeVisible();
    await expect(page.getByText(/ouvrez une fiche pour la mettre à jour/)).toHaveCount(0);
    await expectNoBannedText(page);
  });

  test("les fiches communautés portent une légende sobre, sans le mot illustration", async ({ page }) => {
    await page.goto("/communautes/les-pros-de-la-tech");
    await expect(page.getByText("Visuel du site officiel Les Pros de la Tech")).toBeVisible();
    await expectNoBannedText(page);

    await page.goto("/communautes/notion-togo");
    await expect(page.getByText("Visuel « Notion Brief » publié par Notion Togo")).toBeVisible();
    await expectNoBannedText(page);
  });

  test("la page confidentialité cite le RGPD et la loi togolaise", async ({ page }) => {
    await page.goto("/confidentialite");
    await expect(page.getByRole("heading", { name: "Cadre applicable" })).toBeVisible();
    await expect(page.getByText(/règlement général sur la protection des données \(RGPD\)/)).toBeVisible();
    await expect(page.getByText(/loi togolaise n°\s*2019-014 du 29 octobre 2019/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Registre des conventions" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Journalisation" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Vos droits" })).toBeVisible();
    await expectNoBannedText(page);
  });
});
