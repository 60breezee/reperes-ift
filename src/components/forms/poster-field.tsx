"use client";

import Image from "next/image";
import { ImagePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { preparePoster, type PreparedPoster } from "@/lib/poster-client";
import { buttonClass } from "../ui";

/** Ce que le formulaire fera de l'affiche à l'enregistrement. */
export type PosterChoice = { kind: "keep" } | { kind: "remove" } | { kind: "new"; poster: PreparedPoster };

type Preview = { src: string; width: number; height: number; local: boolean };

/** Choix, aperçu et retrait de l'affiche d'un événement. L'image n'est envoyée qu'avec le formulaire. */
export function PosterField({ id, current, value, onChange }: { id: string; current: { src: string; width: number; height: number } | null; value: PosterChoice; onChange: (value: PosterChoice) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Libère l'aperçu local dès qu'il est remplacé, puis à la fermeture du formulaire.
  const localUrl = value.kind === "new" ? value.poster.previewUrl : null;
  const lastUrl = useRef<string | null>(null);
  useEffect(() => {
    if (lastUrl.current && lastUrl.current !== localUrl) URL.revokeObjectURL(lastUrl.current);
    lastUrl.current = localUrl;
  }, [localUrl]);
  useEffect(
    () => () => {
      if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
    },
    [],
  );

  const preview: Preview | null =
    value.kind === "new" ? { src: value.poster.previewUrl, width: value.poster.width, height: value.poster.height, local: true } : value.kind === "keep" && current ? { ...current, local: false } : null;

  async function choose(file: File) {
    setBusy(true);
    setError(null);
    try {
      onChange({ kind: "new", poster: await preparePoster(file) });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Affiche : image illisible.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="mono-label">Affiche de l&apos;événement (facultatif)</span>
      <div className="flex flex-wrap items-start gap-4">
        {preview ? (
          <Image
            src={preview.src}
            alt="Aperçu de l'affiche"
            width={preview.width}
            height={preview.height}
            unoptimized={preview.local}
            sizes="180px"
            className="h-auto max-h-48 w-auto max-w-[180px] rounded-card border border-line object-contain"
          />
        ) : null}
        <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <input
              ref={fileRef}
              id={`${id}-affiche`}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-describedby={`${id}-affiche-aide`}
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void choose(file);
              }}
            />
            <label htmlFor={`${id}-affiche`} className={`${buttonClass.secondary} cursor-pointer ${busy ? "pointer-events-none opacity-55" : ""}`}>
              <ImagePlus aria-hidden className="size-4" strokeWidth={1.6} /> {busy ? "Préparation de l'image…" : preview ? "Remplacer l'affiche" : "Choisir une image"}
            </label>
            {preview ? (
              <button type="button" onClick={() => onChange(value.kind === "keep" ? { kind: "remove" } : { kind: "keep" })} className={buttonClass.link2}>
                {value.kind === "new" ? "Retirer cette image" : "Retirer l'affiche"}
              </button>
            ) : null}
            {value.kind === "remove" ? (
              <button type="button" onClick={() => onChange({ kind: "keep" })} className={buttonClass.link2}>
                Conserver l&apos;affiche
              </button>
            ) : null}
          </div>
          <p id={`${id}-affiche-aide`} className="text-[12.5px] leading-[18px] text-stone">
            Image JPG, PNG ou WebP. Elle est réduite avant l&apos;envoi et paraît sur la page publique et sur les cartes de l&apos;événement.
          </p>
          {value.kind === "remove" ? <p role="status" className="text-[12.5px] leading-[18px] text-ink-2">L&apos;affiche sera retirée à l&apos;enregistrement.</p> : null}
          {error ? <p role="alert" className="text-[12.5px] leading-[18px] text-err">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
