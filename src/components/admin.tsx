"use client";

import { LockKeyhole, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { Sheet } from "./sheet";
import { buttonClass } from "./ui";

/** Événement global : une action d'écriture a été refusée faute de session administrateur. */
export const LOGIN_REQUIRED_EVENT = "reperes:connexion-requise";

export function notifyLoginRequired(reason?: string) {
  window.dispatchEvent(new CustomEvent(LOGIN_REQUIRED_EVENT, { detail: { reason } }));
}

const DEFAULT_REASON = "Cette action modifie les données du portail : elle est réservée à l'équipe de l'Institut Français du Togo.";

type AdminState = { admin: boolean; requestLogin: (reason?: string) => void; logout: () => Promise<void> };
const AdminContext = createContext<AdminState>({ admin: false, requestLogin: () => {}, logout: async () => {} });

export function useAdmin() {
  return useContext(AdminContext);
}

export function AdminProvider({ initialAdmin, children }: { initialAdmin: boolean; children: ReactNode }) {
  const router = useRouter();
  const [admin, setAdmin] = useState(initialAdmin);
  const [reason, setReason] = useState<string | null>(null);

  // La session lue côté serveur fait foi après chaque actualisation.
  const [seen, setSeen] = useState(initialAdmin);
  if (seen !== initialAdmin) {
    setSeen(initialAdmin);
    setAdmin(initialAdmin);
  }
  useEffect(() => {
    const onRequired = (e: Event) => {
      setAdmin(false);
      setReason((e as CustomEvent<{ reason?: string }>).detail?.reason ?? DEFAULT_REASON);
    };
    window.addEventListener(LOGIN_REQUIRED_EVENT, onRequired);
    return () => window.removeEventListener(LOGIN_REQUIRED_EVENT, onRequired);
  }, []);

  const requestLogin = useCallback((r?: string) => setReason(r ?? DEFAULT_REASON), []);
  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setAdmin(false);
    router.refresh();
  }, [router]);
  const value = useMemo(() => ({ admin, requestLogin, logout }), [admin, requestLogin, logout]);

  return (
    <AdminContext.Provider value={value}>
      {children}
      <Sheet open={reason !== null} onClose={() => setReason(null)} eyebrow="Espace administrateur" title="Connexion requise">
        <AdminLoginForm
          reason={reason ?? undefined}
          onSuccess={() => {
            setAdmin(true);
            setReason(null);
            router.refresh();
          }}
        />
      </Sheet>
    </AdminContext.Provider>
  );
}

/** Formulaire du code d'accès administrateur. */
export function AdminLoginForm({ reason, onSuccess }: { reason?: string; onSuccess: () => void }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Connexion impossible. Réessayez.");
      setCode("");
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label="Connexion administrateur">
      {reason ? <p className="border-l-2 border-blue pl-4 text-[14.5px] leading-[23px] text-ink-2">{reason}</p> : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-code`} className="mono-label">Code d&apos;accès administrateur</label>
        <input
          id={`${id}-code`}
          name="code"
          type="password"
          required
          autoComplete="current-password"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="field"
        />
        <p className="text-[12.5px] leading-[18px] text-stone">Le code est communiqué par le responsable du portail. La session reste ouverte 12 heures sur cet appareil.</p>
      </div>
      {error ? <p role="alert" className="border-l-2 border-err pl-3 text-[13.5px] leading-[20px] text-err">{error}</p> : null}
      <div>
        <button type="submit" disabled={busy || !code.trim()} className={buttonClass.primary}>
          <LockKeyhole aria-hidden className="size-4" strokeWidth={1.8} /> {busy ? "Vérification…" : "Se connecter"}
        </button>
      </div>
    </form>
  );
}

/**
 * Protège un bouton d'écriture : sans session, le clic est intercepté et la connexion est proposée.
 * N'altère pas la mise en page (display: contents).
 */
export function AdminGate({ children, reason }: { children: ReactNode; reason?: string }) {
  const { admin, requestLogin } = useAdmin();
  return (
    <span
      className="contents"
      onClickCapture={(e) => {
        if (admin) return;
        e.preventDefault();
        e.stopPropagation();
        requestLogin(reason);
      }}
    >
      {children}
    </span>
  );
}

/** État de la session dans l'en-tête. */
export function AdminStatus() {
  const { admin, requestLogin, logout } = useAdmin();
  if (admin) {
    return (
      <button
        type="button"
        onClick={() => void logout()}
        title="Se déconnecter de l'espace administrateur"
        className="inline-flex h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#E2E8F0] bg-white px-3 text-[13px] font-semibold text-[#334155] transition-colors hover:border-blue hover:text-blue"
      >
        <LogOut aria-hidden className="size-4" strokeWidth={1.8} />
        <span className="hidden md:max-[1359px]:inline min-[1640px]:inline">Admin · Déconnexion</span>
        <span className="sr-only">Se déconnecter de l’espace administrateur</span>
      </button>
    );
  }
  return (
    <Link
      href="/connexion"
      onClick={(e) => {
        e.preventDefault();
        requestLogin("Connectez-vous pour créer, modifier ou supprimer des fiches.");
      }}
      className="inline-flex h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#E2E8F0] bg-white px-3 text-[13px] font-semibold text-[#334155] transition-colors hover:border-blue hover:text-blue"
    >
      <LockKeyhole aria-hidden className="size-4" strokeWidth={1.8} />
      <span className="hidden md:max-[1359px]:inline min-[1640px]:inline">Connexion</span>
      <span className="sr-only">Connexion administrateur</span>
    </Link>
  );
}

/** Feuille de saisie réservée à l'administrateur : sans session, la connexion est proposée à la place. */
export function AdminSheet(props: ComponentProps<typeof Sheet>) {
  const { admin, requestLogin } = useAdmin();
  const { open, onClose } = props;
  useEffect(() => {
    if (open && !admin) {
      onClose();
      requestLogin();
    }
  }, [open, admin, onClose, requestLogin]);
  return <Sheet {...props} open={open && admin} />;
}
