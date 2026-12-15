/** Message lorsque la fin n'est pas strictement après le début, le même jour. */
export const EVENT_TIME_ERROR = "L'heure de fin doit être postérieure à l'heure de début.";

/**
 * Le même jour, l'heure de fin doit suivre l'heure de début.
 * Une date de fin ultérieure reste valable même si l'heure est plus tôt.
 * Une heure absente n'est pas une erreur.
 */
export function sameDayEndFollowsStart(input: {
  startDate?: string | null;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
}): boolean {
  if (!input.startDate || !input.startTime || !input.endTime) return true;
  const endDate = input.endDate || input.startDate;
  if (endDate !== input.startDate) return true;
  return input.endTime > input.startTime;
}
