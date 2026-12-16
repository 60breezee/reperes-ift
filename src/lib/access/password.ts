import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { PASSWORD_MIN_LENGTH } from "./roles";

/**
 * Mots de passe : jamais conservés en clair. Chaque mot de passe est dérivé par scrypt avec un sel
 * aléatoire ; seule la chaîne « scrypt$N$r$p$sel$empreinte » est enregistrée.
 */
export interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

const KEY_LENGTH = 32;
const PRODUCTION_PARAMS: ScryptParams = { N: 2 ** 15, r: 8, p: 3 };
/** Coût réduit pour la suite de tests uniquement : la vérification relit toujours les paramètres de l'empreinte. */
const TEST_PARAMS: ScryptParams = { N: 2 ** 10, r: 8, p: 1 };

export function defaultScryptParams(): ScryptParams {
  return process.env.NODE_ENV === "test" ? TEST_PARAMS : PRODUCTION_PARAMS;
}

function derive(password: string, salt: Buffer, { N, r, p }: ScryptParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, { N, r, p, maxmem: 256 * N * r }, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password: string, params: ScryptParams = defaultScryptParams()): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, params);
  return ["scrypt", params.N, params.r, params.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

function parse(hash: string): { params: ScryptParams; salt: Buffer; key: Buffer } | null {
  const parts = hash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  // Bornes : une empreinte altérée ne doit pas pouvoir imposer un calcul démesuré.
  if (!Number.isInteger(N) || N < 2 ** 10 || N > 2 ** 17 || (N & (N - 1)) !== 0) return null;
  if (!Number.isInteger(r) || r < 1 || r > 16 || !Number.isInteger(p) || p < 1 || p > 8) return null;
  const salt = Buffer.from(parts[4], "base64url");
  const key = Buffer.from(parts[5], "base64url");
  if (salt.length < 8 || key.length !== KEY_LENGTH) return null;
  return { params: { N, r, p }, salt, key };
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const parsed = parse(hash);
  if (!parsed) return false;
  const key = await derive(password, parsed.salt, parsed.params);
  return timingSafeEqual(key, parsed.key);
}

let dummy: Promise<string> | null = null;
/** Vérification factice : un compte inconnu coûte le même temps de calcul qu'un compte existant. */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummy ??= hashPassword(randomBytes(18).toString("base64url"));
  await verifyPassword(password, await dummy);
}

/** Renvoie un message d'erreur si le mot de passe est trop faible, sinon null. */
export function passwordIssue(password: string, context: { email?: string | null; name?: string | null } = {}): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return `Le mot de passe doit compter au moins ${PASSWORD_MIN_LENGTH} caractères.`;
  if (password.length > 200) return "Le mot de passe ne peut pas dépasser 200 caractères.";
  if (new Set(password).size < 5) return "Le mot de passe est trop répétitif.";
  const lower = password.toLowerCase();
  const email = context.email?.toLowerCase();
  if (email && (lower === email || lower === email.split("@")[0])) return "Le mot de passe ne peut pas reprendre l'adresse e-mail.";
  if (context.name && lower === context.name.toLowerCase()) return "Le mot de passe ne peut pas reprendre le nom du compte.";
  return null;
}
