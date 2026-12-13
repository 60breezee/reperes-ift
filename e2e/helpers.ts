import { expect, type Page } from "@playwright/test";

/** Chaînes interdites dans l'interface (consignes du projet). */
export const BANNED = [
  "Mode démonstration",
  "Données de démonstration",
  "Illustration",
  "Projet étudiant",
  "Hackathon",
  "Auditorium",
  "FEF Création",
  "non affilié",
  "Insérer un exemple",
  "Données JSON",
  "FCFA",
  "F CFA",
  "budgetFcfa",
  "Nous écrire",
];

export const ROUTES = ["/", "/evenements", "/evenements?programme=tout", "/communautes", "/conventions", "/impact", "/notion", "/recherche", "/connexion"];

/** Adresses de fiches réelles (première fiche événement et communauté). */
export async function detailRoutes(page: Page): Promise<string[]> {
  const [events, communities] = await Promise.all([
    page.request.get("/api/events").then((r) => r.json()),
    page.request.get("/api/communities").then((r) => r.json()),
  ]);
  return [`/evenements/${events.events[0].slug}`, `/communautes/${communities.communities[0].slug}`];
}

export async function expectNoBannedText(page: Page) {
  const text = await page.locator("body").innerText();
  const html = await page.content();
  for (const s of BANNED) {
    expect(text, `« ${s} » affiché sur ${page.url()}`).not.toContain(s);
    if (s === "budgetFcfa" || s === "FCFA") expect(html, `« ${s} » dans le HTML de ${page.url()}`).not.toContain(s);
  }
}

export async function login(page: Page, code: string) {
  const res = await page.request.post("/api/auth/login", { data: { code } });
  expect(res.status()).toBe(200);
}
