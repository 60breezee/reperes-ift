import { expect, test } from "@playwright/test";
import { detailRoutes, expectNoBannedText, login, ROUTES } from "./helpers";

/** Bloc 1 et 5 : chaque page répond, s'affiche sans erreur ni débordement, sans chaîne interdite. */
test.describe("pages et boutons principaux", () => {
  test("toutes les pages s'affichent sans erreur ni chaîne interdite", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && !/favicon|Failed to load resource.*404/.test(m.text()) && errors.push(m.text()));
    const routes = [...ROUTES, ...(await detailRoutes(page))];
    for (const route of routes) {
      const res = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(res?.status(), route).toBe(200);
      await expect(page.locator("h1").first(), route).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expectNoBannedText(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `débordement horizontal sur ${route}`).toBeLessThanOrEqual(1);
      const clippedNav = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="Navigation principale (mobile)"]');
        if (!nav || getComputedStyle(nav).display === "none") return [];
        return [...nav.querySelectorAll("a")].flatMap((link) => {
          const box = link.getBoundingClientRect();
          return box.left < -1 || box.right > window.innerWidth + 1 ? [link.textContent ?? ""] : [];
        });
      });
      expect(clippedNav, `rubrique coupée sur ${route}`).toEqual([]);
    }
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test("/documents redirige vers /impact", async ({ page }) => {
    await page.goto("/documents");
    await expect(page).toHaveURL(/\/impact$/);
  });

  test("le tableau de bord, réservé aux comptes, compte les communautés tech", async ({ page }) => {
    await page.goto("/gestion");
    await expect(page.getByTestId("acces-reserve")).toContainText(/Connectez-vous avec un compte autorisé/);
    await expect(page.getByText("Communautés tech", { exact: true })).toHaveCount(0);

    await login(page);
    await page.goto("/gestion");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tableau de bord");
    await expect(page.getByText("Communautés tech", { exact: true })).toBeVisible();
    await expect(page.getByText(/sur 7 organisations partenaires/)).toBeVisible();
  });

  test("les événements s'ouvrent sur le programme tech et la programmation complète reste accessible", async ({ page }) => {
    await page.goto("/evenements");
    await expect(page.getByRole("tab", { name: "Numérique et communautés tech" })).toHaveAttribute("aria-selected", "true");
    const techCount = await page.getByText(/^\d+ événements?/).first().innerText();
    await page.getByRole("tab", { name: "Toute la programmation IFT" }).click();
    await expect(page).toHaveURL(/programme=tout/);
    const allCount = await page.getByText(/^\d+ événements?/).first().innerText();
    expect(parseInt(allCount)).toBeGreaterThan(parseInt(techCount));
    await page.goBack();
    await expect(page.getByRole("tab", { name: "Numérique et communautés tech" })).toHaveAttribute("aria-selected", "true");
  });

  test("la Mémoire répond à une question de référence", async ({ page }) => {
    await page.goto("/recherche");
    await page.getByPlaceholder("Programmation, espaces, organisations partenaires…").fill("Quelles communautés sont partenaires de l'IFT ?");
    const t0 = Date.now();
    await page.getByRole("button", { name: "Interroger" }).click();
    await expect(page.getByText("Togo Créatif").first()).toBeVisible({ timeout: 15_000 });
    expect(Date.now() - t0).toBeLessThan(15_000);
  });
});
