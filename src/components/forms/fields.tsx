import type { ReactNode } from "react";
import { apiFetch } from "@/lib/client-api";
import { notifyLoginRequired } from "../admin";

/** Champ de formulaire : libellé en petites capitales, aide facultative. */
export function Field({ label, hint, children, className = "", htmlFor }: { label: string; hint?: string; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="mono-label">{label}</label>
      {children}
      {hint ? <p className="text-[12.5px] leading-[18px] text-stone">{hint}</p> : null}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  return message ? <p role="alert" className="border-l-2 border-err pl-3 text-[13.5px] leading-[20px] text-err">{message}</p> : null;
}

/** Envoie un JSON et renvoie la réponse, ou lève l'erreur rédigée par l'API. */
export async function sendJson<T>(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await apiFetch(url, { method, signal, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) notifyLoginRequired();
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Enregistrement impossible. Réessayez.");
  return data as T;
}
