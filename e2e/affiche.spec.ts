import { expect, test } from "@playwright/test";
import { pngBytes } from "../tests/helpers/images";
import { expectNoBannedText, login } from "./helpers";

type Saved = { id: string; slug: string; poster?: { id: string; width: number; height: number } | null };

/** Affiche d'un événement : choisie dans le formulaire, publiée sur la page de l'événement, puis retirée. */
test.describe("affiche d'un événement", () => {
  test("l'administration joint une affiche à la création ; le public la voit, puis elle est retirée", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "bureau-1440", "écriture testée une seule fois");
    const csrf = await login(page);
    const title = `Soirée avec affiche ${Date.now()}`;
    let created: Saved | undefined;
    try {
      await page.goto("/evenements?programme=tout");
      await page.getByRole("button", { name: "Nouvel événement" }).first().click();
      const sheet = page.getByRole("dialog", { name: "Nouvel événement" });
      await sheet.getByLabel("Titre").fill(title);
      await sheet.getByLabel("Date de début").fill("2027-04-17");

      // Une image plus grande que la limite : le navigateur la réduit avant l'envoi.
      await sheet.locator('input[type="file"]').setInputFiles({ name: "affiche.png", mimeType: "image/png", buffer: Buffer.from(pngBytes(1800, 2400)) });
      const preview = sheet.getByRole("img", { name: "Aperçu de l'affiche" });
      await expect(preview).toBeVisible();
      await expect(sheet.getByText("Remplacer l'affiche")).toBeVisible();
      await sheet.getByRole("button", { name: "Créer l'événement" }).click();
      await expect(sheet).toBeHidden();

      const found = (await (await page.request.get(`/api/events?q=${encodeURIComponent(title)}`)).json()).events as Saved[];
      created = found[0];
      expect(created?.poster).toMatchObject({ width: 1200, height: 1600 });
      const address = `/affiches/${created.poster!.id}`;

      // Page publique : l'affiche entière, lisible sans compte, et son aperçu de partage.
      const visitor = await browser.newPage({ baseURL: info.project.use.baseURL });
      await visitor.goto(`/evenements/${created.slug}`);
      const poster = visitor.getByRole("img", { name: `Affiche de l'événement ${title}` });
      await expect(poster).toBeVisible();
      await expect.poll(() => poster.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      await expect(visitor.getByRole("link", { name: "Ouvrir l'affiche en grand" })).toHaveAttribute("href", address);
      await expect(visitor.locator('meta[property="og:image"]')).toHaveAttribute("content", new RegExp(`${address}$`));
      await expectNoBannedText(visitor);

      const file = await visitor.request.get(address);
      expect(file.status()).toBe(200);
      expect(file.headers()["content-type"]).toMatch(/^image\/(webp|jpeg)$/);
      expect(file.headers()["cache-control"]).toContain("immutable");
      // Les cartes passent par le redimensionnement d'images : il doit savoir lire cette adresse.
      const resized = await visitor.request.get(`/_next/image?url=${encodeURIComponent(address)}&w=640&q=75`);
      expect(resized.status()).toBe(200);
      expect(resized.headers()["content-type"]).toMatch(/^image\//);
      await visitor.close();

      // Retrait depuis le formulaire de modification : la photographie du lieu reprend sa place.
      await page.goto(`/evenements/${created.slug}`);
      await page.getByRole("button", { name: "Modifier" }).click();
      const edit = page.getByRole("dialog", { name: "Modifier l'événement" });
      await expect(edit.getByRole("img", { name: "Aperçu de l'affiche" })).toBeVisible();
      await edit.getByRole("button", { name: "Retirer l'affiche" }).click();
      await expect(edit.getByText("L'affiche sera retirée à l'enregistrement.")).toBeVisible();
      await edit.getByRole("button", { name: "Enregistrer les modifications" }).click();
      await expect(edit).toBeHidden();
      await expect(page.getByRole("img", { name: `Affiche de l'événement ${title}` })).toHaveCount(0);
      expect((await page.request.get(address)).status()).toBe(404);
    } finally {
      if (created) await page.request.delete(`/api/events/${created.id}`, { headers: csrf });
    }
  });
});
