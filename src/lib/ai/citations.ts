/**
 * Renumérotation des renvois [n] d'une réponse générée.
 *
 * Le modèle cite les fiches par leur position dans le contexte qui lui est fourni ; l'interface, elle,
 * numérote la liste des sources affichée sous la réponse de 1 à N. Cette fonction aligne les deux :
 * les fiches sont numérotées dans l'ordre de leur première mention, les renvois vers une fiche
 * inconnue sont retirés, et aucune fiche citée n'est perdue.
 */

export interface RenumberedAnswer {
  /** Réponse dont les renvois [n] correspondent à la liste affichée. */
  answer: string;
  /** Positions d'origine (1-based) des fiches à afficher, dans l'ordre d'affichage. */
  order: number[];
}

const MARKER = /(\s*)\[\s*(\d+(?:\s*[,;]\s*\d+)*)\s*\]/g;

/**
 * Met en forme une liste produite par le modèle : un renvoi placé en début de ligne passe en fin de ligne
 * (« [2] Titre… » devient « • Titre… [2] »), et les lignes vides entre deux éléments de liste disparaissent.
 */
export function tidyAnswer(answer: string): string {
  const lines = answer.split("\n").map((line) => {
    const m = line.match(/^\s*(?:[-•*]\s*)?((?:\[\d+(?:\s*[,;]\s*\d+)*\]\s*)+)(\S.*)$/);
    return m ? "• " + m[2].trim() + " " + m[1].trim() : line;
  });
  const joined = lines.join("\n");
  // Rafale de renvois dans une introduction (« … fournies [1][2][3][4] ») déjà reprise ailleurs : supprimée.
  const burst = joined.replace(/(?:[ \t]*\[\d+\]){4,}/g, (run) => {
    const nums = [...run.matchAll(/\[(\d+)\]/g)].map((m) => m[1]);
    const rest = joined.replace(run, "");
    return nums.every((n) => rest.includes("[" + n + "]")) ? "" : run;
  });
  return burst.replace(/\n\s*\n+(?=\s*[-•*] )/g, "\n").replace(/\n{3,}/g, "\n\n");
}

export function renumberCitations(answer: string, total: number, alsoCited: number[] = []): RenumberedAnswer {
  answer = tidyAnswer(answer);
  const order: number[] = [];
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= total;
  const slot = (n: number) => {
    let i = order.indexOf(n);
    if (i < 0) {
      order.push(n);
      i = order.length - 1;
    }
    return i + 1;
  };

  const text = answer.replace(MARKER, (_all, space: string, group: string) => {
    const wanted = [...new Set(group.split(/[,;]/).map((s) => Number(s.trim())))].filter(valid);
    if (!wanted.length) return "";
    return space + wanted.map((n) => "[" + slot(n) + "]").join("");
  });

  // Fiches citées par le modèle sans renvoi dans le texte : elles restent dans la liste, à la suite.
  for (const n of alsoCited) if (valid(n)) slot(n);

  return { answer: text.trim(), order };
}

/**
 * Texte affichable pendant la génération : les renvois [n] (complets ou en cours d'écriture) sont
 * masqués, car leur numéro définitif n'est connu qu'à la fin de la réponse.
 */
export function liveText(partial: string): string {
  return partial
    .replace(MARKER, "")
    .replace(/\s*\[[\d\s,;]*$/, "")
    .replace(/^\s+/, "");
}
