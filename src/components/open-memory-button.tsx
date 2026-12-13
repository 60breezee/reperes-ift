"use client";

import { RobotIcon } from "./robot-icon";
import { OPEN_MEMORY_EVENT } from "@/lib/motion";

/** Ouvre la Mémoire IA de l'en-tête. */
export function OpenMemoryButton({ className }: { className: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_MEMORY_EVENT))} className={className}>
      <RobotIcon className="size-[18px] text-blue" /> Ouvrir la Mémoire IA
    </button>
  );
}
