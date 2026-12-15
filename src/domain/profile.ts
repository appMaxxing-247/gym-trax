// Athlete profile and coach list rules for onboarding. Pure functions, tested under Node.
// The database enforces the same limits; these give friendly messages first.

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateFirstName(input: string): Result<string> {
  const name = input.trim();
  if (!name) return { ok: false, error: "Enter the athlete's first name." };
  if (name.length > 50) return { ok: false, error: 'Use 50 characters or fewer.' };
  return { ok: true, value: name };
}

/** Birth year only (never a full date of birth). Gymnasts from about age 3 up. */
export function validateBirthYear(input: string, currentYear: number): Result<number> {
  const text = input.trim();
  if (!/^\d{4}$/.test(text)) return { ok: false, error: 'Enter a 4-digit year, like 2014.' };
  const year = Number(text);
  if (year > currentYear - 3) return { ok: false, error: `Use ${currentYear - 3} or earlier.` };
  if (year < currentYear - 80) return { ok: false, error: 'Check the year.' };
  return { ok: true, value: year };
}

/** Optional short text such as club name or city: trimmed, empty becomes null. */
export function optionalText(input: string, max = 100): Result<string | null> {
  const text = input.trim();
  if (text.length > max) return { ok: false, error: `Use ${max} characters or fewer.` };
  return { ok: true, value: text || null };
}

/** Adds a coach name to the list, refusing blanks and duplicates (case-insensitive). */
export function addCoachName(list: readonly string[], input: string): Result<string[]> {
  const name = input.trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, error: "Enter the coach's name." };
  if (name.length > 60) return { ok: false, error: 'Use 60 characters or fewer.' };
  if (list.some((n) => n.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: `${name} is already on the list.` };
  }
  return { ok: true, value: [...list, name] };
}
