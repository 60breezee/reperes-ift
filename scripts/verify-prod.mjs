#!/usr/bin/env node
/**
 * Vérification du site en production, sans rien modifier par défaut.
 *   npm run verify:prod                    → pages, chaînes interdites, refus sans session (écritures, conventions, comptes, journal), redirection, questions de référence
 *   npm run verify:prod -- --persistence   → en plus : connexion d'un compte ADMIN_IFT, création d'une fiche d'essai, 20 relectures, suppression
 * Adresse : REPERES_PROD_URL (par défaut https://reperes-ift.vercel.app).
 * Compte utilisé en mode --persistence : VERIFY_ADMIN_EMAIL et VERIFY_ADMIN_PASSWORD (un compte ADMIN_IFT déjà activé).
 * Le mot de passe n'est jamais affiché.
 */

const BASE = (process.env.REPERES_PROD_URL || "https://reperes-ift.vercel.app").replace(/\/$/, "");
const PERSISTENCE = process.argv.includes("--persistence");
const SKIP_AI = process.argv.includes("--sans-ia");
const AI_CEILING_MS = Number(process.env.AI_CEILING_MS || 15000);

const BANNED = ["Mode démonstration", "Données de démonstration", "Illustration", "Projet étudiant", "Hackathon", "Auditorium", "FEF Création", "non affilié", "Insérer un exemple", "Données JSON", "FCFA", "F CFA", "budgetFcfa", "Nous écrire"];
const ROUTES = ["/", "/a-propos", "/gestion", "/evenements", "/evenements?programme=tout", "/communautes", "/conventions", "/impact", "/notion", "/recherche", "/connexion", "/confidentialite", "/comptes", "/journal"];
/** Pages réservées : elles répondent, mais n'affichent à un visiteur que le panneau « accès réservé ». */
const RESERVED = ["/conventions", "/notion", "/comptes", "/journal"];

let failures = 0;
const ok = (msg) => console.log("  ✓ " + msg);
const ko = (msg) => { failures++; console.log("  ✗ " + msg); };
const check = (cond, msg) => (cond ? ok(msg) : ko(msg));

const visible = (html) => html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");

async function get(path, init) {
  return fetch(BASE + path, { redirect: "manual", ...init });
}

async function pages() {
  console.log("Pages et chaînes interdites");
  const [events, communities] = await Promise.all([get("/api/events").then((r) => r.json()), get("/api/communities").then((r) => r.json())]);
  check(events.events?.length > 0, events.events?.length + " événements lus depuis le stockage");
  check(!events.events?.some((e) => e.id === "EVT-2030-0001"), "aucune fiche d'essai EVT-2030-0001");
  const routes = [...ROUTES, "/evenements/" + events.events[0].slug, "/communautes/" + communities.communities[0].slug];
  for (const path of routes) {
    const res = await get(path);
    const html = await res.text();
    const text = visible(html);
    const found = BANNED.filter((s) => text.includes(s) || ((s === "FCFA" || s === "budgetFcfa") && html.includes(s)));
    check(res.status === 200 && found.length === 0, path + " → " + res.status + (found.length ? " (interdit : " + found.join(", ") + ")" : ""));
    if (RESERVED.includes(path)) check(html.includes('data-testid="acces-reserve"'), path + " affiche le panneau « accès réservé » à un visiteur");
  }
  const redirect = await get("/documents");
  check(redirect.status === 308 && (redirect.headers.get("location") || "").endsWith("/impact"), "/documents redirige vers /impact (" + redirect.status + ")");
}

async function auth() {
  console.log("Accès sans session");
  const writes = [["POST", "/api/events"], ["PATCH", "/api/events/EVT-2026-0001"], ["DELETE", "/api/events/EVT-2026-0001"], ["POST", "/api/communities"], ["POST", "/api/documents"], ["POST", "/api/conventions"], ["POST", "/api/notion/import"], ["POST", "/api/notion/export"], ["POST", "/api/ai/bilan"], ["POST", "/api/ai/extract"], ["POST", "/api/documents/extract-text"]];
  for (const [method, path] of writes) {
    const res = await get(path, { method, headers: { "Content-Type": "application/json" }, body: "{}" });
    check(res.status === 401, method + " " + path + " → " + res.status);
  }
  for (const path of ["/api/conventions", "/api/conventions/CONV-2026-001", "/api/alerts/conventions", "/api/users", "/api/audit", "/api/notion/status"]) {
    const res = await get(path);
    check(res.status === 401, "GET " + path + " → " + res.status);
  }
  const stats = await get("/api/stats").then((r) => r.json());
  check(!Object.keys(stats.stats || {}).some((k) => /convention/i.test(k)), "indicateurs publics sans chiffre de convention");
  const session = await get("/api/auth/session").then((r) => r.json());
  check(session.user === null && session.csrfToken === null, "session anonyme sans compte");
}

