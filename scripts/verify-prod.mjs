#!/usr/bin/env node
/**
 * Vérification du site en production, sans rien modifier par défaut.
 *   npm run verify:prod                    → pages, chaînes interdites, refus sans session, redirection, questions de référence
 *   npm run verify:prod -- --persistence   → en plus : connexion administrateur, création d'une fiche d'essai, 20 relectures, suppression
 * Adresse : REPERES_PROD_URL (par défaut https://reperes-ift.vercel.app).
 * Code administrateur (mode --persistence) : lu dans ADMIN_ACCESS_CODE ou dans le fichier ADMIN_CODE_FILE
 * (par défaut ../.secrets/admin-code.txt). Il n'est jamais affiché.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const BASE = (process.env.REPERES_PROD_URL || "https://reperes-ift.vercel.app").replace(/\/$/, "");
const PERSISTENCE = process.argv.includes("--persistence");
const SKIP_AI = process.argv.includes("--sans-ia");
const AI_CEILING_MS = Number(process.env.AI_CEILING_MS || 15000);

const BANNED = ["Mode démonstration", "Données de démonstration", "Illustration", "Projet étudiant", "Hackathon", "Auditorium", "FEF Création", "non affilié", "Insérer un exemple", "Données JSON", "FCFA", "F CFA", "budgetFcfa", "Nous écrire"];
const ROUTES = ["/", "/evenements", "/evenements?programme=tout", "/communautes", "/conventions", "/impact", "/notion", "/recherche", "/connexion"];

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
  }
  const redirect = await get("/documents");
  check(redirect.status === 308 && (redirect.headers.get("location") || "").endsWith("/impact"), "/documents redirige vers /impact (" + redirect.status + ")");
}

async function auth() {
  console.log("Écritures sans session");
  const writes = [["POST", "/api/events"], ["PATCH", "/api/events/EVT-2026-0001"], ["DELETE", "/api/events/EVT-2026-0001"], ["POST", "/api/communities"], ["POST", "/api/documents"], ["POST", "/api/conventions"], ["POST", "/api/notion/import"], ["POST", "/api/notion/export"], ["POST", "/api/ai/bilan"], ["POST", "/api/ai/extract"], ["POST", "/api/documents/extract-text"]];
  for (const [method, path] of writes) {
    const res = await get(path, { method, headers: { "Content-Type": "application/json" }, body: "{}" });
    check(res.status === 401, method + " " + path + " → " + res.status);
  }
  const session = await get("/api/auth/session").then((r) => r.json());
  check(session.admin === false, "session anonyme non administrateur");
}

async function ai() {
  console.log("Questions de référence (plafond " + AI_CEILING_MS + " ms)");
  const golden = [
    ["Quelles communautés sont partenaires de l'IFT ?", (a) => ["Les Pros de la Tech", "Notion Togo", "Friends of Figma"].every((n) => a.toLowerCase().includes(n.toLowerCase()))],
    ["Où en sont les conventions ?", (a) => /aucune convention/i.test(a)],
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
}

function adminCode() {
  if (process.env.ADMIN_ACCESS_CODE) return process.env.ADMIN_ACCESS_CODE.trim();
  const file = process.env.ADMIN_CODE_FILE || resolve(process.cwd(), "../.secrets/admin-code.txt");
  return readFileSync(file, "utf8").trim();
}

async function persistence() {
  console.log("Persistance réelle (fiche d'essai créée puis supprimée)");
  const login = await get("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: adminCode() }) });
  check(login.status === 200, "connexion administrateur → " + login.status);
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  if (!cookie) return ko("aucun cookie de session reçu");
  const headers = { "Content-Type": "application/json", Cookie: cookie };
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
