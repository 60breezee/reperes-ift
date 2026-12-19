"use client";

import { BRAND } from "@/lib/brand";
import { OPEN_MEMORY_EVENT } from "@/lib/motion";
import { RobotIcon } from "./robot-icon";

/** Ouvre la Mémoire de l'en-tête. */
export function OpenMemoryButton({ className }: { className: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_MEMORY_EVENT))} className={className}>
      <RobotIcon className="size-[18px] text-blue" /> Ouvrir la {BRAND.memoryName}
    </button>
  );
}