async function ai() {
  console.log("Questions de référence (plafond " + AI_CEILING_MS + " ms)");
  const golden = [
    ["Quelles communautés sont partenaires de l'IFT ?", (a) => ["Les Pros de la Tech", "Notion Togo", "Friends of Figma"].every((n) => a.toLowerCase().includes(n.toLowerCase()))],
    ["Combien de communautés tech sont partenaires de l'IFT ?", (a) => /\b5\b|cinq/i.test(a)],
  ];
  for (const [question, expected] of golden) {
    const t0 = performance.now();
    const res = await get("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
    const ms = Math.round(performance.now() - t0);
    const body = await res.json().catch(() => ({}));
    const answer = body.answer || "";
    check(res.status === 200 && body.engine === "ia" && ms < AI_CEILING_MS && expected(answer) && !/FCFA|F CFA/.test(answer), "« " + question + " » → " + res.status + ", " + ms + " ms, moteur " + body.engine);
  }
  const reserved = await get("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: "Où en sont les conventions ?" }) });
  const refused = await reserved.json().catch(() => ({}));
  check(reserved.status === 200 && refused.restricted === true && (refused.citations || []).length === 0, "« Où en sont les conventions ? » → refusée à un visiteur");
}

async function persistence() {
  console.log("Persistance réelle (fiche d'essai créée puis supprimée)");
  const email = process.env.VERIFY_ADMIN_EMAIL;
  const password = process.env.VERIFY_ADMIN_PASSWORD;
  if (!email || !password) return ko("VERIFY_ADMIN_EMAIL et VERIFY_ADMIN_PASSWORD sont requis pour --persistence");
  const login = await get("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  check(login.status === 200, "connexion ADMIN_IFT → " + login.status);
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  const session = await login.json().catch(() => ({}));
  if (!cookie || !session.csrfToken) return ko("aucune session reçue");
  if (session.pending) return ko("le compte doit d'abord être activé (accord et mot de passe personnel)");
  const headers = { "Content-Type": "application/json", Cookie: cookie, "X-CSRF-Token": session.csrfToken };
  const forged = await get("/api/events", { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: "{}" });
  check(forged.status === 403, "écriture sans jeton CSRF → " + forged.status);
  const title = "Vérification de persistance " + new Date().toISOString().slice(0, 19).replace("T", " ");
  const created = await get("/api/events", {
    method: "POST",
    headers,
    body: JSON.stringify({ title, category: "numerique", startDate: "2030-01-15", endDate: "2030-01-15", space: "ift", venue: "Institut Français du Togo", status: "brouillon", summary: "", notes: "", communityIds: [] }),
  });
  const body = await created.json().catch(() => ({}));
  const id = body.event?.id;
  check(created.status === 201 || created.status === 200, "création → " + created.status + (id ? " (" + id + ")" : ""));
  if (!id) return;
  let found = 0;
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) {
    const res = await get("/api/events/" + id);
    const e = res.status === 200 ? (await res.json()).event : null;
    if (e?.title === title) found++;
  }
  check(found === 20, "relectures : " + found + "/20 en " + Math.round(performance.now() - t0) + " ms");
  const del = await get("/api/events/" + id, { method: "DELETE", headers });
  check(del.status === 200 || del.status === 204, "suppression → " + del.status);
  const after = await get("/api/events/" + id);
  check(after.status === 404, "fiche introuvable après suppression → " + after.status);
  await get("/api/auth/logout", { method: "POST", headers });
}

console.log("Vérification de " + BASE + "\n");
await pages();
await auth();
if (!SKIP_AI) await ai();
if (PERSISTENCE) await persistence();
console.log("\n" + (failures ? failures + " vérification(s) en échec" : "Toutes les vérifications sont passées"));
process.exit(failures ? 1 : 0);
