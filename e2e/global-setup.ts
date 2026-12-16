import { request, type APIRequestContext, type FullConfig } from "@playwright/test";
import { E2E_ADMIN, E2E_MANAGER, type E2EAccount } from "./accounts";

/** Première connexion d'un compte : accord explicite, puis remplacement du mot de passe provisoire. */
async function activate(api: APIRequestContext, account: E2EAccount): Promise<string> {
  const login = await api.post("/api/auth/login", { data: { email: account.email, password: account.initialPassword } });
  if (!login.ok()) throw new Error(`Connexion initiale de ${account.email} refusée (${login.status()}).`);
  const { csrfToken, pending } = (await login.json()) as { csrfToken: string; pending: string | null };
  const headers = { "X-CSRF-Token": csrfToken };
  if (pending === "consent") {
    const consent = await api.post("/api/auth/consent", { headers, data: { accept: true } });
    if (!consent.ok()) throw new Error(`Accord de ${account.email} refusé (${consent.status()}).`);
  }
  const password = await api.post("/api/auth/password", { headers, data: { current: account.initialPassword, next: account.password } });
  if (!password.ok()) throw new Error(`Mot de passe de ${account.email} refusé (${password.status()}).`);
  return csrfToken;
}

export default async function globalSetup(config: FullConfig) {
  // Sur un serveur externe, les comptes existent déjà : rien n'est créé.
  if (process.env.E2E_BASE_URL) return;
  const baseURL = config.projects[0].use.baseURL;
  const admin = await request.newContext({ baseURL });
  const csrf = await activate(admin, E2E_ADMIN);
  const created = await admin.post("/api/users", {
    headers: { "X-CSRF-Token": csrf },
    data: { email: E2E_MANAGER.email, name: E2E_MANAGER.name, role: "COMMUNITY_MANAGER", communityIds: [E2E_MANAGER.communityId], password: E2E_MANAGER.initialPassword },
  });
  if (!created.ok()) throw new Error(`Création du compte responsable refusée (${created.status()}).`);
  await admin.dispose();
  const manager = await request.newContext({ baseURL });
  await activate(manager, E2E_MANAGER);
  await manager.dispose();
}
