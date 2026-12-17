import { expect, test } from "@playwright/test";
import { E2E_ADMIN } from "./accounts";
import { login, loginThroughForm } from "./helpers";

/** Bloc 6 : écritures refusées sans session ; connexion, création, persistance et suppression avec session. */
test.describe("espace administrateur", () => {
  test("les écritures et les lectures réservées sont refusées sans session", async ({ request }) => {
    for (const [method, url] of [
      ["POST", "/api/events"],
      ["PATCH", "/api/events/EVT-2026-0001"],
      ["DELETE", "/api/events/EVT-2026-0001"],
      ["POST", "/api/communities"],
      ["DELETE", "/api/communities/com-lpt"],
      ["POST", "/api/documents"],
      ["POST", "/api/conventions"],
      ["POST", "/api/notion/import"],
      ["POST", "/api/notion/export"],
      ["POST", "/api/ai/bilan"],
      ["POST", "/api/ai/extract"],
      ["POST", "/api/documents/extract-text"],
      ["POST", "/api/conventions/propose"],
      ["GET", "/api/notion/records"],
      ["GET", "/api/notion/status"],
      ["GET", "/api/notion/status?check=1"],
      ["GET", "/api/conventions"],
      ["GET", "/api/conventions/CONV-2026-001"],
      ["GET", "/api/alerts/conventions"],
      ["GET", "/api/users"],
      ["GET", "/api/audit"],
    ] as const) {
      const res = await request.fetch(url, { method, ...(method === "GET" ? {} : { data: {} }) });
      expect(res.status(), `${method} ${url}`).toBe(401);
      expect(await res.json(), `${method} ${url}`).toEqual({ error: expect.stringMatching(/Connectez-vous/), code: "AUTH_REQUIRED" });
    }
  });

  test("un bouton d'écriture propose la connexion, de mauvais identifiants sont refusés", async ({ page }) => {
    // La vitrine ne montre aucun bouton d'écriture à un visiteur…
    await page.goto("/evenements");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Nouvel événement" })).toHaveCount(0);
    // … et l'adresse directe du formulaire demande d'abord la connexion.
    await page.goto("/evenements?nouveau=1");
    const dialog = page.getByRole("dialog", { name: "Connexion requise" });
    await expect(dialog).toBeVisible();
    // Une adresse inconnue et un mauvais mot de passe reçoivent la même réponse.
    await dialog.getByLabel("Adresse e-mail").fill("inconnu@exemple.tg");
    await dialog.getByLabel("Mot de passe").fill("mauvais mot de passe");
    await dialog.getByRole("button", { name: "Se connecter" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Adresse e-mail ou mot de passe incorrect");
  });

  test("créer, relire et supprimer une fiche en tant qu'administrateur", async ({ page }) => {
    test.skip(test.info().project.name !== "bureau-1440", "écriture testée une seule fois");
    await loginThroughForm(page, { ...E2E_ADMIN, email: E2E_ADMIN.email.toUpperCase() });
    await expect(page.getByRole("button", { name: /Déconnexion|Se déconnecter/ })).toBeVisible();

    const title = `Essai automatique ${Date.now()}`;
    await page.goto("/evenements?programme=tout");
    await page.getByRole("button", { name: "Nouvel événement" }).first().click();
    const sheet = page.getByRole("dialog", { name: "Nouvel événement" });
    await sheet.getByLabel("Titre").fill(title);
    await sheet.getByLabel("Date de début").fill("2027-03-10");
    await sheet.getByLabel("Date de fin (facultatif)").fill("2027-03-01");
    await expect(sheet.getByText("La date de fin précède la date de début.")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Créer l'événement" })).toBeDisabled();
    await sheet.getByLabel("Date de fin (facultatif)").fill("2027-03-10");
    await sheet.getByRole("button", { name: "Créer l'événement" }).click();
    await expect(sheet).toBeHidden();

    // Relecture : 20 requêtes successives retrouvent la fiche.
    let id = "";
    for (let i = 0; i < 20; i++) {
      const res = await page.request.get(`/api/events?q=${encodeURIComponent(title)}`);
      const events = (await res.json()).events as { id: string; slug: string; title: string }[];
      expect(events.map((e) => e.title)).toContain(title);
      id = events.find((e) => e.title === title)!.id;
    }
    const slug = ((await (await page.request.get(`/api/events/${id}`)).json()).event as { slug: string }).slug;
    await page.goto(`/evenements/${slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await page.getByRole("button", { name: "Supprimer" }).first().click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText(`Supprimer définitivement « ${title} » ?`);
    await confirm.getByRole("button", { name: "Supprimer définitivement" }).click();
    await expect(page).toHaveURL(/\/evenements$/);
    expect((await page.request.get(`/api/events/${id}`)).status()).toBe(404);

    await login(page);
    expect((await page.request.get("/api/notion/status")).status()).toBe(200);
    expect((await page.request.get("/api/notion/status?check=1")).status()).toBe(200);
    expect((await page.request.get("/api/notion/records")).status()).toBe(409);
  });
});
