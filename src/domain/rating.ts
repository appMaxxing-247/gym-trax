// The v1 practice rating: one overall rating per practice, from one coach.
// Stored as an integer so the scale can be relabeled without a migration.

export type RatingValue = 1 | 2 | 3 | 4;

export type Rating = {
  value: RatingValue;
  key: 'blue' | 'green' | 'yellow' | 'red';
  label: string;
  color: string;
};

/** Best first, the order the circles appear on the entry sheet. */
export const RATINGS: readonly Rating[] = [
  { value: 4, key: 'blue', label: 'Blue', color: '#1E6FD9' },
  { value: 3, key: 'green', label: 'Green', color: '#2E9E4F' },
  { value: 2, key: 'yellow', label: 'Yellow', color: '#F2C230' },
  { value: 1, key: 'red', label: 'Red', color: '#D93A3A' },
] as const;

export function isRatingValue(n: unknown): n is RatingValue {
  return n === 1 || n === 2 || n === 3 || n === 4;
}

export function ratingFor(value: number): Rating | undefined {
  return RATINGS.find((r) => r.value === value);
}
