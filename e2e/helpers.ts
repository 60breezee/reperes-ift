import { expect, type Page } from "@playwright/test";
import { E2E_ADMIN, type E2EAccount } from "./accounts";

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

export const ROUTES = ["/", "/a-propos", "/gestion", "/evenements", "/evenements?programme=tout", "/communautes", "/conventions", "/impact", "/notion", "/recherche", "/connexion", "/confidentialite", "/comptes", "/journal"];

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

/** Ouvre une session par l'API et renvoie l'en-tête CSRF à joindre aux écritures de `page.request`. */
export async function login(page: Page, account: E2EAccount = E2E_ADMIN): Promise<{ "X-CSRF-Token": string }> {
  const res = await page.request.post("/api/auth/login", { data: { email: account.email, password: account.password } });
  expect(res.status(), `connexion de ${account.email}`).toBe(200);
  const body = (await res.json()) as { csrfToken: string; pending: string | null };
  expect(body.pending).toBeNull();
  return { "X-CSRF-Token": body.csrfToken };
}

/** Ouvre une session par le formulaire de la page de connexion. */
export async function loginThroughForm(page: Page, account: E2EAccount = E2E_ADMIN, password = account.password) {
  await page.goto("/connexion");
  const form = page.getByRole("form", { name: "Connexion au portail" });
  await form.getByLabel("Adresse e-mail").fill(account.email);
  await form.getByLabel("Mot de passe").fill(password);
  await form.getByRole("button", { name: "Se connecter" }).click();
}
