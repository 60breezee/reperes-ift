"use client";

import { LockKeyhole, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { ANONYMOUS_SESSION, ROLE_LABELS, type SessionInfo } from "@/lib/access/roles";
import { apiFetch, setCsrfToken } from "@/lib/client-api";
import { Sheet } from "./sheet";
import { buttonClass } from "./ui";

/** Événement global : une action a été refusée faute de session. */
export const LOGIN_REQUIRED_EVENT = "reperes:connexion-requise";

export function notifyLoginRequired(reason?: string) {
  window.dispatchEvent(new CustomEvent(LOGIN_REQUIRED_EVENT, { detail: { reason } }));
}

const DEFAULT_REASON = "Cette action modifie les données du portail : elle est réservée aux comptes autorisés par l'Institut Français du Togo.";

/** Qui peut utiliser un contrôle : l'administration seule, ou aussi le responsable des communautés concernées. */
export type GateScope = "admin" | "manager";

type AdminState = {
  /** Vrai pour un compte ADMIN_IFT dont l'accès est actif. */
  admin: boolean;
  /** Vrai pour un compte COMMUNITY_MANAGER dont l'accès est actif. */
  manager: boolean;
  session: SessionInfo;
  /** Vrai si le compte peut agir sur un élément : administration, ou responsable de l'une des communautés données. */
  allowed: (scope?: GateScope, communityIds?: string[]) => boolean;
  requestLogin: (reason?: string) => void;
  logout: () => Promise<void>;
};

const AdminContext = createContext<AdminState>({
  admin: false,
  manager: false,
  session: ANONYMOUS_SESSION,
  allowed: () => false,
  requestLogin: () => {},
  logout: async () => {},
});

export function useAdmin() {
  return useContext(AdminContext);
}

/**
 * Session affichée par l'interface. L'interface ne décide de rien : elle masque ou propose des
 * contrôles, et chaque route revérifie les droits côté serveur.
 */
export function AdminProvider({ session: initial, children }: { session: SessionInfo; children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState(initial);
  const [reason, setReason] = useState<string | null>(null);

  // La session lue côté serveur fait foi après chaque actualisation.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setSession(initial);
  }
  useEffect(() => setCsrfToken(session.csrfToken), [session.csrfToken]);
  useEffect(() => {
    const onRequired = (e: Event) => {
      setCsrfToken(null);
      setSession(ANONYMOUS_SESSION);
      setReason((e as CustomEvent<{ reason?: string }>).detail?.reason ?? DEFAULT_REASON);
    };
    window.addEventListener(LOGIN_REQUIRED_EVENT, onRequired);
    return () => window.removeEventListener(LOGIN_REQUIRED_EVENT, onRequired);
  }, []);

  const active = session.user && !session.pending ? session.user : null;
  const admin = active?.role === "ADMIN_IFT";
  const manager = active?.role === "COMMUNITY_MANAGER";
  const owned = active?.communityIds;
  const allowed = useCallback(
    (scope: GateScope = "admin", communityIds?: string[]) => {
      if (admin) return true;
      if (scope !== "manager" || !manager) return false;
      return communityIds === undefined || communityIds.some((id) => owned?.includes(id));
    },
    [admin, manager, owned],
  );
  const requestLogin = useCallback((r?: string) => setReason(r ?? DEFAULT_REASON), []);
  const logout = useCallback(async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setCsrfToken(null);
    setSession(ANONYMOUS_SESSION);
    router.refresh();
  }, [router]);
  const value = useMemo(() => ({ admin, manager, session, allowed, requestLogin, logout }), [admin, manager, session, allowed, requestLogin, logout]);

  return (
    <AdminContext.Provider value={value}>
      {children}
      <Sheet open={reason !== null} onClose={() => setReason(null)} eyebrow="Espace réservé" title="Connexion requise">
        <AdminLoginForm
          reason={reason ?? undefined}
          onSuccess={(next) => {
            setSession(next);
            setReason(null);
            if (next.pending) router.push("/compte");
            router.refresh();
          }}
        />
      </Sheet>
    </AdminContext.Provider>
  );
}

