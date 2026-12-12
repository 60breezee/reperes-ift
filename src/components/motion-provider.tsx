"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Respecte « Réduire les animations » du système pour toute l'application. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
