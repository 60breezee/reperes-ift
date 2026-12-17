import { expect, test } from "@playwright/test";

/** Cartes « Communautés » : image d'ambiance au survol, derrière le texte, sans rien masquer. */
test.describe("communautés : image au survol", () => {
  test("l'image apparaît derrière le texte au survol et disparaît ensuite (souris)", async ({ page }, info) => {
    test.skip(info.project.name !== "bureau-1440", "survol réservé aux pointeurs fins");
    await page.goto("/communautes");
    const cards = page.locator("a.community-card");
    await expect(cards.first()).toBeVisible();
    const withVisual = cards.filter({ has: page.getByTestId("community-visual") });
    expect(await withVisual.count()).toBeGreaterThanOrEqual(6);
    await withVisual.first().scrollIntoViewIfNeeded();

    // Repos : calque présent mais invisible.
    for (const card of await withVisual.all()) {
      await expect(card.getByTestId("community-visual")).toHaveCSS("opacity", "0");
    }

    for (const i of [0, 1, 2]) {
      const card = withVisual.nth(i);
      const layer = card.getByTestId("community-visual");
      await card.hover();
      await expect(layer).toHaveCSS("opacity", "1");
      // Le calque est sous le contenu, ne capte pas la souris, et l'image est chargée.
      await expect(layer).toHaveCSS("z-index", "-1");
      await expect(layer).toHaveCSS("pointer-events", "none");
      const img = layer.locator("img");
      await expect(img).toHaveCSS("opacity", "0.2");
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
      expect(await img.getAttribute("alt")).toBe("");
      expect(await img.getAttribute("loading")).toBe("lazy");
      // Le texte reste au premier plan : le titre est bien l'élément atteint au centre de son rectangle.
      const heading = card.locator("h3");
      const topmost = await heading.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + Math.min(r.width, 40) / 2, r.top + r.height / 2);
        return !!hit && (hit === el || el.contains(hit));
      });
      expect(topmost, "le titre doit rester au-dessus de l'image").toBe(true);
      // Le calque ne dépasse pas de la carte et ne change pas sa taille.
      const [cardBox, layerBox] = await Promise.all([card.boundingBox(), layer.boundingBox()]);
      expect(layerBox!.width).toBeLessThanOrEqual(cardBox!.width + 1);
      expect(layerBox!.height).toBeLessThanOrEqual(cardBox!.height + 1);
    }

    await page.mouse.move(2, 2);
    await expect(withVisual.nth(2).getByTestId("community-visual")).toHaveCSS("opacity", "0");
  });

  test("la mise en page ne bouge pas au survol (aucun décalage)", async ({ page }, info) => {
    test.skip(info.project.name !== "bureau-1440", "survol réservé aux pointeurs fins");
    await page.goto("/communautes");
    const card = page.locator("a.community-card").first();
    await expect(card).toBeVisible();
    await page.waitForLoadState("networkidle");
    // La carte est d'abord amenée entière à l'écran : le survol ne fait alors plus défiler la page.
    await card.scrollIntoViewIfNeeded();
    const before = await card.boundingBox();
    await card.hover();
    await page.waitForTimeout(450);
    const after = await card.boundingBox();
    expect(after).toEqual(before);
  });

  test("mouvement réduit : fondu seul, sans zoom", async ({ page }, info) => {
    test.skip(info.project.name !== "bureau-1440", "survol réservé aux pointeurs fins");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/communautes");
    const card = page.locator("a.community-card").first();
    await expect(card).toBeVisible();
    const layer = card.getByTestId("community-visual");
    await expect(layer).toHaveCSS("transform", "none");
    await card.hover();
    await expect(layer).toHaveCSS("opacity", "1");
    await expect(layer).toHaveCSS("transform", "none");
  });

  test("tactile : aucune image (écran propre, rien n'est chargé)", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile-375", "scénario tactile");
    const imageRequests: string[] = [];
    page.on("request", (r) => /communautes\/.*\.webp|photos\/fresque|_next\/image.*(communautes|fresque)/.test(decodeURIComponent(r.url())) && imageRequests.push(r.url()));
    await page.goto("/communautes");
    await expect(page.locator("a.community-card").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    for (const layer of await page.getByTestId("community-visual").all()) {
      await expect(layer).toHaveCSS("display", "none");
    }
    expect(imageRequests, imageRequests.join("\n")).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
