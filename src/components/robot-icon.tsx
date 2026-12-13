import type { SVGProps } from "react";

/**
 * Illustration minimaliste d'un robot pour la Mémoire IA : tête arrondie, antenne, visière et deux yeux.
 * Trait 1,7 en currentColor, lisible dès 15 px.
 */
export function RobotIcon({ className, strokeWidth = 1.7, ...props }: SVGProps<SVGSVGElement> & { strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={className}
      {...props}
    >
      <path d="M12 3.2v2.6" />
      <circle cx="12" cy="2.4" r="1" fill="currentColor" stroke="none" />
      <rect x="3.5" y="5.8" width="17" height="13.4" rx="4" />
      <path d="M3.5 11.2H2M20.5 11.2H22" />
      <rect x="6.6" y="9" width="10.8" height="6.4" rx="2.4" fill="currentColor" fillOpacity="0.12" />
      <circle cx="9.8" cy="12.2" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="14.2" cy="12.2" r="1.05" fill="currentColor" stroke="none" />
    </svg>
  );
}
