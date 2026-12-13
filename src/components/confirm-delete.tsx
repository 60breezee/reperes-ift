"use client";

import { AnimatePresence, motion } from "motion/react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { EASE_OUT } from "@/lib/motion";
import { AdminGate } from "./admin";
import { sendJson } from "./forms/fields";
import { buttonClass } from "./ui";

/**
 * Suppression avec confirmation explicite (« Supprimer définitivement « … » ? »). Réservée à l'administrateur.
 * Après suppression : redirection (fiche supprimée) ou actualisation de la page.
 */
export function ConfirmDeleteButton({
  url,
  name,
  consequence,
  redirectTo,
  onDeleted,
  variant = "secondary",
  label = "Supprimer",
}: {
  url: string;
  name: string;
  /** Effet de la suppression, en une phrase (ce qui est conservé, ce qui est détaché). */
  consequence?: string;
  redirectTo?: string;
  onDeleted?: () => void;
  variant?: "secondary" | "link";
  label?: string;
}) {
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => cancelRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open, busy]);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await sendJson(url, "DELETE");
      setOpen(false);
      onDeleted?.();
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  const trigger =
    variant === "link"
      ? "inline-flex items-center gap-1.5 text-[13px] font-medium text-stone transition-colors hover:text-err"
      : "inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-card border border-line px-4 text-[13.5px] font-semibold text-ink-2 transition-[border-color,color] hover:border-err hover:text-err";

  return (
    <>
      <AdminGate reason="La suppression est réservée à l'équipe de l'Institut Français du Togo.">
        <button type="button" onClick={() => setOpen(true)} className={trigger}>
          <Trash2 aria-hidden className="size-4" strokeWidth={1.6} /> {label}
        </button>
      </AdminGate>
      <AnimatePresence>
        {open ? (
          <div className="fixed inset-0 z-[60] grid place-items-center p-4">
            <motion.div aria-hidden onClick={() => !busy && setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-ink/40" />
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={titleId}
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, transition: { duration: 0.14 } }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="relative w-full max-w-[460px] rounded-card border border-line bg-white p-6 shadow-pop"
            >
              <h2 id={titleId} className="text-[19px] font-bold leading-[27px]">
                Supprimer définitivement « {name} » ?
              </h2>
              <p className="mt-2 text-[14.5px] leading-[23px] text-ink-2">{consequence ?? "Cette action est irréversible."}</p>
              {error ? <p role="alert" className="mt-3 border-l-2 border-err pl-3 text-[13.5px] text-err">{error}</p> : null}
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button ref={cancelRef} type="button" onClick={() => setOpen(false)} disabled={busy} className={buttonClass.secondary}>
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={confirm}
                  disabled={busy}
                  className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-card bg-err px-5 text-[14px] font-semibold text-white transition-[opacity,transform] hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
                >
                  {busy ? <LoaderCircle aria-hidden className="spin size-4" strokeWidth={1.8} /> : <Trash2 aria-hidden className="size-4" strokeWidth={1.8} />}
                  {busy ? "Suppression…" : "Supprimer définitivement"}
                </button>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
