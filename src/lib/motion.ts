/** Courbe et durées partagées (alignées sur --ease-out de globals.css). */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
export const DUR = { hover: 0.3, pop: 0.2, fiche: 0.48, ficheOut: 0.32, carousel: 0.9, word: 0.9 } as const;

/** Événement global pour ouvrir la Mémoire IA depuis n'importe quel bouton. */
export const OPEN_MEMORY_EVENT = "reperes:memoire";

export function openMemory(question?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_MEMORY_EVENT, { detail: { question } }));
}
