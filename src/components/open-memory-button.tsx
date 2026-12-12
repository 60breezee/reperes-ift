"use client";

import { Search } from "lucide-react";
import { OPEN_MEMORY_EVENT } from "@/lib/motion";

/** Ouvre la Mémoire IA de l'en-tête. */
export function OpenMemoryButton({ className }: { className: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_MEMORY_EVENT))} className={className}>
      <Search aria-hidden className="size-4" strokeWidth={1.6} /> Ouvrir la Mémoire IA
    </button>
  );
}