/** Formulaire de connexion : adresse e-mail et mot de passe du compte individuel. */
export function AdminLoginForm({ reason, onSuccess }: { reason?: string; onSuccess: (session: SessionInfo) => void }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const data = (await res.json().catch(() => ({}))) as Partial<SessionInfo> & { error?: string };
      if (!res.ok || !data.user) throw new Error(data.error ?? "Connexion impossible. Réessayez.");
      setPassword("");
      setCsrfToken(data.csrfToken ?? null);
      onSuccess({ user: data.user, pending: data.pending ?? null, csrfToken: data.csrfToken ?? null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label="Connexion au portail">
      {reason ? <p className="border-l-2 border-blue pl-4 text-[14.5px] leading-[23px] text-ink-2">{reason}</p> : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-email`} className="mono-label">Adresse e-mail</label>
        <input id={`${id}-email`} name="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-password`} className="mono-label">Mot de passe</label>
        <input
          id={`${id}-password`}
          name="password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field"
        />
        <p className="text-[12.5px] leading-[18px] text-stone">
          Chaque compte est personnel et attribué par l&apos;administration de l&apos;IFT. La session se ferme après 2 heures d&apos;inactivité, et au plus tard après 12 heures.
        </p>
      </div>
      {error ? <p role="alert" className="border-l-2 border-err pl-3 text-[13.5px] leading-[20px] text-err">{error}</p> : null}
      <div>
        <button type="submit" disabled={busy || !email.trim() || !password} className={buttonClass.primary}>
          <LockKeyhole aria-hidden className="size-4" strokeWidth={1.8} /> {busy ? "Vérification…" : "Se connecter"}
        </button>
      </div>
    </form>
  );
}

/**
 * Protège un contrôle d'écriture. Visiteur : le clic est intercepté et la connexion est proposée.
 * Compte connecté sans le droit requis : le contrôle n'est pas affiché.
 * N'altère pas la mise en page (display: contents).
 */
export function AdminGate({ children, reason, scope, communityIds }: { children: ReactNode; reason?: string; scope?: GateScope; communityIds?: string[] }) {
  const { session, allowed, requestLogin } = useAdmin();
  const router = useRouter();
  const granted = allowed(scope, communityIds);
  if (session.user && !session.pending && !granted) return null;
  return (
    <span
      className="contents"
      onClickCapture={(e) => {
        if (granted) return;
        e.preventDefault();
        e.stopPropagation();
        if (session.pending) router.push("/compte");
        else requestLogin(reason);
      }}
    >
      {children}
    </span>
  );
}

const STATUS_CLASS =
  "inline-flex h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#E2E8F0] bg-white px-3 text-[13px] font-semibold text-[#334155] transition-colors hover:border-blue hover:text-blue";

/** État de la session dans l'en-tête. */
export function AdminStatus() {
  const { session, requestLogin, logout } = useAdmin();
  if (session.user) {
    const role = session.user.role === "ADMIN_IFT" ? "Admin" : "Responsable";
    return (
      <>
        <Link href="/compte" title={`${session.user.name} · ${ROLE_LABELS[session.user.role]}`} className={STATUS_CLASS}>
          <UserRound aria-hidden className="size-4" strokeWidth={1.8} />
          <span className="hidden md:max-[1359px]:inline min-[1640px]:inline">{role} · Mon compte</span>
          <span className="sr-only">Mon compte ({ROLE_LABELS[session.user.role]})</span>
        </Link>
        <button type="button" onClick={() => void logout()} title="Se déconnecter" className={STATUS_CLASS}>
          <LogOut aria-hidden className="size-4" strokeWidth={1.8} />
          <span className="hidden min-[1640px]:inline">Déconnexion</span>
          <span className="sr-only">Se déconnecter</span>
        </button>
      </>
    );
  }
  return (
    <Link
      href="/connexion"
      onClick={(e) => {
        e.preventDefault();
        requestLogin("Connectez-vous avec votre compte pour accéder aux fonctions qui vous sont attribuées.");
      }}
      className={STATUS_CLASS}
    >
      <LockKeyhole aria-hidden className="size-4" strokeWidth={1.8} />
      <span className="hidden md:max-[1359px]:inline min-[1640px]:inline">Connexion</span>
      <span className="sr-only">Connexion au portail</span>
    </Link>
  );
}

/** Feuille de saisie réservée : sans le droit requis, la connexion est proposée à la place. */
export function AdminSheet({ scope, communityIds, ...props }: ComponentProps<typeof Sheet> & { scope?: GateScope; communityIds?: string[] }) {
  const { allowed, requestLogin } = useAdmin();
  const granted = allowed(scope, communityIds);
  const { open, onClose } = props;
  useEffect(() => {
    if (open && !granted) {
      onClose();
      requestLogin();
    }
  }, [open, granted, onClose, requestLogin]);
  return <Sheet {...props} open={open && granted} />;
}
