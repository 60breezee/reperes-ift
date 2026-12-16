import { expect, test } from "@playwright/test";
import { expectNoBannedText, login } from "./helpers";

test.describe("calendrier, export et partage", () => {
  test("le flux iCal, le fichier d'un événement et l'export CSV répondent", async ({ request }, info) => {
    test.skip(info.project.name !== "bureau-1440", "routes vérifiées une seule fois");
    const feed = await request.get("/agenda.ics");
    expect(feed.status()).toBe(200);
    expect(feed.headers()["content-type"]).toContain("text/calendar");
    const body = await feed.text();
    expect(body).toContain("BEGIN:VCALENDAR");
    expect(body).toContain("TZID:Africa/Lome");
    expect(body).toContain("BEGIN:VEVENT");
    expect(body.replace(/\r\n/g, "")).not.toContain("\n");

    const listed = (await (await request.get("/api/events")).json()).events as { slug: string; title: string }[];
    const slug = listed[0].slug;
    const one = await request.get(`/evenements/${slug}/agenda.ics`);
    expect(one.status()).toBe(200);
    const oneBody = await one.text();
    expect(oneBody.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(oneBody.replace(/\r\n[ \t]/g, "")).toContain(`/evenements/${slug}`);
    expect((await request.get("/evenements/introuvable-xyz/agenda.ics")).status()).toBe(404);

    const csv = await request.get("/impact.csv");
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    const bytes = await csv.body();
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = bytes.toString("utf8");
    expect(text).toContain("Événement");
    expect(text).toContain(";");
    expect(text).toContain(listed[0].title);
  });

  test("robots, sitemap et manifeste décrivent les pages publiques", async ({ request }, info) => {
    test.skip(info.project.name !== "bureau-1440", "routes vérifiées une seule fois");
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText.toLowerCase()).toContain("sitemap");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain("/evenements");
    expect(xml).toContain("/communautes/");
    expect(xml).toContain("/impact");

    const manifest = await request.get("/manifest.webmanifest");
    expect(manifest.status()).toBe(200);
    const data = await manifest.json();
    expect(data.name).toContain("Repères");
    expect(String(data.theme_color).toLowerCase()).toBe("#3558a2");
    expect(data.background_color.toLowerCase()).toBe("#ffffff");
  });

  test("les pages montrent l'abonnement, l'export et le panneau", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && !/favicon|Failed to load resource.*404/.test(m.text()) && errors.push(m.text()));

    await page.goto("/evenements");
    await expect(page.getByRole("link", { name: "S’abonner au calendrier" })).toBeVisible();
    await page.getByRole("button", { name: /Atelier IA générative/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Ajouter à mon agenda" })).toBeVisible();
    await expect(dialog.getByText("© Institut Français du Togo")).toBeVisible();
    await expectNoBannedText(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

    await page.goto("/impact");
    await expect(page.getByRole("link", { name: "Exporter le tableau" })).toBeVisible();
    await expectNoBannedText(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test("la lecture d'une convention ne crée rien tant qu'elle n'est pas confirmée", async ({ page }) => {
    const denied = await page.request.post("/api/conventions/propose", { data: { text: "x".repeat(80) } });
    expect(denied.status()).toBe(401);

    const csrf = await login(page);
    const text = "x".repeat(80);
    // Une session ouverte ne suffit pas : sans jeton CSRF, l'écriture est refusée.
    expect((await page.request.post("/api/conventions/propose", { data: { text } })).status()).toBe(403);
    const before = (await (await page.request.get("/api/conventions")).json()).total as number;
    const proposed = await page.request.post("/api/conventions/propose", {
      headers: csrf,
      data: { text: "Convention de mise à disposition de la salle de conférence, signée avec une organisation partenaire de l'Institut Français du Togo, pour l'année en cours." },
    });
    expect(proposed.status()).toBe(200);
    const payload = await proposed.json();
    expect(payload.fields).toEqual({ communityId: "", title: "", signedAt: "", endDate: "", summary: "" });
    expect(payload.filled).toBe(false);

    await page.goto("/conventions");
    await page.getByRole("button", { name: "Enregistrer une convention" }).click();
    const sheet = page.getByRole("dialog", { name: "Enregistrer une convention" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByLabel("Titre ou objet")).toHaveValue("");
    await expect(sheet.getByText("PDF ou Word")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    expect((await (await page.request.get("/api/conventions")).json()).total).toBe(before);
  });
});
